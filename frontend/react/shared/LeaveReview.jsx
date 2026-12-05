import { useState } from 'react';
import { page } from '../lib/page.jsx';
import { openFormModal } from '../lib/modal.jsx';
import { dutyLeaveApi } from '../../public/js/api/endpoints.js';
import { PageHeader, StatusBadge, EmptyCard, Icon, Pager } from '../components/ui.jsx';
import { toast } from '../../public/js/components/toast.js';
import { formatDate, formatDateTime } from '../../public/js/utils/format.js';

const FILTERS = [['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['cancelled', 'Cancelled'], ['', 'All']];
const queueFor = unassigned => (status, number) => (unassigned
  ? dutyLeaveApi.unassigned({ page: number, limit: 20 })
  : dutyLeaveApi.queue({ status: status || undefined, page: number, limit: 20 }));

function decide(id, decision, done) {
  const approve = decision === 'approved';
  openFormModal(
    <>
      <p className="muted small" style={{ marginTop: 0 }}>
        {approve ? 'Approved days will be excluded from the student’s attendance calculation according to the college policy.'
          : 'The student will be told the request was rejected and can see your remark.'}
      </p>
      <div className="field"><label htmlFor="rm">Remark <span className="faint">(optional)</span></label><textarea id="rm" name="remark" maxLength={500} /></div>
    </>,
    {
      title: approve ? 'Approve duty leave' : 'Reject duty leave',
      confirmText: approve ? 'Approve' : 'Reject',
      async onConfirm(dialog) {
        await dutyLeaveApi.review(id, { decision, remark: dialog.querySelector('[name=remark]').value.trim() || undefined });
        toast(`Request ${decision}.`, 'success');
        done();
      }
    });
}

function RequestCard({ r, readOnly, onDecided }) {
  const section = r.student?.section ? ` · ${r.student.section.name}` : '';
  return (
    <div className="card card-pad" style={{ marginBottom: 12 }}>
      <div className="flex-between wrap">
        <div>
          <div className="strong">{r.student?.name || 'Student'}</div>
          <div className="muted small">{r.student?.rollNo}{section} · {formatDate(r.fromDate)}{r.toDate !== r.fromDate ? ` – ${formatDate(r.toDate)}` : ''}</div>
        </div>
        <StatusBadge status={r.status} />
      </div>
      <p style={{ margin: '10px 0 0' }}>{r.reason}</p>
      {r.remark && <p className="small muted" style={{ margin: '6px 0 0' }}><b>Remark:</b> {r.remark}</p>}
      <div className="small faint mt-8">Submitted {formatDateTime(r.createdAt)}</div>
      <div className="flex gap-8 wrap mt-12">
        {r.hasDocument && (
          <button type="button" className="btn btn-outline btn-sm" onClick={() => dutyLeaveApi.document(r.id).catch(err => toast(err.message, 'error'))}>
            <Icon name="download" /> View document
          </button>
        )}
        {r.status === 'pending' && !readOnly && (
          <>
            <button type="button" className="btn btn-success-soft btn-sm" onClick={() => decide(r.id, 'approved', onDecided)}>Approve</button>
            <button type="button" className="btn btn-danger-soft btn-sm" onClick={() => decide(r.id, 'rejected', onDecided)}>Reject</button>
          </>
        )}
      </div>
    </div>
  );
}

/** The server decides what each person may see and approve; this screen only shows it. */
function LeaveRequests({ data: first, unassigned, subtitle }) {
  const fetchQueue = queueFor(unassigned);
  const [status, setStatus] = useState('pending');
  const [result, setResult] = useState(first);

  async function show(nextStatus, number = 1) {
    setStatus(nextStatus);
    try { setResult(await fetchQueue(nextStatus, number)); } catch (err) { toast(err.message, 'error'); }
  }

  const { rows, meta } = result;
  return (
    <>
      <PageHeader title="Duty Leave Requests" subtitle={subtitle} />
      {!unassigned && (
        <div className="toolbar">
          <label className="small muted" htmlFor="statusFilter">Show</label>
          <select id="statusFilter" value={status} onChange={e => show(e.target.value)}>
            {FILTERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
      )}
      {rows.length
        ? rows.map(r => <RequestCard key={r.id} r={r} readOnly={unassigned} onDecided={() => show(status, meta.page)} />)
        : <EmptyCard>{status === 'pending' ? 'No pending requests. 🎉' : 'No requests to show.'}</EmptyCard>}
      <Pager meta={meta} onPage={number => show(status, number)} />
    </>
  );
}

/** Builds the page for mentors (default) or for requests that have no mentor. */
export const leaveReviewPage = ({ unassigned = false, subtitle }) =>
  page(() => queueFor(unassigned)('pending', 1), props => <LeaveRequests {...props} unassigned={unassigned} subtitle={subtitle} />);
