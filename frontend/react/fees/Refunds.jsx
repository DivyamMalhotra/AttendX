// Refunds, assessed late fees and the late-fee policy.
import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { can } from '../lib/hooks.js';
import { financeApi } from '../../public/js/api/phase2.js';
import { feeAdminApi } from '../../public/js/api/endpoints.js';
import { PageHeader, DataTable, StatusPill, Card, Tabs, Loader } from '../components/ui.jsx';
import { act, confirmThen } from '../../public/js/components/kit.js';
import { formatMoney, formatDate, parseRupees } from '../../public/js/utils/format.js';

const studentColumn = {
  label: 'Student',
  render: r => <><span className="cell-strong">{r.student?.user?.name}</span><div className="small muted">{r.student?.rollNo}</div></>
};

async function requestRefund(done) {
  const { rows } = await feeAdminApi.transactions({ status: 'success', limit: 100 });
  openForm({
    title: 'Request a refund', submit: 'Request refund', intro: 'Choose the verified payment and the amount to return. Another person must approve before money moves.',
    fields: [
      { name: 'paymentId', type: 'select', label: 'Payment', required: true, options: rows.map(p => ({ value: p.id || p._id, label: `${p.rollNo || p.rollNoSnapshot || ''} · ${formatMoney(p.amountPaise)} · ${formatDate(p.paidAt)}` })) },
      { name: 'amount', label: 'Refund amount (INR)', required: true, placeholder: '2500.00' },
      { name: 'reason', type: 'textarea', label: 'Reason', required: true, max: 300 },
      { name: 'reduceFee', type: 'checkbox', label: 'Also reduce the fee by this amount (for over-collection)' }
    ],
    async onSubmit({ amount, ...v }) {
      const amountPaise = parseRupees(amount);
      if (!amountPaise) throw new Error('Enter a valid amount.');
      await financeApi.requestRefund({ ...v, amountPaise });
      done();
    }
  });
}

const reject = (id, done) => openForm({
  title: 'Reject refund', submit: 'Reject',
  fields: [{ name: 'note', type: 'textarea', label: 'Note', max: 300 }],
  async onSubmit(v) { await financeApi.rejectRefund(id, v.note); done(); }
});

const approve = (id, done) => confirmThen({
  title: 'Approve refund', message: 'Approving sends the refund to the payment gateway.', confirmText: 'Approve',
  run: () => financeApi.approveRefund(id), success: 'Refund approved.', after: done
});

function RefundList({ ctx }) {
  const approver = can(ctx, 'refunds.approve');
  const button = (label, tone, onClick) => <button type="button" className={`btn ${tone} btn-sm`} onClick={onClick}>{label}</button>;
  return (
    <Loader load={() => financeApi.refunds({ limit: 50 })}>
      {({ rows }, reload) => (
        <>
          {can(ctx, 'refunds.request') && <div className="toolbar"><button type="button" className="btn btn-primary" id="newRefund" onClick={() => requestRefund(reload)}>Request a refund</button></div>}
          <DataTable empty="No refunds yet." rows={rows} columns={[
            studentColumn,
            { label: 'Amount', cls: 'right', render: r => formatMoney(r.amountPaise) },
            { label: 'Reason', render: r => r.reason },
            { label: 'Requested by', render: r => r.requestedBy?.name },
            { label: 'Status', render: r => <StatusPill status={r.status} /> },
            {
              label: '', cls: 'right',
              render: r => (
                <>
                  {r.status === 'requested' && approver && <>{button('Approve', 'btn-primary', () => approve(r._id, reload))} {button('Reject', 'btn-outline', () => reject(r._id, reload))}</>}
                  {r.status === 'failed' && approver && button('Retry', 'btn-outline', () => act(() => financeApi.retryRefund(r._id), { success: 'Retried.', after: reload }))}
                  {r.failureReason && <div className="small text-red">{r.failureReason}</div>}
                </>
              )
            }
          ]} />
        </>
      )}
    </Loader>
  );
}

const waive = (id, done) => openForm({
  title: 'Waive late fee', submit: 'Waive',
  fields: [{ name: 'reason', type: 'textarea', label: 'Reason', max: 300 }],
  async onSubmit(v) { await financeApi.waive(id, v.reason); done(); }
});

function LateFeeList({ ctx }) {
  return (
    <Loader load={() => financeApi.lateFees({ limit: 50 })}>
      {({ rows }, reload) => (
        <>
          {can(ctx, 'fees.configure') && (
            <div className="toolbar"><button type="button" className="btn btn-outline" onClick={() => act(() => financeApi.runLateFees(), { success: 'Assessment finished.', after: reload })}>Assess late fees now</button></div>
          )}
          <DataTable empty="No late fees have been assessed." rows={rows} columns={[
            studentColumn,
            { label: 'Fee', render: r => (r.assignment ? `Semester ${r.assignment.semesterNumber} · due ${formatDate(r.assignment.dueDate)}` : '') },
            { label: 'Period', render: r => r.periodKey },
            { label: 'Amount', cls: 'right', render: r => formatMoney(r.amountPaise) },
            { label: 'Status', render: r => <StatusPill status={r.status} /> },
            { label: '', cls: 'right', render: r => r.status === 'assessed' && r.applied && can(ctx, 'latefees.waive') && <button type="button" className="btn btn-outline btn-sm" onClick={() => waive(r._id, reload)}>Waive</button> }
          ]} />
        </>
      )}
    </Loader>
  );
}

function PolicyForm({ policy: p, editable }) {
  function save(event) {
    event.preventDefault();
    const f = event.target.elements;
    act(() => financeApi.savePolicy({
      active: f.active.checked, graceDays: Number(f.graceDays.value), mode: f.mode.value, flatPaise: parseRupees(f.flat.value) ?? 0,
      percentBp: Math.round(Number(f.percent.value) * 100), period: f.period.value, capPaise: parseRupees(f.cap.value) ?? 0
    }), { success: 'Policy saved.' });
  }
  const off = !editable;
  const rupees = paise => ((paise || 0) / 100).toFixed(2);
  return (
    <Card title="Late-fee policy">
      <form id="pol" onSubmit={save}>
        <label className="check"><input type="checkbox" name="active" defaultChecked={p.active} disabled={off} /> Charge late fees on overdue fees</label>
        <div className="field-row">
          <div className="field"><label>Grace days<input name="graceDays" type="number" min="0" defaultValue={p.graceDays ?? 0} disabled={off} /></label></div>
          <div className="field">
            <label>How it is calculated
              <select name="mode" defaultValue={p.mode === 'percent' ? 'percent' : 'flat'} disabled={off}><option value="flat">Fixed amount</option><option value="percent">Percentage of the balance</option></select>
            </label>
          </div>
        </div>
        <div className="field-row">
          <div className="field"><label>Fixed amount (INR)<input name="flat" defaultValue={rupees(p.flatPaise)} disabled={off} /></label></div>
          <div className="field"><label>Percentage<input name="percent" type="number" step="0.01" min="0" max="100" defaultValue={(p.percentBp || 0) / 100} disabled={off} /></label></div>
        </div>
        <div className="field-row">
          <div className="field">
            <label>Repeats
              <select name="period" defaultValue={p.period} disabled={off}>{['once', 'daily', 'weekly', 'monthly'].map(x => <option key={x}>{x}</option>)}</select>
            </label>
          </div>
          <div className="field"><label>Maximum per fee (INR, 0 = none)<input name="cap" defaultValue={rupees(p.capPaise)} disabled={off} /></label></div>
        </div>
        {editable && <button className="btn btn-primary" type="submit">Save policy</button>}
      </form>
    </Card>
  );
}

function Refunds({ ctx }) {
  const tabs = [
    can(ctx, 'refunds.request', 'refunds.approve') && { key: 'refunds', label: 'Refunds', render: () => <RefundList ctx={ctx} /> },
    can(ctx, 'fees.configure', 'fees.view', 'latefees.waive') && { key: 'late', label: 'Late fees', render: () => <LateFeeList ctx={ctx} /> },
    can(ctx, 'fees.configure', 'fees.view') && {
      key: 'policy', label: 'Late-fee policy',
      render: () => <Loader load={() => financeApi.policy()}>{policy => <PolicyForm policy={policy} editable={can(ctx, 'fees.configure')} />}</Loader>
    }
  ].filter(Boolean);
  return (
    <>
      <PageHeader title="Refunds & late fees" subtitle="Refunds need one person to request and a different person to approve." />
      <Tabs items={tabs} />
    </>
  );
}

export default page(async () => null, Refunds);
