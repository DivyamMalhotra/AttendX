import { page } from '../lib/page.jsx';
import { openReactModal } from '../lib/modal.jsx';
import { can } from '../lib/hooks.js';
import { analyticsApi, mentorApi } from '../../public/js/api/phase2.js';
import { PageHeader, DataTable, Badge } from '../components/ui.jsx';
import { mountTimeline } from '../../public/js/components/timeline.js';
import { formatMoney } from '../../public/js/utils/format.js';

const TONE = { attendance: 'red', fees: 'amber', results: 'red', assignments: 'blue' };

const showTimeline = student => openReactModal(
  <div ref={host => { if (host && !host.hasChildNodes()) mountTimeline(host, query => mentorApi.adminTimeline(student.studentId, query)); }} />,
  { title: `Timeline: ${student.name}`, wide: true, footer: false });

/** At-risk students of the HOD's own departments. The server limits the list to those departments. */
function AtRisk({ data, ctx }) {
  const { rows, meta } = data;
  const timeline = can(ctx, 'timeline.view');
  return (
    <>
      <PageHeader title="At-risk students" subtitle={`${meta.total} flagged in your departments · attendance below ${meta.criteria.attendanceBelow}%`} />
      <DataTable empty="Nobody is flagged right now." rows={rows} columns={[
        { label: 'Roll no', render: r => r.rollNo },
        { label: 'Student', render: r => <><span className="cell-strong">{r.name}</span><div className="small muted">{r.section}</div></> },
        { label: 'Attendance', cls: 'right', render: r => (r.attendance === null ? '—' : `${r.attendance}%`) },
        {
          label: 'Why',
          render: r => (
            <div className="flex gap-8 wrap">
              {r.flags.map((f, i) => <Badge key={i} tone={TONE[f.code] || 'gray'}>{f.code === 'fees' ? `${f.detail} ${formatMoney(f.amountPaise)}` : f.detail}</Badge>)}
            </div>
          )
        },
        { label: '', cls: 'right', render: r => timeline && <button type="button" className="btn btn-outline btn-sm" onClick={() => showTimeline(r)}>Timeline</button> }
      ]} />
      <p className="small muted">The list shows flags only. Counselling notes and medical leave are never included. Thresholds are set by the Administrator under Settings.</p>
    </>
  );
}

export default page(() => analyticsApi.atRisk({ limit: 200 }), AtRisk);
