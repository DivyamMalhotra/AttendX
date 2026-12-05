import { page } from '../lib/page.jsx';
import { openReactModal } from '../lib/modal.jsx';
import { useFilters, useList } from '../lib/hooks.js';
import { feeAdminApi } from '../../public/js/api/endpoints.js';
import { PageHeader, DataTable, StatusBadge, Pager, Icon } from '../components/ui.jsx';
import { toast } from '../../public/js/components/toast.js';
import { formatMoney, formatDateTime, cap } from '../../public/js/utils/format.js';

const filters = { status: '', from: '', to: '', q: '', needsReview: false, page: 1 };

const query = () => ({
  status: filters.status || undefined, from: filters.from || undefined, to: filters.to || undefined,
  q: filters.q.trim() || undefined, needsReview: filters.needsReview ? 'true' : undefined
});
const fetchTransactions = () => feeAdminApi.transactions({ ...query(), page: filters.page, limit: 25 });

function Details({ t }) {
  return (
    <>
      <dl className="kv">
        <dt>Transaction ID</dt><dd className="small">{t._id}</dd>
        <dt>Student</dt><dd>{t.student?.user?.name} ({t.rollNoSnapshot})</dd>
        <dt>Amount</dt><dd>{formatMoney(t.amountPaise)} {t.currency}</dd>
        <dt>Status</dt><dd><StatusBadge status={t.status} />{t.simulated ? ' (simulated test payment)' : ''}</dd>
        <dt>Provider</dt><dd>{t.provider}</dd>
        <dt>Gateway order</dt><dd className="small">{t.providerOrderId}</dd>
        <dt>Gateway payment</dt><dd className="small">{t.providerPaymentId || '—'}</dd>
        <dt>Receipt</dt><dd>{t.receiptNo || '—'}</dd>
        <dt>Applied to fee</dt><dd>{t.applied ? 'Yes' : 'No'}{t.needsReview ? ' — needs administrator review' : ''}</dd>
        {t.failureReason && <><dt>Failure reason</dt><dd>{t.failureReason}</dd></>}
      </dl>
      <h4 className="card-section-label mt-16">Event trail</h4>
      {(t.events || []).map((event, i) => (
        <div className="small" style={{ padding: '4px 0', borderBottom: '1px solid var(--line)' }} key={i}>
          <b>{event.type}</b> · {formatDateTime(event.at)}
          {event.detail && <> · <span className="muted">{typeof event.detail === 'string' ? event.detail : JSON.stringify(event.detail)}</span></>}
        </div>
      ))}
      {t.receiptId && (
        <div className="mt-16">
          <button type="button" className="btn btn-outline" onClick={() => feeAdminApi.receipt(t.receiptId).catch(err => toast(err.message, 'error'))}><Icon name="download" /> Download receipt</button>
        </div>
      )}
    </>
  );
}

async function showDetails(id) {
  try {
    const transaction = await feeAdminApi.transaction(id);
    openReactModal(<Details t={transaction} />, { title: 'Transaction details', wide: true, footer: false });
  } catch (err) { toast(err.message, 'error'); }
}

function Transactions({ data: first }) {
  const [f, change] = useFilters(filters);
  const [{ rows, meta }, reload] = useList(first, fetchTransactions, [f.status, f.from, f.to, f.q, f.needsReview, f.page]);

  async function reconcile(id) {
    try {
      const payment = await feeAdminApi.reconcile(id);
      toast(`Gateway status: ${payment.status}.`, payment.status === 'success' ? 'success' : 'info');
      reload();
    } catch (err) { toast(err.message, 'error'); }
  }

  const canReconcile = t => ['created', 'pending'].includes(t.status) || (t.status === 'success' && !t.receiptNo);

  return (
    <>
      <PageHeader title="Transactions" subtitle="Every payment attempt. Only the payment gateway can confirm a payment: use “Reconcile” to ask it for the latest status."
        actions={<button type="button" className="btn btn-outline" id="exportTx" onClick={() => feeAdminApi.exportTransactions(query()).catch(err => toast(err.message, 'error'))}>Export CSV</button>} />
      <div className="toolbar">
        <input type="search" id="tq" placeholder="Roll no, order, payment or receipt id" aria-label="Search transactions" style={{ minWidth: 250 }} value={f.q} onChange={e => change({ q: e.target.value })} />
        <select id="tStatus" aria-label="Status" value={f.status} onChange={e => change({ status: e.target.value })}>
          <option value="">Any status</option>
          {['success', 'pending', 'failed', 'cancelled', 'created'].map(s => <option key={s} value={s}>{cap(s)}</option>)}
        </select>
        <label className="small muted" htmlFor="tFrom">From</label><input type="date" id="tFrom" value={f.from} onChange={e => change({ from: e.target.value })} />
        <label className="small muted" htmlFor="tTo">To</label><input type="date" id="tTo" value={f.to} onChange={e => change({ to: e.target.value })} />
        <label className="check" style={{ margin: 0 }}><input type="checkbox" id="tReview" checked={f.needsReview} onChange={e => change({ needsReview: e.target.checked })} /> Needs review only</label>
      </div>
      <DataTable empty="No transactions match." rows={rows} columns={[
        { label: 'Date', render: t => <span className="small">{formatDateTime(t.paidAt || t.createdAt)}</span> },
        { label: 'Roll No', render: t => <span className="roll">{t.rollNoSnapshot}</span> },
        { label: 'Student', render: t => <span className="cell-strong">{t.student?.user?.name}</span> },
        { label: 'Semester', render: t => `${t.academicSession?.name} · ${t.semesterNumber}` },
        { label: 'Amount', cls: 'right', render: t => formatMoney(t.amountPaise) },
        {
          label: 'Status',
          render: t => <><StatusBadge status={t.status} /> {t.simulated && <span className="badge badge-amber">TEST</span>} {t.needsReview && <span className="badge badge-red">Review</span>}</>
        },
        { label: 'Receipt', render: t => <span className="small">{t.receiptNo || '—'}</span> },
        {
          label: '', cls: 'right',
          render: t => (
            <>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => showDetails(t._id)}>Details</button>
              {canReconcile(t) && <> <button type="button" className="btn btn-ghost btn-sm" onClick={() => reconcile(t._id)}>Reconcile</button></>}
            </>
          )
        }
      ]} />
      <Pager meta={meta} onPage={number => change({ page: number })} />
    </>
  );
}

export default page(fetchTransactions, Transactions);
