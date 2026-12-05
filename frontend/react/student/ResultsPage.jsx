import { useState } from 'react';
import { page } from '../lib/page.jsx';
import { examsApi } from '../../public/js/api/phase2.js';
import { PageHeader, DataTable, Badge, EmptyCard } from '../components/ui.jsx';
import { act } from '../../public/js/components/kit.js';
import { formatDate } from '../../public/js/utils/format.js';

const keyOf = s => `${s.session.id}:${s.semesterNumber}`;

const columns = [
  { label: 'Subject', render: e => <><span className="cell-strong">{e.subject}</span> <span className="faint small">{e.subjectCode || ''}</span></> },
  { label: 'Exam', render: e => `${e.exam} · ${formatDate(e.date)}` },
  { label: 'Marks', cls: 'right', render: e => (e.state === 'absent' ? 'Absent' : `${e.marks}/${e.maxMarks}`) },
  { label: 'Grade', render: e => <Badge tone={e.passed ? 'green' : 'red'}>{String(e.grade)}</Badge> }
];

/** Academic record: pick a period to see its subjects and GPA. Also used by the parent portal. */
function Results({ data: record, ctx }) {
  const periods = record.semesters;
  const [selected, setSelected] = useState(periods.length ? keyOf(periods[periods.length - 1]) : null);
  const period = periods.find(p => keyOf(p) === selected);

  function reportCard() {
    const [sessionId, semesterNumber] = selected.split(':');
    act(() => examsApi.myReportCard({ sessionId, semesterNumber }));
  }

  return (
    <>
      <PageHeader title="Results" subtitle="Only results published by the examination cell appear here. Pending papers are not shown until published." />
      {!period ? <EmptyCard>No results have been published yet.</EmptyCard> : (
        <>
          <div className="stmt">
            <div>
              <div className="toolbar">
                <select id="period" aria-label="Academic period" value={selected} onChange={e => setSelected(e.target.value)}>
                  {periods.map(p => <option key={keyOf(p)} value={keyOf(p)}>{p.session.name} · Semester {p.semesterNumber}</option>)}
                </select>
                {ctx.user.role === 'student' && <button type="button" className="btn btn-outline btn-sm" onClick={reportCard}>Report card (PDF)</button>}
              </div>
              <DataTable columns={columns} rows={period.exams} />
            </div>
            <div className="stmt-balance">
              <div className="lbl">Semester GPA</div>
              <div className={`amt ${period.status === 'FAIL' ? 'due' : 'clear'}`}>{period.gpa ?? '—'}</div>
              <div className="muted small">{period.status ? `Result: ${period.status}` : 'No GPA subjects yet'} · {period.credits} credits</div>
              <div className="mt-16"><div className="lbl">Cumulative GPA</div><div className="display" style={{ fontSize: 32 }}>{record.cgpa ?? '—'}</div></div>
            </div>
          </div>
          <section>
            <div className="sec-head"><h2>History</h2></div>
            <div className="rows">
              {[...periods].reverse().map(p => (
                <div className="row-item" key={keyOf(p)}>
                  <div><div className="title">{p.session.name} · Semester {p.semesterNumber}</div><div className="meta">{p.subjects.length} subjects · {p.credits} credits</div></div>
                  <div className="flex gap-12">
                    <b className="num">GPA {p.gpa ?? '—'}</b>
                    {p.status && <Badge tone={p.status === 'PASS' ? 'green' : 'red'}>{p.status}</Badge>}
                    <button type="button" className="btn-link" onClick={() => { setSelected(keyOf(p)); window.scrollTo(0, 0); }}>View</button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </>
  );
}

async function load({ ctx, refresh }) {
  const record = await examsApi.myResults();
  ctx.live.on('notification', refresh);
  return record;
}

export default page(load, Results);
