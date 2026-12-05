import { useState } from 'react';
import { page } from '../lib/page.jsx';
import { feesApi } from '../../public/js/api/endpoints.js';
import { PageHeader, Stat, DataTable, StatusBadge, EmptyCard, Icon } from '../components/ui.jsx';
import { toast } from '../../public/js/components/toast.js';
import { formatMoney, formatDateTime } from '../../public/js/utils/format.js';

/** A button that is disabled while its action runs and shows a message if the action fails. */
function ActionButton({ className, run, children }) {
  const [busy, setBusy] = useState(false);
  async function click() {
    setBusy(true);
    try { await run(); } catch (err) { toast(err.message, 'error'); }
    setBusy(false);
  }
  return <button type="button" className={className} disabled={busy} onClick={click}>{children}</button>;
}

const semesterColumns = [
  { label: 'Academic year', render: f => f.academicSession?.name || '—' },
  { label: 'Semester', render: f => `Semester ${f.semesterNumber}` },
  { label: 'Semester fee', cls: 'right', render: f => formatMoney(f.totalPayablePaise) },
  { label: 'Amount paid', cls: 'right', render: f => formatMoney(f.paidPaise) },
  { label: 'Outstanding', cls: 'right', render: f => formatMoney(f.outstandingPaise) },
  { label: 'Status', render: f => <StatusBadge status={f.status} /> }
];

function Payments({ data, refresh }) {
  const { transactions, semesters, totals } = data;

  async function checkStatus(orderId) {
    const payment = await feesApi.sync(orderId);
    toast(payment.status === 'success' ? 'Payment confirmed.' : `Status: ${payment.status}.`, payment.status === 'success' ? 'success' : 'info');
    refresh();
  }

  const transactionColumns = [
    { label: 'Date', render: t => formatDateTime(t.paidAt || t.createdAt) },
    { label: 'Transaction ID', render: t => <span className="small" title={t.providerOrderId}>{t.transactionId.slice(-10).toUpperCase()}</span> },
    { label: 'Semester', render: t => `${t.academicSession} · Sem ${t.semesterNumber}` },
    { label: 'Amount', cls: 'right', render: t => formatMoney(t.amountPaise) },
    {
      label: 'Status',
      render: t => (
        <>
          <StatusBadge status={t.status} />{' '}
          {t.simulated && <span className="badge badge-amber" title="Simulated payment">TEST</span>}
          {t.needsReview && <span className="badge badge-amber" title="Verified, awaiting administrator reconciliation">Review</span>}
        </>
      )
    },
    { label: 'Receipt no.', render: t => t.receiptNo || '—' },
    {
      label: '', cls: 'right',
      render: t => (
        <>
          {t.receiptId && <ActionButton className="btn btn-outline btn-sm receipt-link" run={() => feesApi.receipt(t.receiptId)}><Icon name="download" /> Receipt</ActionButton>}
          {['created', 'pending'].includes(t.status) && <ActionButton className="btn btn-ghost btn-sm" run={() => checkStatus(t.providerOrderId)}>Check status</ActionButton>}
        </>
      )
    }
  ];

  return (
    <>
      <PageHeader title="Payment History & Receipts" subtitle="Every payment attempt recorded for your account, and receipts for verified payments." />
      <div className="stat-grid">
        <Stat label="Total payable" value={formatMoney(totals.payablePaise)} />
        <Stat label="Paid" value={formatMoney(totals.paidPaise)} tone="green" />
        <Stat label="Outstanding" value={formatMoney(totals.outstandingPaise)} tone={totals.outstandingPaise ? 'red' : ''} />
      </div>
      <h3 className="card-section-label">By semester</h3>
      {semesters.length ? <DataTable columns={semesterColumns} rows={semesters} /> : <EmptyCard>No fee records yet.</EmptyCard>}
      <h3 className="card-section-label mt-24">Transactions</h3>
      {transactions.length ? <DataTable columns={transactionColumns} rows={transactions} /> : <EmptyCard>You haven't made any payments yet.</EmptyCard>}
      <p className="small muted mt-16">Receipts are issued only after a payment has been verified with the payment gateway. Pending or failed payments do not change your balance.</p>
    </>
  );
}

export default page(() => feesApi.history(), Payments);
