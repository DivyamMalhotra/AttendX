// Attendance marking for ONE class session = subject + date + time slot.
// The same screen creates a new session or corrects an existing one. The server also refuses duplicates.
import { useEffect, useRef, useState } from 'react';
import { page } from '../lib/page.jsx';
import { facultyApi } from '../../public/js/api/endpoints.js';
import { Icon } from '../components/ui.jsx';
import { toast } from '../../public/js/components/toast.js';
import { formatDate, todayISO, plural } from '../../public/js/utils/format.js';

const marksFrom = students => Object.fromEntries(students.filter(s => s.status).map(s => [s.id, s.status]));

async function load({ params }) {
  if (params.sessionId) {
    const d = await facultyApi.session(params.sessionId);
    return { editing: true, subject: d.subject, students: d.students, date: d.session.date, slot: d.session.slot, sessionId: d.session.id };
  }
  const [subjects, students] = await Promise.all([facultyApi.subjects(), facultyApi.students(params.subjectId)]);
  const subject = subjects.find(s => s.id === params.subjectId);
  if (!subject) throw new Error('This subject is not assigned to you.');
  return { editing: false, subject, students, date: todayISO(), slot: null, sessionId: null };
}

/** One student with Present / Absent buttons. Keys P and A mark, arrows move. */
function StudentRow({ s, mark, onToggle, onSet }) {
  function keyDown(e) {
    if (e.target.tagName === 'BUTTON') return;
    const key = e.key.toLowerCase();
    const row = e.currentTarget;
    if (key === 'p' || key === 'a') {
      e.preventDefault();
      onSet(s.id, key.toUpperCase());
      (row.nextElementSibling || row).focus();
    } else if (key === 'arrowdown' || key === 'arrowup') {
      e.preventDefault();
      (key === 'arrowdown' ? row.nextElementSibling : row.previousElementSibling)?.focus();
    }
  }
  const button = (value, label) => (
    <button type="button" className={`seg-${value.toLowerCase()} ${mark === value ? 'on' : ''}`} aria-pressed={mark === value} onClick={() => onToggle(s.id, value)}>{label}</button>
  );
  return (
    <div className={`rrow ${mark === 'P' ? 'is-p' : mark === 'A' ? 'is-a' : ''}`} role="listitem" tabIndex={0} onKeyDown={keyDown}>
      <span className="roll">{s.rollNo}</span><span className="rname">{s.name}</span>
      <span className="seg" role="group" aria-label={`Attendance for ${s.name}`}>{button('P', 'Present')}{button('A', 'Absent')}</span>
    </div>
  );
}

function Confirmation({ done, subjectId }) {
  return (
    <div className="confirm-screen">
      <div className="confirm-icon"><Icon name="check" /></div>
      <h2>{done.created ? 'Attendance submitted' : 'Attendance updated'}</h2>
      <p>{done.present} present, {done.absent} absent · {formatDate(done.date)}, {done.slot}</p>
      <div className="flex gap-10" style={{ justifyContent: 'center' }}>
        <a href="#classes" className="btn btn-primary">Back to My Classes</a>
        <a href={`#session/new/${subjectId}`} className="btn btn-outline">Mark another session</a>
      </div>
    </div>
  );
}

function Session({ data, ctx }) {
  const { editing, subject, students } = data;
  const slots = ctx.timeSlots;
  const [date, setDate] = useState(data.date);
  const [slot, setSlot] = useState(data.slot || slots[1]);
  const [sessionId, setSessionId] = useState(data.sessionId);
  const [marks, setMarks] = useState(() => marksFrom(students));
  const [status, setStatus] = useState({ text: '', tone: 'muted' });
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const latest = useRef(0);          // ignores the answer for a date/slot the teacher has already left
  const savedId = useRef(data.sessionId);

  /** Asks the server whether this date and slot already has attendance. */
  async function checkSlot() {
    const mine = ++latest.current;
    if (!date) return setStatus({ text: 'Choose a date.', tone: 'red' });
    if (editing && savedId.current) return setStatus({ text: `Editing the session of ${formatDate(date)}. Changing the date or slot moves it.`, tone: 'muted' });
    try {
      const found = await facultyApi.lookup({ subjectId: subject.id, date, slot });
      const saved = found.exists ? await facultyApi.session(found.sessionId) : null;
      if (mine !== latest.current) return;
      if (saved) {
        setMarks(marksFrom(saved.students));
        const { present, absent } = saved.session.counts;
        setStatus({ text: `Attendance for this slot was already submitted (${present} present, ${absent} absent). It is loaded below — saving will correct it.`, tone: 'amber' });
      } else {
        if (savedId.current) setMarks({});
        setStatus({ text: 'Not submitted yet for this date and slot.', tone: 'muted' });
      }
      savedId.current = saved ? found.sessionId : null;
      setSessionId(savedId.current);
    } catch (err) { setStatus({ text: err.message, tone: 'red' }); }
  }

  useEffect(() => { checkSlot(); }, [date, slot]);

  const toggle = (id, value) => setMarks(m => ({ ...m, [id]: m[id] === value ? undefined : value }));
  const set = (id, value) => setMarks(m => ({ ...m, [id]: value }));
  const markAll = value => setMarks(Object.fromEntries(students.map(s => [s.id, value])));

  const present = students.filter(s => marks[s.id] === 'P').length;
  const absent = students.filter(s => marks[s.id] === 'A').length;
  const unmarked = students.length - present - absent;
  const query = filter.trim().toLowerCase();
  const shown = students.filter(s => !query || s.name.toLowerCase().includes(query) || String(s.rollNo).toLowerCase().includes(query));

  async function submit() {
    setBusy(true);
    const records = students.map(s => ({ studentId: s.id, status: marks[s.id] }));
    try {
      let created = false;
      if (sessionId) await facultyApi.updateSession(sessionId, { date, slot, records });
      else created = (await facultyApi.submit({ subjectId: subject.id, date, slot, records, expectNew: true })).created;
      setDone({ created, present, absent, date, slot });
    } catch (err) {
      if (err.code === 'SESSION_EXISTS') {
        toast('Someone has just submitted this slot. Loading it so you can review and correct it.', 'error');
        await checkSlot();
      } else toast(err.message, 'error');
      setBusy(false);
    }
  }

  if (done) return <Confirmation done={done} subjectId={subject.id} />;

  return (
    <>
      <a href="#classes" className="back-link"><Icon name="back" /> My classes</a>
      <div className="console">
        <div className="console-head">
          <div><h1>{subject.name}</h1><div className="sub">{subject.section.name} · {subject.section.sem}</div></div>
          <div className="console-ctx">
            <div className="field"><label htmlFor="sessDate">Date</label><input type="date" id="sessDate" value={date} max={todayISO()} onChange={e => setDate(e.target.value)} /></div>
            <div className="field">
              <label htmlFor="sessSlot">Time slot</label>
              <select id="sessSlot" value={slot} onChange={e => setSlot(e.target.value)}>{slots.map(t => <option key={t} value={t}>{t}</option>)}</select>
            </div>
          </div>
        </div>
        <div className={`session-status ${status.tone === 'muted' ? 'muted' : `text-${status.tone}`}`} id="sessStatus" role="status">{status.text}</div>

        <div className="console-tools">
          <div className="search-box"><input type="search" id="stuSearch" placeholder="Find a student by name or roll number" aria-label="Find a student" value={filter} onChange={e => setFilter(e.target.value)} /></div>
          <div className="tally" aria-live="polite">
            <span className="t-p"><b id="cntP">{present}</b> present</span><span className="t-a"><b id="cntA">{absent}</b> absent</span><span className="t-u"><b id="cntU">{unmarked}</b> unmarked</span>
          </div>
          <div className="flex gap-8">
            <button type="button" className="btn btn-outline btn-sm" id="allP" onClick={() => markAll('P')}>All present</button>
            <button type="button" className="btn btn-outline btn-sm" id="allA" onClick={() => markAll('A')}>All absent</button>
          </div>
        </div>

        <div className="roster" id="rows" role="list" aria-label={`Students of ${subject.name}`}>
          {shown.length
            ? shown.map(s => <StudentRow key={s.id} s={s} mark={marks[s.id]} onToggle={toggle} onSet={set} />)
            : <div className="empty-state">No student matches this search.</div>}
        </div>
        <p className="small muted">Tip: select a student and press <kbd>P</kbd> or <kbd>A</kbd>; the next student is selected automatically.</p>

        <div className="console-bar">
          <div className="small muted" id="barMsg">{unmarked ? `${plural(unmarked, 'student')} still to mark` : 'Everyone is marked. Ready to submit.'}</div>
          <button type="button" className="btn btn-primary btn-lg" id="submitBtn" disabled={busy || !students.length || unmarked > 0} onClick={submit}>
            {busy ? <span className="spinner" /> : sessionId ? 'Update attendance' : 'Submit attendance'}
          </button>
        </div>
      </div>
    </>
  );
}

export default page(load, Session);
