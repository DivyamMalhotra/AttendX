import { page } from '../lib/page.jsx';
import { useFilters, useList } from '../lib/hooks.js';
import { adminApi } from '../../public/js/api/endpoints.js';
import { PageHeader, DataTable, ProgressBar, StatusBadge, Pager } from '../components/ui.jsx';
import { toast } from '../../public/js/components/toast.js';

const filters = { sectionId: '', subjectId: '', below: true, page: 1 };
const PER_PAGE = 50;

const query = () => ({ sectionId: filters.sectionId || undefined, subjectId: filters.subjectId || undefined, belowThreshold: filters.below ? 'true' : undefined });
const fetchReport = () => adminApi.attendanceReport(query());

function AttendanceReports({ data, ctx }) {
  const { sections } = data;
  const threshold = ctx.settings.attendanceThreshold;
  const [f, change] = useFilters(filters);
  const [rows] = useList(data.rows, fetchReport, [f.sectionId, f.subjectId, f.below]);

  const subjects = sections
    .filter(s => !f.sectionId || s._id === f.sectionId)
    .flatMap(s => s.subjects.map(sub => ({ id: sub._id, label: `${s.name} — ${sub.name}` })));
  const shown = rows.slice((f.page - 1) * PER_PAGE, f.page * PER_PAGE);
  const exportCsv = () => adminApi.exportAttendance(query()).catch(err => toast(err.message, 'error'));

  return (
    <>
      <PageHeader title="Attendance reports" subtitle={`Required attendance: ${threshold}% per subject. Shortage alerts and at-risk lists are handled by each student's mentor (Teacher → Attendance watch).`} />
      <div className="toolbar">
        <select id="repSection" aria-label="Section" value={f.sectionId} onChange={e => change({ sectionId: e.target.value, subjectId: '' })}>
          <option value="">All sections</option>
          {sections.map(s => <option key={s._id} value={s._id}>{s.name} · {s.sem}</option>)}
        </select>
        <select id="repSubject" aria-label="Subject" value={f.subjectId} onChange={e => change({ subjectId: e.target.value })}>
          <option value="">All subjects</option>
          {subjects.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <label className="check" style={{ margin: 0 }}><input type="checkbox" id="repBelow" checked={f.below} onChange={e => change({ below: e.target.checked })} /> Only below {threshold}%</label>
        <button type="button" className="btn btn-outline" id="repCsv" onClick={exportCsv}>Export CSV</button>
      </div>
      <DataTable empty="Nothing to show for these filters." rows={shown.map((r, i) => ({ ...r, id: i }))} columns={[
        { label: 'Roll No', render: r => <span className="roll">{r.rollNo}</span> },
        { label: 'Student', render: r => <span className="cell-strong">{r.name}</span> },
        { label: 'Subject', render: r => r.subject },
        { label: 'Attended', cls: 'right', render: r => r.attended },
        { label: 'Eligible', cls: 'right', render: r => r.eligible },
        { label: 'Duty leave', cls: 'right', render: r => r.exempt },
        { label: 'Attendance', render: r => <ProgressBar percentage={r.percentage} threshold={threshold} /> },
        { label: 'Status', render: r => <StatusBadge status={r.status} /> }
      ]} />
      <Pager meta={{ total: rows.length, page: f.page, pages: Math.ceil(rows.length / PER_PAGE) }} onPage={number => change({ page: number })} />
    </>
  );
}

async function load() {
  const [sections, rows] = await Promise.all([adminApi.sections(), fetchReport()]);
  return { sections, rows };
}

export default page(load, AttendanceReports);
