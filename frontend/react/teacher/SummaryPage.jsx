import { page } from '../lib/page.jsx';
import { facultyApi } from '../../public/js/api/endpoints.js';
import { DataTable, ProgressBar, StatusBadge, EmptyCard, Icon } from '../components/ui.jsx';
import { formatPct } from '../../public/js/utils/format.js';

async function load({ params }) {
  const [rows, subjects] = await Promise.all([facultyApi.summary(params.subjectId), facultyApi.subjects()]);
  return { rows, subject: subjects.find(s => s.id === params.subjectId) };
}

function Summary({ data, ctx }) {
  const { rows, subject } = data;
  const threshold = ctx.settings.attendanceThreshold;
  const short = rows.filter(r => r.belowThreshold).length;
  const average = rows.length ? rows.reduce((total, r) => total + (r.percentage || 0), 0) / rows.length : null;
  const columns = [
    { label: 'Roll No', render: r => <span className="roll">{r.student.rollNo}</span> },
    { label: 'Name', render: r => <span className="cell-strong">{r.student.name}</span> },
    { label: 'Attended', cls: 'right', render: r => r.attended },
    { label: 'Eligible', cls: 'right', render: r => r.eligible },
    { label: 'Duty leave', cls: 'right', render: r => r.exempt },
    { label: 'Attendance', render: r => <ProgressBar percentage={r.percentage} threshold={threshold} /> },
    { label: 'Status', render: r => <StatusBadge status={r.status} /> }
  ];
  return (
    <>
      <a href="#classes" className="back-link"><Icon name="back" /> Back</a>
      <div className="page-header">
        <h1>{subject ? subject.name : 'Subject'} — attendance summary</h1>
        <div className="sub">{subject ? `${subject.section.name} · ${subject.section.sem} · ` : ''}{short} of {rows.length} students below {threshold}%</div>
      </div>
      {rows.length ? <DataTable columns={columns} rows={rows} /> : <EmptyCard>No students are enrolled in this section yet.</EmptyCard>}
      <p className="small muted mt-16">Percentages follow the college policy for approved duty leave. Overall: {formatPct(average)} average.</p>
    </>
  );
}

export default page(load, Summary);
