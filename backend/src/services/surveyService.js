const { SurveyRound, SurveyResponse, SurveyReceipt, SURVEY_QUESTIONS } = require('../models/Survey');
const { Section, Subject, StudentProfile } = require('../models');
const { allowedSectionIds } = require('./permissionService');
const audit = require('./auditService');
const { todayISO } = require('../utils/dates');
const { notFound, forbidden, conflict, badRequest } = require('../utils/errors');
const { isDuplicateKey } = require('../utils/mongoErrors');

/**
 * Anonymous feedback. A SurveyResponse holds ratings and a comment but no student, no time stamp.
 * A separate SurveyReceipt only records that a student has already answered a subject, which is what
 * stops double answers. Summaries hide the comments of a subject until MIN_RESPONSES students have
 * answered, so one student can never be picked out of a small group.
 */
const MIN_RESPONSES = 3;
const round1 = n => Math.round(n * 10) / 10;

const isClosed = (round, today) => Boolean(round.closedAt) || round.closesOn < today;

/** The round, if the viewer's departments cover its section. */
async function scopedRound(req, id) {
  const round = await SurveyRound.findOne({ _id: id, college: req.college._id }).populate('section', 'name sem department').lean();
  if (!round) throw notFound('Survey not found.');
  const allowed = await allowedSectionIds(req, 'surveys.manage');
  if (allowed && !allowed.some(s => String(s) === String(round.section._id))) throw notFound('Survey not found.');
  return round;
}

async function create({ req, input }) {
  const section = await Section.findOne({ _id: input.sectionId, college: req.college._id });
  const allowed = await allowedSectionIds(req, 'surveys.manage');
  if (!section || (allowed && !allowed.some(s => String(s) === String(section._id)))) throw forbidden('That section is outside your departments.');
  const today = todayISO(req.college.settings.timezone);
  if (input.closesOn < today) throw badRequest('The closing date cannot be in the past.');
  const subjects = await Subject.countDocuments({ section: section._id, teacher: { $ne: null } });
  if (!subjects) throw badRequest('This section has no subject with a teacher to rate.', undefined, 'NO_SUBJECTS');
  const round = await SurveyRound.create({ college: req.college._id, title: input.title, section: section._id, closesOn: input.closesOn, createdBy: req.user._id });
  await audit.fromRequest(req, { action: 'survey.created', entityType: 'SurveyRound', entityId: round._id, meta: { title: round.title, section: section.name } });
  return round;
}

async function list(req) {
  const allowed = await allowedSectionIds(req, 'surveys.manage');
  const rounds = await SurveyRound.find({ college: req.college._id, ...(allowed ? { section: { $in: allowed } } : {}) })
    .populate('section', 'name sem').sort({ createdAt: -1 }).limit(100).lean();
  const today = todayISO(req.college.settings.timezone);
  return Promise.all(rounds.map(async r => {
    const [students, subjects, answered] = await Promise.all([
      StudentProfile.countDocuments({ section: r.section._id, active: true }),
      Subject.countDocuments({ section: r.section._id, teacher: { $ne: null } }),
      SurveyReceipt.countDocuments({ round: r._id })
    ]);
    const possible = students * subjects;
    return {
      id: String(r._id), title: r.title, section: `${r.section.name} · ${r.section.sem}`, closesOn: r.closesOn, closed: isClosed(r, today),
      answers: answered, responseRate: possible ? round1((answered / possible) * 100) : null
    };
  }));
}

/** Sections this viewer may run a survey for (a HOD sees only their own departments' sections). */
async function sections(req) {
  const allowed = await allowedSectionIds(req, 'surveys.manage');
  const rows = await Section.find({ college: req.college._id, ...(allowed ? { _id: { $in: allowed } } : {}) }).sort({ name: 1 }).lean();
  return rows.map(s => ({ id: String(s._id), name: `${s.name} � ${s.sem}` }));
}

async function close({ req, id }) {
  const round = await scopedRound(req, id);
  await SurveyRound.updateOne({ _id: round._id, closedAt: null }, { $set: { closedAt: new Date() } });
  await audit.fromRequest(req, { action: 'survey.closed', entityType: 'SurveyRound', entityId: round._id });
  return { ok: true };
}

/** Averages per question and per subject, plus a 1-5 distribution. Comments appear only with enough answers. */
async function summary({ req, id }) {
  const round = await scopedRound(req, id);
  const [subjects, responses, students] = await Promise.all([
    Subject.find({ section: round.section._id, teacher: { $ne: null } }).populate('teacher', 'name').sort({ name: 1 }).lean(),
    SurveyResponse.find({ round: round._id }).lean(),
    StudentProfile.countDocuments({ section: round.section._id, active: true })
  ]);
  const rows = subjects.map(sub => {
    const mine = responses.filter(r => String(r.subject) === String(sub._id));
    const n = mine.length;
    const perQuestion = SURVEY_QUESTIONS.map((question, i) => ({ question, average: n ? round1(mine.reduce((t, r) => t + r.ratings[i], 0) / n) : null }));
    const all = mine.flatMap(r => r.ratings);
    const distribution = [1, 2, 3, 4, 5].map(star => all.filter(x => x === star).length);
    const enough = n >= MIN_RESPONSES;
    return {
      subjectId: String(sub._id), subject: sub.name, teacher: sub.teacher.name, responses: n,
      responseRate: students ? round1((n / students) * 100) : null,
      overall: n ? round1(all.reduce((t, x) => t + x, 0) / all.length) : null,
      perQuestion, distribution,
      comments: enough ? mine.map(r => r.comment).filter(Boolean) : [], commentsHidden: n > 0 && !enough
    };
  });
  return {
    round: { id: String(round._id), title: round.title, section: `${round.section.name} · ${round.section.sem}`, closesOn: round.closesOn, closed: isClosed(round, todayISO(req.college.settings.timezone)) },
    students, minResponses: MIN_RESPONSES, questions: SURVEY_QUESTIONS, subjects: rows
  };
}

/* ------------------------------------------------------------------ student side */

async function openFor({ college, profile }) {
  const today = todayISO(college.settings.timezone);
  const rounds = await SurveyRound.find({ college: college._id, section: profile.section, closedAt: null, closesOn: { $gte: today } }).sort({ createdAt: -1 }).lean();
  if (!rounds.length) return { questions: SURVEY_QUESTIONS, rounds: [] };
  const [subjects, receipts] = await Promise.all([
    Subject.find({ section: profile.section, teacher: { $ne: null } }).populate('teacher', 'name').sort({ name: 1 }).lean(),
    SurveyReceipt.find({ round: { $in: rounds.map(r => r._id) }, student: profile._id }).lean()
  ]);
  const done = new Set(receipts.map(r => `${r.round}|${r.subject}`));
  return {
    questions: SURVEY_QUESTIONS,
    rounds: rounds.map(r => ({
      id: String(r._id), title: r.title, closesOn: r.closesOn,
      subjects: subjects.map(s => ({ id: String(s._id), name: s.name, teacher: s.teacher.name, answered: done.has(`${r._id}|${s._id}`) }))
    }))
  };
}

async function submit({ college, profile, roundId, subjectId, ratings, comment }) {
  const today = todayISO(college.settings.timezone);
  const round = await SurveyRound.findOne({ _id: roundId, college: college._id, section: profile.section }).lean();
  if (!round) throw notFound('Survey not found.');
  if (isClosed(round, today)) throw conflict('SURVEY_CLOSED', 'This survey has closed.');
  const subject = await Subject.findOne({ _id: subjectId, section: round.section, teacher: { $ne: null } }).lean();
  if (!subject) throw notFound('Subject not found in this survey.');
  if (ratings.length !== SURVEY_QUESTIONS.length) throw badRequest('Please answer every question.');
  try {
    await SurveyReceipt.create({ round: round._id, subject: subject._id, student: profile._id });
  } catch (err) {
    if (isDuplicateKey(err)) throw conflict('ALREADY_SUBMITTED', 'You have already given feedback for this subject.');
    throw err;
  }
  try {
    await SurveyResponse.create({ college: college._id, round: round._id, subject: subject._id, teacher: subject.teacher, ratings, comment: comment || '' });
  } catch (err) {
    await SurveyReceipt.deleteOne({ round: round._id, subject: subject._id, student: profile._id });   // let them try again
    throw err;
  }
  return { ok: true };
}

module.exports = { create, list, sections, close, summary, openFor, submit, MIN_RESPONSES };
