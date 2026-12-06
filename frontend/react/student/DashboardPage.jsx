import { useEffect, useState } from 'react';
import { page } from '../lib/page.jsx';
import { studentApi, feesApi } from '../../public/js/api/endpoints.js';
import { timetableApi, courseworkApi, noticeApi, examsApi } from '../../public/js/api/phase2.js';
import { Empty, Icon } from '../components/ui.jsx';
import { formatPct, formatDateTime, formatMoney, formatDate, formatDateLong, plural } from '../../public/js/utils/format.js';

const greeting = now => { const h = now.getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

function dayLabel(day) {
  const iso = date => date.toISOString().slice(0, 10);
  if (day === iso(new Date())) return 'Today';
  return day === iso(new Date(Date.now() + 864e5)) ? 'Tomorrow' : formatDate(day);
}

/** One sentence that says where the student stands, built only from their data. */
function headline(att, fee, due) {
  if (att.shortages.length) {
    const r = att.shortages[0];
    const body = r.classesNeeded === null
      ? `Attendance is ${formatPct(r.percentage)} and the ${att.threshold}% requirement can no longer be reached this term. Please speak to your mentor.`
      : `Attendance is ${formatPct(r.percentage)}, below ${att.threshold}%. Attend the next ${plural(r.classesNeeded, 'class', 'classes')} in a row to recover.`;
    return { tone: 'bad', title: `${r.subject.name} needs attention`, body };
  }
  if (fee?.overdue) return { tone: 'bad', title: 'A fee payment is overdue', body: `${formatMoney(fee.outstandingPaise)} was due on ${formatDate(fee.dueDate)}.` };
  if (due?.[0] && new Date(due[0].deadline) - Date.now() < 48 * 36e5) return { tone: 'warn', title: `"${due[0].title}" is due soon`, body: `Deadline ${formatDateTime(due[0].deadline)}.` };
  return { tone: 'ok', title: 'You are on track', body: 'Attendance meets the requirement and nothing is overdue.' };
}

async function load({ ctx, refresh }) {
  const [dash, fees, timetable, work, notices, results] = await Promise.all([
    studentApi.dashboard(), feesApi.summary().catch(() => null), timetableApi.studentWeek().catch(() => null),
    courseworkApi.mine().catch(() => null), noticeApi.feed().catch(() => null), examsApi.myResults().catch(() => null)
  ]);
  ctx.live.on('notification', refresh);
  return { dash, fees, timetable, work, notices, results };
}

function Meter({ r, threshold }) {
  return (
    <div className={`meter ${r.belowThreshold ? 'low' : ''}`} role="listitem">
      <div className="meter-top"><span className="meter-name">{r.subject.name}</span><span className="meter-pct">{formatPct(r.percentage)}</span></div>
      <div className="meter-bar" role="img" aria-label={`${r.subject.name}: ${formatPct(r.percentage)} attendance, required ${threshold}%`}>
        <i style={{ width: `${Math.min(100, r.percentage ?? 0)}%` }} /><b style={{ left: `${threshold}%` }} />
      </div>
      <div className="meter-sub">{r.eligible ? `${r.attended}/${r.eligible} classes${r.belowThreshold ? ' · below requirement' : ''}` : 'No classes yet'}</div>
    </div>
  );
}

const todayIso = (d = new Date()) => { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const weekdayOf = iso => new Date(`${iso}T00:00:00`).getDay() || 7;
const nowHm = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

/** The classes upcoming in the next days, each with teacher and room; the one in progress or next is marked. */
function withTeacher(classes, week) {
  return classes.map(c => {
    const e = (week || []).find(w => w.dayOfWeek === weekdayOf(c.date) && w.startTime === c.startTime);
    return { ...c, teacher: e?.teacher || '', room: c.room || e?.room || '' };
  });
}

const hm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const startOf = c => c.startTime || '00:00';
const endOf = c => c.endTime || c.startTime || '23:59';

/** A class that has started and not yet ended today (a cancelled class is never ongoing). */
const isOngoing = (c, now) => c.status !== 'cancelled' && c.date === todayIso(now) && startOf(c) <= hm(now) && hm(now) < endOf(c);
const hasEnded = (c, now) => c.date < todayIso(now) || (c.date === todayIso(now) && endOf(c) <= hm(now));

/** Re-reads the clock every 30 seconds, so the greeting and the class lists move on by themselves. */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t); }, []);
  return now;
}

function Schedule({ classes, next, ongoing }) {
  if (!classes) return <Empty>Schedule unavailable.</Empty>;
  if (!classes.length) return <Empty>No classes in the next 7 days.</Empty>;
  const byDay = {};
  classes.forEach(c => { (byDay[c.date] ||= []).push(c); });
  return (
    <ol className="timeline">
      {Object.entries(byDay).map(([day, list]) => (
        <li className="tl-day" key={day}>
          <div className="tl-date">{dayLabel(day)}</div>
          {list.map((c, i) => (
            <div className={`tl-item ${c.status === 'cancelled' ? 'off' : ''} ${c === next || c === ongoing ? 'now' : ''}`} key={i} {...(c === ongoing ? { 'aria-current': 'true' } : {})}>
              <span className="tl-time">{c.startTime || c.slot}{c.endTime && <small>{c.endTime}</small>}</span>
              <span className="tl-body">
                <span className="tl-title"><b>{c.subject}</b>{c.status === 'cancelled' && <span className="badge badge-red">Cancelled</span>}{c === ongoing && <span className="tl-flag live">Ongoing</span>}{c === next && <span className="tl-flag">Up next</span>}</span>
                <span className="meta">{[c.teacher, c.room && `Room ${c.room}`].filter(Boolean).join(' · ')}</span>
              </span>
            </div>
          ))}
        </li>
      ))}
    </ol>
  );
}

/** One figure of the overview strip: a label, the figure itself and one line of context. */
const Fig = ({ label, href, tone, children, hint }) => (
  <a className={`fig ${tone || ''}`} href={href}><span className="fig-label">{label}</span><span className="fig-value">{children}</span><span className="fig-hint">{hint}</span></a>
);

const Row = ({ title, meta }) => <div className="row-item"><div><div className="title">{title}</div><div className="meta">{meta}</div></div></div>;

function dueTag(deadline) {
  const hours = (new Date(deadline) - Date.now()) / 36e5;
  if (hours < 24) return { text: 'Due today', tone: 'bad' };
  if (hours < 48) return { text: 'Due tomorrow', tone: 'warn' };
  return { text: `Due ${formatDate(deadline)}`, tone: '' };
}

const ACTIONS = [
  ['Attendance', 'attendance', 'chart'], ['Timetable', 'timetable', 'calendar'], ['Assignments', 'assignments', 'list'],
  ['Results', 'results', 'receipt'], ['Duty leave', 'duty-leave', 'user'], ['Fees', 'fees', 'card']
];

function Dashboard({ ctx, data }) {
  const { dash, fees, timetable, work, notices, results } = data;
  const { attendance: att, profile } = dash;
  const fee = fees?.current;
  const overall = att.overall;
  const now = useNow();
  // classes that have already ended drop off the list; the one running now is "ongoing", the first to start after it is "next"
  const classes = timetable ? withTeacher(timetable.upcoming.filter(c => !hasEnded(c, now)).slice(0, 5), timetable.week) : null;
  const ongoing = classes ? classes.find(c => isOngoing(c, now)) : null;
  const next = classes ? classes.find(c => c.status !== 'cancelled' && c !== ongoing && !isOngoing(c, now)) : null;
  const pending = work ? work.filter(a => !a.submission && !a.closed && new Date(a.deadline) >= new Date()) : null;
  const note = headline(att, fee, pending);
  const below = overall.percentage !== null && overall.percentage < att.threshold;
  const lastTerm = results?.semesters?.length ? results.semesters[results.semesters.length - 1] : null;

  return (
    <>
      <header className="ws-head">
        <div>
          <div className="eyebrow">{profile.section ? `${profile.section.name} · ${profile.section.sem}` : 'Student'} · {formatDateLong()}</div>
          <h1>{greeting(now)}, {ctx.user.name.split(' ')[0]}.</h1>
        </div>
        <div className="quick">
          <a className="btn btn-outline btn-sm" href="#qr">Mark attendance</a>
          {fee?.outstandingPaise > 0 && <a className="btn btn-primary btn-sm" href="#fees">Pay fees</a>}
        </div>
      </header>

      <section className="overview" aria-label="Academic overview">
        <Fig label="Attendance" href="#attendance" tone={below ? 'bad' : ''} hint={`${overall.attended} of ${overall.eligible} classes · need ${att.threshold}%`}>{formatPct(overall.percentage)}</Fig>
        <Fig label="Ongoing class" href="#timetable" tone={ongoing ? 'live' : ''} hint={ongoing ? `Until ${endOf(ongoing)}${ongoing.room ? ` · Room ${ongoing.room}` : ''}` : 'No class right now'}><span className="fig-text">{ongoing ? ongoing.subject : '—'}</span></Fig>
        <Fig label="Next class" href="#timetable" hint={next ? `${dayLabel(next.date)} · ${next.startTime || next.slot}${next.room ? ` · Room ${next.room}` : ''}` : 'Nothing scheduled'}><span className="fig-text">{next ? next.subject : '—'}</span></Fig>
        <Fig label="Assignments" href="#assignments" tone={pending?.some(a => dueTag(a.deadline).tone === 'bad') ? 'bad' : ''} hint={pending?.length ? `Next: ${pending[0].title}` : 'Nothing pending'}>{pending ? pending.length : '—'}</Fig>
        <Fig label="Fees" href="#fees" tone={fee?.overdue ? 'bad' : ''} hint={fee ? (fee.outstandingPaise ? `Due ${fee.dueDate ? formatDate(fee.dueDate) : 'soon'}` : `Semester ${fee.semesterNumber}`) : 'No fee record'}>
          {fee ? (fee.outstandingPaise ? formatMoney(fee.outstandingPaise).replace(/\.00$/, '') : 'Paid') : '—'}
        </Fig>
        <Fig label="Performance" href="#results" hint={lastTerm ? `Semester ${lastTerm.semesterNumber} GPA ${lastTerm.gpa ?? '—'}` : 'No results published'}>{results?.cgpa ?? '—'}</Fig>
      </section>

      <nav className="actions" aria-label="Quick actions">
        {ACTIONS.map(([label, route, icon]) => <a key={route} className="action" href={`#${route}`}><Icon name={icon} /><span>{label}</span></a>)}
      </nav>

      <div className="dash-layout">
        <div className="dash-main">
          <section className="panel" aria-labelledby="hAtt">
            <div className="sec-head"><h2 id="hAtt">Attendance</h2><a className="btn-link" href="#attendance">Full history</a></div>
            <div className={`verdict ${note.tone}`}><b>{note.title}.</b> {note.body}</div>
            <div className="meters" role="list">
              {att.subjects.length
                ? att.subjects.map((r, i) => <Meter key={i} r={r} threshold={att.threshold} />)
                : <div className="muted">No subjects have been set up for your section yet.</div>}
            </div>
            {dash.alertHistory.length > 0 && (
              <div className="rows mt-16 flush">
                {dash.alertHistory.slice(0, 3).map((a, i) => (
                  <Row key={i} title={`${a.subject}: ${a.status === 'active' ? 'attendance alert' : 'alert resolved'}`} meta={formatDate(a.openedAt)} />
                ))}
              </div>
            )}
          </section>

          <section className="panel" aria-labelledby="hSch">
            <div className="sec-head"><h2 id="hSch">Schedule</h2><a className="btn-link" href="#timetable">Week view</a></div>
            <Schedule classes={classes} next={next} ongoing={ongoing} />
          </section>
        </div>

        <div className="dash-rail">
          <section className="panel" aria-labelledby="hTask">
            <div className="sec-head"><h2 id="hTask">Assignments</h2><a className="btn-link" href="#assignments">All</a></div>
            <ul className="tasks">
              {pending?.slice(0, 5).map(a => {
                const tag = dueTag(a.deadline);
                return (
                  <li key={a.id}><a href="#assignments" className="task">
                    <span className="task-box" aria-hidden="true" />
                    <span className="task-body"><b>{a.title}</b><span className="meta">{a.subject?.name || ''}</span></span>
                    <span className={`task-due ${tag.tone}`}>{tag.text}</span>
                  </a></li>
                );
              })}
              {pending && !pending.length && <li className="muted small pad-y">No assignments are waiting.</li>}
              {dash.pendingDutyLeaves > 0 && <li><a href="#duty-leave" className="task"><span className="task-box" aria-hidden="true" /><span className="task-body"><b>{plural(dash.pendingDutyLeaves, 'leave request')} pending</b><span className="meta">Waiting for a decision</span></span></a></li>}
            </ul>
          </section>

          <section className="panel" aria-labelledby="hUpd">
            <div className="sec-head"><h2 id="hUpd">Announcements</h2><a className="btn-link" href="#announcements">All notices</a></div>
            <div className="notes">
              {notices?.length
                ? notices.slice(0, 4).map(n => (
                  <a className="note" href="#announcements" key={n.id}>
                    <span className="note-meta">{formatDate(n.publishedAt)}{(n.priority === 'urgent' || n.priority === 'high') && <span className="note-flag">Important</span>}{!n.read && <span className="note-new">New</span>}</span>
                    <b>{n.title}</b>
                    {n.body && <span className="note-body">{n.body.length > 110 ? `${n.body.slice(0, 110)}…` : n.body}</span>}
                  </a>
                ))
                : <div className="muted small pad-y">No announcements.</div>}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

export default page(load, Dashboard);
