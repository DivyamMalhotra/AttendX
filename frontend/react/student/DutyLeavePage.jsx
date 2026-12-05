import { useState } from 'react';
import { page } from '../lib/page.jsx';
import { openFormModal } from '../lib/modal.jsx';
import { studentApi, dutyLeaveApi } from '../../public/js/api/endpoints.js';
import { leaveTypesApi } from '../../public/js/api/phase2.js';
import { PageHeader, StatusBadge, EmptyCard, Icon } from '../components/ui.jsx';
import { confirmDialog } from '../../public/js/components/modal.js';
import { readForm, requireFields } from '../../public/js/components/forms.js';
import { toast } from '../../public/js/components/toast.js';
import { formatDate, formatDateTime, todayISO } from '../../public/js/utils/format.js';

const MAX_BYTES = 2 * 1024 * 1024;
const FILE_TYPES = ['application/pdf', 'image/png', 'image/jpeg'];

function LeaveFields({ types }) {
  const [typeId, setTypeId] = useState(types[0]?.id || '');
  const type = types.find(t => t.id === typeId);
  const hint = [type?.description, type?.maxDaysPerRequest ? `Up to ${type.maxDaysPerRequest} days per request.` : ''].filter(Boolean).join(' ');
  return (
    <>
      <div className="field">
        <label htmlFor="dlType">Type of leave</label>
        <select id="dlType" name="leaveTypeId" value={typeId} onChange={e => setTypeId(e.target.value)}>
          {types.map(t => <option key={t.id} value={t.id}>{t.name}{t.requiresDocument ? ' (document required)' : ''}</option>)}
        </select>
        <div className="field-hint" id="dlTypeHint">{hint}</div>
      </div>
      <div className="field-row">
        <div className="field"><label htmlFor="dlFrom">From</label><input id="dlFrom" name="fromDate" type="date" defaultValue={todayISO()} required /></div>
        <div className="field"><label htmlFor="dlTo">To</label><input id="dlTo" name="toDate" type="date" defaultValue={todayISO()} required /></div>
      </div>
      <div className="field">
        <label htmlFor="dlReason">Reason</label>
        <textarea id="dlReason" name="reason" maxLength={500} placeholder="e.g. Representing the college at the inter-university sports meet" required />
      </div>
      <div className="field">
        <label htmlFor="dlDoc">Supporting document <span className="faint">(optional)</span></label>
        <input id="dlDoc" name="document" type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" />
        <div className="field-hint">PDF, PNG or JPEG, up to 2 MB.</div>
      </div>
    </>
  );
}

/** Returns a message when the request cannot be sent, otherwise null. The server checks everything again. */
function problemWith(values, type) {
  if (type?.requiresDocument && !values.document) return `${type.name} needs a supporting document.`;
  if (values.toDate < values.fromDate) return 'The "To" date cannot be before the "From" date.';
  if (values.document && !FILE_TYPES.includes(values.document.type)) return 'Attach a PDF, PNG or JPEG file.';
  if (values.document && values.document.size > MAX_BYTES) return 'The file is larger than 2 MB.';
  return null;
}

function openApply(types, refresh) {
  openFormModal(<LeaveFields types={types} />, {
    title: 'Apply for leave',
    confirmText: 'Submit request',
    async onConfirm(dialog, { showError }) {
      const missing = requireFields(dialog, ['fromDate', 'toDate', 'reason']);
      const values = readForm(dialog);
      const problem = missing || problemWith(values, types.find(t => t.id === values.leaveTypeId));
      if (problem) { showError(problem); return false; }
      const form = new FormData();
      ['leaveTypeId', 'fromDate', 'toDate', 'reason'].forEach(key => form.append(key, values[key]));
      if (values.document) form.append('document', values.document);
      await studentApi.applyDutyLeave(form);
      toast('Duty leave request sent.', 'success');
      refresh();
    }
  });
}

async function cancel(id, refresh) {
  const sure = await confirmDialog({ title: 'Cancel request', message: 'Cancel this duty leave request? The dates will be released.', confirmText: 'Cancel request', danger: true });
  if (!sure) return;
  try { await studentApi.cancelDutyLeave(id); toast('Request cancelled.', 'success'); refresh(); } catch (err) { toast(err.message, 'error'); }
}

function LeaveCard({ r, refresh }) {
  return (
    <div className="card card-pad" style={{ marginBottom: 12 }}>
      <div className="flex-between wrap">
        <div>
          <div className="small muted">{r.leaveType ? r.leaveType.name : 'Duty leave'}</div>
          <div className="strong">{formatDate(r.fromDate)}{r.toDate !== r.fromDate ? ` – ${formatDate(r.toDate)}` : ''}</div>
          <div className="muted small mt-8">{r.reason}</div>
        </div>
        <StatusBadge status={r.status} />
      </div>
      {r.remark && <p className="small mt-8" style={{ marginBottom: 0 }}><b>Reviewer remark:</b> {r.remark}</p>}
      <div className="small faint mt-8">Submitted {formatDateTime(r.createdAt)}{r.mentor ? ` · Reviewer: ${r.mentor}` : ' · Waiting for a mentor to be assigned'}</div>
      <div className="flex gap-8 wrap mt-12">
        {r.hasDocument && (
          <button type="button" className="btn btn-outline btn-sm" onClick={() => dutyLeaveApi.document(r.id).catch(err => toast(err.message, 'error'))}>
            <Icon name="download" /> Supporting document
          </button>
        )}
        {r.status === 'pending' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => cancel(r.id, refresh)}>Cancel request</button>}
      </div>
    </div>
  );
}

function DutyLeave({ data, refresh }) {
  const { requests, types } = data;
  return (
    <>
      <PageHeader title="Leave" subtitle="Apply for duty, medical or personal leave. Your section mentor reviews duty and personal leave; medical leave goes to the designated reviewer."
        actions={<button type="button" className="btn btn-primary" id="applyBtn" onClick={() => openApply(types, refresh)}><Icon name="plus" /> Apply for leave</button>} />
      {requests.length
        ? requests.map(r => <LeaveCard key={r.id} r={r} refresh={refresh} />)
        : <EmptyCard>You haven't applied for duty leave yet.</EmptyCard>}
      <p className="small muted">Pending or rejected requests never change attendance. Whether an approved leave counts towards attendance depends on its type, as set by the college.</p>
    </>
  );
}

async function load() {
  const [requests, types] = await Promise.all([studentApi.dutyLeaves(), leaveTypesApi.forStudent()]);
  return { requests, types };
}

export default page(load, DutyLeave);
