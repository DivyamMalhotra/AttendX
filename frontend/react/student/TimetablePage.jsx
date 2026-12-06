import { useEffect, useState } from 'react';
import { page } from '../lib/page.jsx';
import { timetableApi } from '../../public/js/api/phase2.js';
import { PageHeader, EmptyCard } from '../components/ui.jsx';
import { formatDate } from '../../public/js/utils/format.js';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const HOUR = 56;   // pixels per hour in the week grid
const minutes = time => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };

/** The "now" line on today's column. It moves once a minute. */
function NowLine({ startHour, height }) {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const top = ((now.getHours() * 60 + now.getMinutes() - startHour * 60) * HOUR) / 60;
  return <div className="tt-now" id="ttNow" hidden={top < 0 || top > height} style={{ top }} />;
}

/** Weekly grid with a time axis (desktop). */
function WeekGrid({ days, week, today }) {
  const start = Math.floor(Math.min(...week.map(e => minutes(e.startTime))) / 60);
  const end = Math.ceil(Math.max(...week.map(e => minutes(e.endTime))) / 60);
  const hours = Array.from({ length: end - start }, (_, i) => start + i);
  const height = hours.length * HOUR;
  const topOf = time => ((minutes(time) - start * 60) * HOUR) / 60;
  return (
    <div className="tt" style={{ '--cols': days.length }}>
      <div className="tt-head"><span />{days.map(d => <span key={d.n} className={d.n === today ? 'today' : ''}>{d.name.slice(0, 3)}</span>)}</div>
      <div className="tt-body" style={{ height }}>
        <div className="tt-axis">{hours.map(h => <span key={h} style={{ top: (h - start) * HOUR }}>{String(h).padStart(2, '0')}:00</span>)}</div>
        {days.map(d => (
          <div key={d.n} className={`tt-col ${d.n === today ? 'today' : ''}`} data-day={d.n}>
            {hours.map(h => <i key={h} className="tt-line" style={{ top: (h - start) * HOUR }} />)}
            {d.rows.map((e, i) => (
              <div key={i} className="tt-ev" title={`${e.subject} · ${e.teacher || ''}`}
                style={{ top: topOf(e.startTime), height: Math.max(30, topOf(e.endTime) - topOf(e.startTime) - 2) }}>
                <b>{e.subject}</b><span>{e.startTime}–{e.endTime}</span>{e.room && <span>Room {e.room}</span>}
              </div>
            ))}
            {d.n === today && <NowLine startHour={start} height={height} />}
          </div>
        ))}
      </div>
    </div>
  );
}

/** The same week as a day-by-day list (phones). */
function Agenda({ days, today }) {
  return (
    <div className="tt-agenda" aria-label="Agenda">
      {days.filter(d => d.rows.length).map(d => (
        <section key={d.n}>
          <h2 className={`agenda-day ${d.n === today ? 'today' : ''}`}>{d.name}{d.n === today ? ' · today' : ''}</h2>
          <div className="rows">
            {d.rows.map((e, i) => (
              <div className="row-item" key={i}>
                <div><div className="title">{e.subject}</div><div className="meta">{e.teacher || ''}{e.room ? ` · Room ${e.room}` : ''}</div></div>
                <span className="num">{e.startTime}–{e.endTime}</span>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

const CLASS_STATE = { cancelled: ['red', 'Cancelled'], submitted: ['green', 'Held'] };

function Timetable({ data }) {
  const { week, upcoming } = data;
  const today = new Date().getDay() || 7;   // Monday = 1 ... Sunday = 7
  const days = DAYS.map((name, i) => ({ name, n: i + 1, rows: week.filter(e => e.dayOfWeek === i + 1) })).filter(d => d.rows.length || d.n <= 5);
  const changes = upcoming.filter(c => c.status === 'cancelled');
  return (
    <>
      <PageHeader title="Timetable" subtitle="Your weekly classes. Changes in the next 7 days appear as notices." />
      {changes.length > 0 && (
        <div className="notice notice-warning" role="status">
          <div>
            <div className="notice-title">Class changes</div>
            {changes.map((c, i) => <div key={i}>{formatDate(c.date)} · {c.subject}{c.startTime ? ` (${c.startTime})` : ''}: cancelled{c.cancelReason ? ` — ${c.cancelReason}` : ''}</div>)}
          </div>
        </div>
      )}
      {!week.length ? <EmptyCard>No timetable has been published for your class yet.</EmptyCard> : (
        <>
          <WeekGrid days={days} week={week} today={today} />
          <Agenda days={days} today={today} />
          <h2 className="sec-title">Next 7 days</h2>
          <div className="rows">
            {upcoming.map((c, i) => {
              const [tone, label] = CLASS_STATE[c.status] || ['gray', 'Scheduled'];
              return (
                <div className={`row-item ${c.status === 'cancelled' ? 'alert' : ''}`} key={i}>
                  <div><div className="title">{c.subject}</div><div className="meta">{formatDate(c.date)} · {c.startTime ? `${c.startTime}–${c.endTime}` : c.slot}{c.room ? ` · Room ${c.room}` : ''}</div></div>
                  {c.status && c.status !== 'scheduled' && <span className={`badge badge-${tone}`}>{label}</span>}
                </div>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

export default page(() => timetableApi.studentWeek(), Timetable);
