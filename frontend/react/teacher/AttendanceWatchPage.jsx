import { page } from '../lib/page.jsx';
import { mentorApi } from '../../public/js/api/phase2.js';
import { PageHeader, DataTable, Badge } from '../components/ui.jsx';
import { plural } from '../../public/js/utils/format.js';

const riskColumns = [
  { label: 'Roll no', render: r => r.rollNo },
  { label: 'Student', render: r => <><span className="cell-strong">{r.name}</span><div className="small muted">{r.section || ''}</div></> },
  { label: 'Attendance', cls: 'right', render: r => (r.attendance === null ? '—' : `${r.attendance}%`) },
  { label: 'Why', render: r => <div className="flex gap-8 wrap">{r.flags.map((f, i) => <Badge key={i} tone="red">{f.detail}</Badge>)}</div> }
];

const alertColumns = [
  { label: 'Roll no', render: a => a.rollNo },
  { label: 'Student', render: a => a.name },
  { label: 'Subject', render: a => a.subject },
  { label: 'Attendance', cls: 'right', render: a => `${a.percentage ?? '—'}% (needs ${a.threshold}%)` }
];

/** Attendance alerts and at-risk students among the teacher's own mentees. */
function AttendanceWatch({ data }) {
  const { atRisk, alerts } = data;
  return (
    <>
      <PageHeader title="Attendance watch" subtitle={`Students you mentor · ${atRisk.total} at risk · ${plural(alerts.length, 'open shortage alert')}`} />
      <h2 className="h3">At-risk students</h2>
      <DataTable columns={riskColumns} rows={atRisk.rows} empty="None of your mentees is below the attendance threshold." />
      <h2 className="h3 mt-16">Shortage alerts</h2>
      <DataTable columns={alertColumns} rows={alerts} empty="No open alerts." />
    </>
  );
}

export default page(() => mentorApi.attendanceWatch(), AttendanceWatch);
