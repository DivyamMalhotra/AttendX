const { ClassSession, Attendance, Subject } = require('../models');
const stats = require('./attendanceStatsService');
const timetable = require('./timetableService');
const math = require('../utils/attendanceMath');
const { todayISO, addDays } = require('../utils/dates');

/**
 * Attendance forecast for one student: which of the coming classes can be missed and which must be attended.
 * The rule is plain arithmetic on the numbers the student already sees:
 *   canSkip = most classes that can still be missed while staying at or above the threshold
 * Subjects with canSkip = 0 are "must attend"; a subject already below the threshold is "recover".
 */
const HORIZON_DAYS = 14;
const pct = math.percentage;

/** Monday = 1 … Sunday = 7, matching the timetable. */
const weekday = iso => new Date(`${iso}T00:00:00Z`).getUTCDay() || 7;

function verdictFor(row) {
  if (row.eligible === 0) return 'no_data';
  if (row.belowThreshold) return 'recover';
  if (row.canSkip === 0) return 'must_attend';
  return row.canSkip <= 2 ? 'careful' : 'safe';
}

async function forStudent({ college, profile }) {
  const settings = college.settings;
  const today = todayISO(settings.timezone);
  const [overview, week, trend] = await Promise.all([
    stats.studentOverview(profile, settings),
    timetable.forStudent({ college, profile }),
    weeklyTrend(profile, today)
  ]);
  const cancelled = new Set((await ClassSession.find({
    college: college._id, section: profile.section, status: 'cancelled', date: { $gt: today, $lte: addDays(today, HORIZON_DAYS) }
  }).select('date startTime').lean()).map(c => `${c.date}|${c.startTime}`));

  // Coming classes, one per timetable slot per day, skipping classes already cancelled.
  const days = [];
  for (let i = 1; i <= HORIZON_DAYS; i += 1) {
    const date = addDays(today, i);
    const classes = week.week.filter(e => e.dayOfWeek === weekday(date) && !cancelled.has(`${date}|${e.startTime}`));
    if (classes.length) days.push({ date, classes: classes.map(c => ({ subject: c.subject, startTime: c.startTime, endTime: c.endTime, room: c.room })) });
  }
  const comingBySubject = new Map();
  days.forEach(d => d.classes.forEach(c => comingBySubject.set(c.subject, (comingBySubject.get(c.subject) || 0) + 1)));

  const subjects = overview.subjects.map(s => {
    const coming = comingBySubject.get(s.subject.name) || 0;
    const row = {
      subject: s.subject.name, code: s.subject.code, attended: s.attended, eligible: s.eligible, percentage: s.percentage,
      coming, canSkip: s.canSkip, classesNeeded: s.classesNeeded, belowThreshold: s.belowThreshold, verdict: verdictFor(s)
    };
    row.maxMisses = Math.min(s.canSkip, coming);
    row.ifAllAttended = pct(s.attended + coming, s.eligible + coming);
    row.ifAllMissed = pct(s.attended, s.eligible + coming);
    row.recoverable = !s.belowThreshold || (s.classesNeeded !== null && s.classesNeeded <= coming);
    return row;
  });
  const bySubject = new Map(subjects.map(s => [s.subject, s]));

  days.forEach(d => {
    d.classes.forEach(c => {
      const s = bySubject.get(c.subject);
      c.advice = !s || s.verdict === 'recover' || s.verdict === 'must_attend' ? 'must' : 'optional';
    });
    // The whole day can be missed only if every subject in it can afford that many absences.
    const perSubject = new Map();
    d.classes.forEach(c => perSubject.set(c.subject, (perSubject.get(c.subject) || 0) + 1));
    d.canMissDay = [...perSubject].every(([name, n]) => (bySubject.get(name)?.canSkip || 0) >= n && bySubject.get(name)?.verdict !== 'no_data');
  });

  const count = v => subjects.filter(s => s.verdict === v).length;
  return {
    threshold: overview.threshold, horizonDays: HORIZON_DAYS, overall: overview.overall, subjects, days, trend,
    summary: { recover: count('recover'), mustAttend: count('must_attend'), careful: count('careful'), safe: count('safe') }
  };
}

/** Share of classes attended in each of the last 8 weeks (raw marks, before leave adjustments). */
async function weeklyTrend(profile, today) {
  const from = addDays(today, -55);
  const rows = await Attendance.aggregate([
    { $match: { student: profile._id, date: { $gte: from, $lte: today } } },
    { $group: { _id: { date: '$date', st: '$status' }, n: { $sum: 1 } } }
  ]);
  const weeks = Array.from({ length: 8 }, (_, i) => ({ from: addDays(today, -(7 * (7 - i) + 6)), to: addDays(today, -(7 * (7 - i))), present: 0, total: 0 }));
  rows.forEach(r => {
    const w = weeks.find(x => r._id.date >= x.from && r._id.date <= x.to);
    if (w) { w.total += r.n; if (r._id.st === 'P') w.present += r.n; }
  });
  return weeks.map(w => ({ weekStart: w.from, presentRate: pct(w.present, w.total), classes: w.total }));
}

/** A teacher's own subjects: average attendance, who is short and who is close, plus the weekly trend. */
async function forTeacher({ college, teacher }) {
  const settings = college.settings;
  const today = todayISO(settings.timezone);
  const subjects = await Subject.find({ college: college._id, teacher: teacher._id }).populate('section', 'name sem').sort({ name: 1 }).lean();
  const rows = [];
  for (const s of subjects) {
    const list = await stats.subjectSummary({ _id: s._id, section: s.section._id, college: college._id }, settings);
    const known = list.filter(r => r.eligible > 0);
    rows.push({
      subjectId: String(s._id), subject: s.name, section: `${s.section.name} · ${s.section.sem}`, students: list.length,
      average: known.length ? pct(known.reduce((t, r) => t + r.attended, 0), known.reduce((t, r) => t + r.eligible, 0)) : null,
      shortage: list.filter(r => r.status === 'shortage').length,
      borderline: list.filter(r => r.status === 'borderline').length,
      good: list.filter(r => r.status === 'good').length
    });
  }
  const weeks = Array.from({ length: 8 }, (_, i) => ({ from: addDays(today, -(7 * (7 - i) + 6)), to: addDays(today, -(7 * (7 - i))), present: 0, total: 0 }));
  if (subjects.length) {
    const marks = await Attendance.aggregate([
      { $match: { college: college._id, subject: { $in: subjects.map(s => s._id) }, date: { $gte: addDays(today, -55), $lte: today } } },
      { $group: { _id: { date: '$date', st: '$status' }, n: { $sum: 1 } } }
    ]);
    marks.forEach(r => {
      const w = weeks.find(x => r._id.date >= x.from && r._id.date <= x.to);
      if (w) { w.total += r.n; if (r._id.st === 'P') w.present += r.n; }
    });
  }
  return { threshold: settings.attendanceThreshold, subjects: rows, trend: weeks.map(w => ({ weekStart: w.from, presentRate: pct(w.present, w.total), marks: w.total })) };
}

module.exports = { forStudent, forTeacher, HORIZON_DAYS };
