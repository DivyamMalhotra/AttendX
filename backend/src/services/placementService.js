const { PlacementOpening, PlacementApplication } = require('../models/Placement');
const { Section, StudentProfile, Department } = require('../models');
const stats = require('./attendanceStatsService');
const notifications = require('./notificationService');
const audit = require('./auditService');
const { allowedSectionIds } = require('./permissionService');
const { todayISO } = require('../utils/dates');
const { notFound, forbidden, conflict, badRequest } = require('../utils/errors');
const { isDuplicateKey } = require('../utils/mongoErrors');
const { NOTIFICATION_TYPES } = require('../config/constants');

/**
 * Placement portal. Staff post openings with simple rules (departments, minimum attendance, last date).
 * A student can apply only when the rules are met, checked on the server from the student's own records.
 * Each application moves through a fixed set of steps and every step is kept with its date.
 */
const NEXT = {
  applied: ['shortlisted', 'rejected'],
  shortlisted: ['interview', 'selected', 'rejected'],
  interview: ['selected', 'rejected'],
  selected: [], rejected: [], withdrawn: []
};
const LABEL = { applied: 'received', shortlisted: 'shortlisted', interview: 'called for an interview', selected: 'selected', rejected: 'not selected', withdrawn: 'withdrawn' };

/* ------------------------------------------------------------------ staff side */

/** Departments a staff member may post for: null = any (Administrator), otherwise only their own. */
const ownDepartments = req => {
  const scope = req.perms.scopeFor('placement.manage');
  return scope && !scope.all ? scope.departments : null;
};

/** A department-scoped HOD manages openings they created or that are limited to their own departments. */
function canManage(req, opening) {
  const own = ownDepartments(req);
  if (!own) return true;
  if (String(opening.createdBy) === String(req.user._id)) return true;
  const deps = (opening.departments || []).map(String);
  return deps.length > 0 && deps.every(d => own.includes(d));
}

/** Departments a posting can be limited to: all of them for the Administrator, only their own for a HOD. */
async function departments(req) {
  const own = ownDepartments(req);
  const rows = await Department.find({ college: req.college._id, ...(own ? { _id: { $in: own } } : {}) }).sort({ name: 1 }).lean();
  return rows.map(d => ({ id: String(d._id), name: d.name }));
}

async function create({ req, input }) {
  const own = ownDepartments(req);
  let departments = input.departmentIds || [];
  if (own) {
    if (departments.some(d => !own.includes(d))) throw forbidden('You can only post for your own departments.');
    if (!departments.length) departments = own;
  }
  if (input.deadline < todayISO(req.college.settings.timezone)) throw badRequest('The last date cannot be in the past.');
  const { departmentIds, ...rest } = input;
  const opening = await PlacementOpening.create({ ...rest, departments, college: req.college._id, createdBy: req.user._id });
  await audit.fromRequest(req, { action: 'placement.opening_created', entityType: 'PlacementOpening', entityId: opening._id, meta: { company: opening.company, title: opening.title } });
  return opening;
}

async function listForStaff(req) {
  const today = todayISO(req.college.settings.timezone);
  const openings = (await PlacementOpening.find({ college: req.college._id }).populate('departments', 'name').sort({ createdAt: -1 }).limit(200).lean()).filter(o => canManage(req, o));
  const counts = await PlacementApplication.aggregate([
    { $match: { opening: { $in: openings.map(o => o._id) } } },
    { $group: { _id: { opening: '$opening', status: '$status' }, n: { $sum: 1 } } }
  ]);
  const by = new Map();
  counts.forEach(c => { const m = by.get(String(c._id.opening)) || {}; m[c._id.status] = c.n; by.set(String(c._id.opening), m); });
  return openings.map(o => ({
    ...view(o), departments: o.departments.map(d => d.name), applicants: by.get(String(o._id)) || {},
    isOpen: o.status === 'open' && o.deadline >= today
  }));
}

const view = o => ({
  id: String(o._id), company: o.company, title: o.title, kind: o.kind, location: o.location, package: o.package,
  description: o.description, deadline: o.deadline, minAttendance: o.minAttendance, status: o.status
});

async function manageable(req, id) {
  const opening = await PlacementOpening.findOne({ _id: id, college: req.college._id });
  if (!opening || !canManage(req, opening)) throw notFound('Opening not found.');
  return opening;
}

async function setOpen({ req, id, open }) {
  const opening = await manageable(req, id);
  opening.status = open ? 'open' : 'closed';
  await opening.save();
  await audit.fromRequest(req, { action: open ? 'placement.opening_reopened' : 'placement.opening_closed', entityType: 'PlacementOpening', entityId: opening._id });
  return view(opening);
}

async function applicants({ req, id }) {
  const opening = await manageable(req, id);
  const sections = await allowedSectionIds(req, 'placement.manage');
  const apps = await PlacementApplication.find({ opening: opening._id, ...(sections ? { section: { $in: sections } } : {}) })
    .populate({ path: 'student', select: 'rollNo user', populate: { path: 'user', select: 'name email' } }).populate('section', 'name sem').sort({ createdAt: 1 }).lean();
  return {
    opening: view(opening),
    applicants: apps.map(a => ({
      id: String(a._id), name: a.student?.user?.name || '', rollNo: a.student?.rollNo || '', email: a.student?.user?.email || '',
      section: a.section ? `${a.section.name} · ${a.section.sem}` : '', status: a.status, next: NEXT[a.status], appliedAt: a.createdAt,
      history: a.history.map(h => ({ status: h.status, at: h.at, note: h.note }))
    }))
  };
}

async function moveApplication({ req, id, status, note }) {
  const app = await PlacementApplication.findOne({ _id: id, college: req.college._id });
  if (!app) throw notFound('Application not found.');
  await manageable(req, app.opening);
  const sections = await allowedSectionIds(req, 'placement.manage');
  if (sections && !sections.some(s => String(s) === String(app.section))) throw notFound('Application not found.');
  if (!NEXT[app.status].includes(status)) throw conflict('BAD_TRANSITION', `An application that is "${app.status}" cannot move to "${status}".`);
  app.status = status;
  app.history.push({ status, by: req.user._id, note: note || '' });
  await app.save();
  const [opening, profile] = await Promise.all([PlacementOpening.findById(app.opening).lean(), StudentProfile.findById(app.student).select('user').lean()]);
  await audit.fromRequest(req, { action: 'placement.application_moved', entityType: 'PlacementApplication', entityId: app._id, meta: { status } });
  await notifications.notify({
    collegeId: req.college._id, userId: profile.user, type: NOTIFICATION_TYPES.PLACEMENT, link: '#placement',
    title: `${opening.company}: ${LABEL[status]}`, message: `Your application for ${opening.title} at ${opening.company} is ${LABEL[status]}.${note ? ` ${note}` : ''}`,
    dedupeKey: `placement:${app._id}:${status}`
  });
  return { id: String(app._id), status: app.status };
}

/* ------------------------------------------------------------------ student side */

/** Why this student cannot apply (an empty list means they can). */
async function reasonsAgainst({ college, profile, opening, attendance, section }) {
  const reasons = [];
  const today = todayISO(college.settings.timezone);
  if (opening.status !== 'open') reasons.push('This opening is closed.');
  else if (opening.deadline < today) reasons.push('The last date has passed.');
  if (opening.departments.length && !opening.departments.some(d => String(d._id || d) === String(section.department))) reasons.push('Not open to your department.');
  if (opening.minAttendance > 0) {
    if (attendance === null) reasons.push(`Needs ${opening.minAttendance}% attendance and none is recorded yet.`);
    else if (attendance < opening.minAttendance) reasons.push(`Needs ${opening.minAttendance}% attendance; yours is ${attendance}%.`);
  }
  return reasons;
}

async function context(college, profile) {
  const [overview, section] = await Promise.all([stats.studentOverview(profile, college.settings), Section.findById(profile.section).select('department').lean()]);
  return { attendance: overview.overall.percentage, section };
}

async function openingsFor({ college, profile }) {
  const today = todayISO(college.settings.timezone);
  const { attendance, section } = await context(college, profile);
  const [openings, mine] = await Promise.all([
    PlacementOpening.find({ college: college._id }).populate('departments', 'name').sort({ deadline: 1 }).limit(200).lean(),
    PlacementApplication.find({ student: profile._id }).lean()
  ]);
  const applied = new Map(mine.map(a => [String(a.opening), a]));
  const rows = [];
  for (const o of openings) {
    const application = applied.get(String(o._id));
    // Closed or expired openings are listed only to students who applied (so they can follow the outcome).
    const live = o.status === 'open' && o.deadline >= today;
    if (!live && !application) continue;
    const reasons = application ? [] : await reasonsAgainst({ college, profile, opening: o, attendance, section });
    rows.push({ ...view(o), departments: o.departments.map(d => d.name), eligible: reasons.length === 0, reasons, applied: Boolean(application), applicationStatus: application ? application.status : null });
  }
  return rows;
}

async function apply({ college, profile, id, note }) {
  const opening = await PlacementOpening.findOne({ _id: id, college: college._id }).lean();
  if (!opening) throw notFound('Opening not found.');
  const { attendance, section } = await context(college, profile);
  const reasons = await reasonsAgainst({ college, profile, opening, attendance, section });
  if (reasons.length) throw conflict('NOT_ELIGIBLE', reasons[0], reasons);
  try {
    const app = await PlacementApplication.create({
      college: college._id, opening: opening._id, student: profile._id, section: profile.section, note: note || '',
      history: [{ status: 'applied', by: profile.user }]
    });
    return { id: String(app._id), status: app.status };
  } catch (err) {
    if (isDuplicateKey(err)) throw conflict('ALREADY_APPLIED', 'You have already applied to this opening.');
    throw err;
  }
}

async function myApplications({ profile }) {
  const apps = await PlacementApplication.find({ student: profile._id }).populate('opening', 'company title kind location package').sort({ updatedAt: -1 }).lean();
  return apps.map(a => ({
    id: String(a._id), company: a.opening?.company, title: a.opening?.title, kind: a.opening?.kind, location: a.opening?.location, package: a.opening?.package,
    status: a.status, canWithdraw: ['applied', 'shortlisted', 'interview'].includes(a.status),
    history: a.history.map(h => ({ status: h.status, at: h.at, note: h.note }))
  }));
}

async function withdraw({ profile, id }) {
  const app = await PlacementApplication.findOne({ _id: id, student: profile._id });
  if (!app) throw notFound('Application not found.');
  if (!['applied', 'shortlisted', 'interview'].includes(app.status)) throw conflict('BAD_TRANSITION', `An application that is "${app.status}" cannot be withdrawn.`);
  app.status = 'withdrawn';
  app.history.push({ status: 'withdrawn', by: profile.user });
  await app.save();
  return { id: String(app._id), status: app.status };
}

module.exports = { create, departments, listForStaff, setOpen, applicants, moveApplication, openingsFor, apply, myApplications, withdraw };
