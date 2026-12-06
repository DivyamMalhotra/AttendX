const { Ticket, TICKET_CATEGORIES } = require('../models/Helpdesk');
const { Section, User, Counter } = require('../models');
const notifications = require('./notificationService');
const live = require('./liveService');
const audit = require('./auditService');
const logger = require('../utils/logger');
const { notFound, conflict } = require('../utils/errors');
const { escapeRegex } = require('../utils/pagination');
const { ROLES, NOTIFICATION_TYPES } = require('../config/constants');

/**
 * Helpdesk. A student raises a ticket; the staff role that owns that kind of question answers it:
 *   academic -> HOD (of the student's department)   fees -> Accounts Clerk   exams -> Exam Cell
 *   library, it, other -> Administrator             (the Administrator can open every ticket)
 * Every reply tells the other side at once: a stored notification for the student, a live event for staff.
 */
const HANDLER = { academic: ROLES.HOD, fees: ROLES.ACCOUNTS_CLERK, exams: ROLES.EXAM_CELL, library: ROLES.ADMIN, it: ROLES.ADMIN, other: ROLES.ADMIN };

/** Ticket categories a staff role answers (the Administrator answers all). */
const categoriesFor = role => (role === ROLES.ADMIN ? TICKET_CATEGORIES : TICKET_CATEGORIES.filter(c => HANDLER[c] === role));

const snippet = text => (text.length > 140 ? `${text.slice(0, 137)}...` : text);

/** Staff who should hear about a ticket: its handler role (in the right department for a HOD) plus every Administrator. */
async function staffFor(ticket) {
  const section = await Section.findById(ticket.section).select('department').lean();
  const handler = HANDLER[ticket.category];
  const people = await User.find({ college: ticket.college, active: true, role: { $in: [handler, ROLES.ADMIN] } }).select('_id role departments').lean();
  return people.filter(u => u.role !== ROLES.HOD || (section?.department && (u.departments || []).some(d => String(d) === String(section.department))));
}

async function tellStaff(ticket) {
  try {
    const staff = await staffFor(ticket);
    await Promise.all(staff.map(u => live.publish(u._id, 'ticket.updated', { id: String(ticket._id) })));
  } catch (err) { logger.error('helpdesk live push failed', { error: err.message }); }
}

async function tellStudent(ticket, title, message) {
  await live.publish(ticket.user, 'ticket.updated', { id: String(ticket._id) }).catch(() => {});
  await notifications.notify({
    collegeId: ticket.college, userId: ticket.user, type: NOTIFICATION_TYPES.HELPDESK, title, message: snippet(message),
    link: '#helpdesk', data: { ticketId: String(ticket._id) }, dedupeKey: `ticket:${ticket._id}:${ticket.messages.length}`
  });
}

const summary = t => ({
  id: String(t._id), number: t.number, category: t.category, priority: t.priority, subject: t.subject, status: t.status,
  createdAt: t.createdAt, updatedAt: t.updatedAt, replies: Math.max(0, t.messages.length - 1),
  lastFromStudent: t.messages.length ? t.messages[t.messages.length - 1].fromStudent : true
});

async function detailOf(ticket) {
  const names = new Map((await User.find({ _id: { $in: ticket.messages.map(m => m.author) } }).select('name').lean()).map(u => [String(u._id), u.name]));
  return {
    ...summary(ticket), resolvedAt: ticket.resolvedAt,
    messages: ticket.messages.map(m => ({ from: m.fromStudent ? 'student' : 'staff', author: names.get(String(m.author)) || '', body: m.body, at: m.at }))
  };
}

/* ------------------------------------------------------------------ student side */

async function open({ college, user, profile, input }) {
  const number = await Counter.next(`ticket:${college._id}`);
  const ticket = await Ticket.create({
    college: college._id, number, student: profile._id, user: user._id, section: profile.section,
    category: input.category, priority: input.priority || 'normal', subject: input.subject,
    messages: [{ author: user._id, fromStudent: true, body: input.body }]
  });
  await tellStaff(ticket);
  return detailOf(ticket);
}

const mine = async profile => (await Ticket.find({ student: profile._id }).sort({ updatedAt: -1 }).limit(100).lean()).map(summary);

async function ownTicket(profile, id) {
  const ticket = await Ticket.findOne({ _id: id, student: profile._id });
  if (!ticket) throw notFound('Ticket not found.');
  return ticket;
}

/* ------------------------------------------------------------------ staff side */

/** Whether this staff member may open the ticket: right category, and for a HOD the right department. */
async function staffCanSee(req, ticket) {
  if (!categoriesFor(req.user.role).includes(ticket.category)) return false;
  if (req.user.role !== ROLES.HOD) return true;
  const section = await Section.findById(ticket.section).select('department').lean();
  return Boolean(section?.department && (req.user.departments || []).some(d => String(d) === String(section.department)));
}

async function staffTicket(req, id) {
  const ticket = await Ticket.findOne({ _id: id, college: req.college._id });
  if (!ticket || !(await staffCanSee(req, ticket))) throw notFound('Ticket not found.');
  return ticket;
}

async function inbox({ req, status, category, q, skip, limit }) {
  const filter = { college: req.college._id, category: { $in: categoriesFor(req.user.role) } };
  if (req.user.role === ROLES.HOD) {
    const sections = await Section.find({ college: req.college._id, department: { $in: req.user.departments || [] } }).select('_id').lean();
    filter.section = { $in: sections.map(s => s._id) };
  }
  const counts = {};
  (await Ticket.aggregate([{ $match: filter }, { $group: { _id: '$status', n: { $sum: 1 } } }])).forEach(c => { counts[c._id] = c.n; });
  if (status) filter.status = status;
  else filter.status = { $in: ['open', 'in_progress', 'resolved'] };
  if (status === 'all') delete filter.status;
  if (category && filter.category.$in.includes(category)) filter.category = category;
  if (q) filter.subject = { $regex: escapeRegex(q), $options: 'i' };
  const [total, rows] = await Promise.all([
    Ticket.countDocuments(filter),
    Ticket.find(filter).populate('student', 'rollNo').populate('user', 'name').sort({ updatedAt: -1 }).skip(skip).limit(limit).lean()
  ]);
  return {
    total, counts,
    rows: rows.map(t => ({ ...summary(t), student: t.user?.name || '', rollNo: t.student?.rollNo || '' }))
  };
}

async function staffDetail(req, id) {
  const ticket = await staffTicket(req, id);
  const [profile, user] = await Promise.all([require('../models').StudentProfile.findById(ticket.student).select('rollNo').lean(), User.findById(ticket.user).select('name').lean()]);
  return { ...(await detailOf(ticket)), student: user?.name || '', rollNo: profile?.rollNo || '' };
}

/* ------------------------------------------------------------------ shared */

async function reply({ ticket, author, fromStudent, body }) {
  if (ticket.status === 'closed') throw conflict('TICKET_CLOSED', 'This ticket is closed. Please raise a new one.');
  ticket.messages.push({ author: author._id, fromStudent, body });
  if (fromStudent && ticket.status === 'resolved') { ticket.status = 'open'; ticket.resolvedAt = null; }
  if (!fromStudent && ticket.status === 'open') ticket.status = 'in_progress';
  await ticket.save();
  if (fromStudent) await tellStaff(ticket);
  else await tellStudent(ticket, `Reply on ticket #${ticket.number}`, body);
  return detailOf(ticket);
}

async function setStatus({ req, ticket, status }) {
  if (ticket.status === 'closed') throw conflict('TICKET_CLOSED', 'A closed ticket cannot be changed.');
  if (ticket.status === status) return detailOf(ticket);
  ticket.status = status;
  ticket.resolvedAt = status === 'resolved' ? new Date() : null;
  await ticket.save();
  await audit.fromRequest(req, { action: 'helpdesk.status', entityType: 'Ticket', entityId: ticket._id, meta: { number: ticket.number, status } });
  const label = { open: 'reopened', in_progress: 'being worked on', resolved: 'marked as resolved', closed: 'closed' }[status];
  await tellStudent(ticket, `Ticket #${ticket.number} ${label}`, `Your ticket "${ticket.subject}" is now ${label}.`);
  return detailOf(ticket);
}

/** A student can close their own ticket at any time (for example once the problem is solved). */
async function closeOwn({ ticket }) {
  if (ticket.status === 'closed') return detailOf(ticket);
  ticket.status = 'closed';
  await ticket.save();
  await tellStaff(ticket);
  return detailOf(ticket);
}

/** Number of tickets waiting for a staff member (menu badge). */
async function waiting(req) {
  const filter = { college: req.college._id, category: { $in: categoriesFor(req.user.role) }, status: { $in: ['open'] } };
  if (req.user.role === ROLES.HOD) {
    const sections = await Section.find({ college: req.college._id, department: { $in: req.user.departments || [] } }).select('_id').lean();
    filter.section = { $in: sections.map(s => s._id) };
  }
  return Ticket.countDocuments(filter);
}

module.exports = { open, mine, ownTicket, detailOf, inbox, staffDetail, staffTicket, reply, setStatus, closeOwn, waiting, categoriesFor, HANDLER };
