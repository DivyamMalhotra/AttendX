import { page } from '../lib/page.jsx';
import { studentApi, feesApi } from '../../public/js/api/endpoints.js';
import { timetableApi, courseworkApi, noticeApi } from '../../public/js/api/phase2.js';
import { Badge, Empty, StatusBadge } from '../components/ui.jsx';
import { formatPct, formatDateTime, formatMoney, formatDate, formatDateLong, plural } from '../../public/js/utils/format.js';

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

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
  const [dash, fees, timetable, work, notices] = await Promise.all([
    studentApi.dashboard(), feesApi.summary().catch(() => null), timetableApi.studentWeek().catch(() => null),
    courseworkApi.mine().catch(() => null), noticeApi.feed().catch(() => null)
  ]);
  ctx.live.on('notification', refresh);
  return { dash, fees, timetable, work, notices };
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

function Schedule({ classes }) {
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
            <div className={`tl-item ${c.status === 'cancelled' ? 'off' : ''}`} key={i}>
              <span className="tl-time">{c.startTime || c.slot}</span>
              <span><b>{c.subject}</b>{c.status === 'cancelled' && <> <span className="badge badge-red">Cancelled</span></>}<span className="meta">{c.room ? ` Room ${c.room}` : ''}</span></span>
            </div>
          ))}
        </li>
      ))}
    </ol>
  );
}

const Row = ({ title, meta, children }) => (
  <div className="row-item"><div>{title && <div className="title">{title}</div>}<div className="meta">{meta}</div></div>{children}</div>
);

function Dashboard({ ctx, data }) {
  const { dash, fees, timetable, work, notices } = data;
  const { attendance: att, profile } = dash;
  const fee = fees?.current;
  const overall = att.overall;
  const schedule = timetable ? timetable.upcoming.filter(c => c.status !== 'submitted').slice(0, 6) : null;
  const due = work ? work.filter(a => !a.submission && !a.closed && new Date(a.deadline) >= new Date()).slice(0, 4) : null;
  const note = headline(att, fee, due);
  const below = overall.percentage !== null && overall.percentage < att.threshold;

  return (
    <>
      <header className="ws-head">
        <div>
          <div className="eyebrow">{profile.section ? `${profile.section.name} · ${profile.section.sem}` : 'Student'} · {formatDateLong()}</div>
          <h1>{greeting()}, {ctx.user.name.split(' ')[0]}.</h1>
        </div>
        <div className="quick" role="group" aria-label="Quick actions">
          <a className="btn btn-outline btn-sm" href="#qr">Mark attendance</a>
          <a className="btn btn-outline btn-sm" href="#duty-leave">Apply for leave</a>
          {fee?.outstandingPaise > 0 && <a className="btn btn-primary btn-sm" href="#fees">Pay fees</a>}
        </div>
      </header>

      <section className="focus" aria-labelledby="hFocus">
        <div className="focus-main">
          <h2 id="hFocus" className="sr-only">Attendance health</h2>
          <div className="focus-figure">
            <span className={`big ${below ? 'text-red' : ''}`}>{formatPct(overall.percentage)}</span>
            <span className="cap">overall attendance<br />{overall.attended} of {overall.eligible} classes · requirement {att.threshold}%</span>
          </div>
          <div className={`verdict ${note.tone}`}><b>{note.title}.</b> {note.body}</div>
        </div>
        <div className="meters" role="list">
          {att.subjects.length
            ? att.subjects.map((r, i) => <Meter key={i} r={r} threshold={att.threshold} />)
            : <div className="muted">No subjects have been set up for your section yet.</div>}
        </div>
      </section>

      <div className="cols-3">
        <section aria-labelledby="hSch">
          <div className="sec-head"><h2 id="hSch">Schedule</h2><a className="btn-link" href="#timetable">Week view</a></div>
          <Schedule classes={schedule} />
        </section>

        <section aria-labelledby="hPri">
          <div className="sec-head"><h2 id="hPri">Priorities</h2></div>
          <div className="rows">
            {fee && (
              <Row title={`Semester ${fee.semesterNumber} fee`}
                meta={fee.outstandingPaise ? `${formatMoney(fee.outstandingPaise)} outstanding${fee.dueDate ? ` · due ${formatDate(fee.dueDate)}` : ''}` : 'Paid in full'}>
                <StatusBadge status={fee.status} />
              </Row>
            )}
            {due?.map(a => (
              <Row key={a.id} title={a.title} meta={`${a.subject?.name || ''} · due ${formatDateTime(a.deadline)}`}><a className="btn-link" href="#assignments">Open</a></Row>
            ))}
            {due && !due.length && <Row meta="No assignments are waiting." />}
            {dash.pendingDutyLeaves > 0 && (
              <Row title={`${plural(dash.pendingDutyLeaves, 'leave request')} pending`} meta="Waiting for a decision"><a className="btn-link" href="#duty-leave">View</a></Row>
            )}
          </div>
        </section>

        <section aria-labelledby="hUpd">
          <div className="sec-head"><h2 id="hUpd">Updates</h2><a className="btn-link" href="#announcements">All notices</a></div>
          <div className="rows">
            {notices?.length
              ? notices.slice(0, 4).map(n => <Row key={n.id} title={<>{n.title}{!n.read && <> <Badge tone="green">New</Badge></>}</>} meta={formatDate(n.publishedAt)} />)
              : <Row meta="No announcements." />}
            {dash.alertHistory.slice(0, 2).map((a, i) => (
              <Row key={i} title={`${a.subject}: ${a.status === 'active' ? 'attendance alert' : 'alert resolved'}`} meta={formatDate(a.openedAt)} />
            ))}
          </div>
        </section>
      </div>
    </>
  );
}

export default page(load, Dashboard);
