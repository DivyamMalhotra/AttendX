import { page } from '../lib/page.jsx';
import { feesApi } from '../../public/js/api/endpoints.js';
import { financeApi } from '../../public/js/api/phase2.js';
import { startPayment } from '../../public/js/services/paymentFlow.js';
import { PageHeader, Notice, DataTable, StatusBadge, EmptyCard } from '../components/ui.jsx';
import { act } from '../../public/js/components/kit.js';
import { formatMoney, formatDate, formatDateTime } from '../../public/js/utils/format.js';

const CATEGORY = { library_fine: 'Library fine', hostel: 'Hostel (past charge)', other: 'Other charge' };

/** The current semester: the balance and what to do about it, then the line-by-line statement. */
function Statement({ fee, canPay, onPay }) {
  const owed = fee.outstandingPaise > 0;
  return (
    <section className="stmt" aria-label={`Semester ${fee.semesterNumber} statement`}>
      <div className="stmt-balance">
        <div className="flex-between"><span className="lbl">Semester {fee.semesterNumber} · {fee.academicSession?.name || ''}</span><StatusBadge status={fee.status} /></div>
        <div className={`amt ${owed ? (fee.overdue ? 'due' : '') : 'clear'}`}>{formatMoney(fee.outstandingPaise)}</div>
        <div className="muted small">
          {owed ? 'Outstanding balance' : 'Paid in full. Thank you.'}
          {fee.dueDate && <> · <span className={fee.overdue ? 'text-red strong' : ''}>{fee.overdue ? 'overdue since' : 'due'} {formatDate(fee.dueDate)}</span></>}
        </div>
        <div className="flex gap-8 wrap mt-16">
          {owed && canPay && <button type="button" className="btn btn-primary btn-lg" onClick={() => onPay(fee)}>Pay {formatMoney(fee.outstandingPaise)}</button>}
          <a className="btn btn-outline btn-lg" href="#payments">All payments &amp; receipts</a>
        </div>
      </div>
      <div>
        <div className="sec-head"><h2>Fee statement</h2><span className="muted small">{[fee.course, fee.specialization].filter(Boolean).join(' · ')}</span></div>
        <table className="ledger">
          <caption className="sr-only">Fee breakdown</caption>
          <tbody>
            {fee.components.map((c, i) => <tr key={i}><td>{c.name}</td><td>{formatMoney(c.amountPaise)}</td></tr>)}
            {fee.adjustments.map((a, i) => (
              <tr key={`a${i}`}>
                <td>{a.kind === 'concession' ? 'Less' : 'Add'}: {a.label}</td>
                <td className={a.kind === 'concession' ? 'text-green' : ''}>{a.kind === 'concession' ? '−' : '+'}{formatMoney(a.amountPaise)}</td>
              </tr>
            ))}
            <tr className="total"><td>Total payable</td><td>{formatMoney(fee.totalPayablePaise)}</td></tr>
            <tr><td className="muted">Paid so far</td><td className="text-green">{formatMoney(fee.paidPaise)}</td></tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Columns shared by the "other semesters" and "other charges" tables. */
const amountColumns = (totalLabel, canPay, onPay) => [
  { label: totalLabel, cls: 'right', render: f => formatMoney(f.totalPayablePaise) },
  { label: 'Paid', cls: 'right', render: f => formatMoney(f.paidPaise) },
  { label: 'Outstanding', cls: 'right', render: f => formatMoney(f.outstandingPaise) },
  { label: 'Status', render: f => <StatusBadge status={f.status} /> },
  { label: '', cls: 'right', render: f => (f.outstandingPaise > 0 && canPay ? <button type="button" className="btn btn-outline btn-sm" onClick={() => onPay(f)}>Pay</button> : '') }
];

function RecentPayments({ list }) {
  return (
    <section>
      <div className="sec-head"><h2>Recent payments</h2><a className="btn-link" href="#payments">View all</a></div>
      <div className="rows">
        {list.map((p, i) => (
          <div className="row-item" key={i}>
            <div>
              <div className="title">{formatMoney(p.amountPaise)} <span className="meta">· {p.label}</span></div>
              <div className="meta">{formatDateTime(p.paidAt || p.createdAt)}{p.simulated ? ' · test payment' : ''}{p.receiptNo ? ` · ${p.receiptNo}` : ''}</div>
            </div>
            <div className="flex gap-8">
              <StatusBadge status={p.status} />
              {p.receiptId && <button type="button" className="btn btn-outline btn-sm" onClick={() => act(() => feesApi.receipt(p.receiptId))}>Receipt</button>}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Fees({ data, ctx, refresh }) {
  const { summary, history, refunds } = data;
  const canPay = summary.payments.configured;
  const others = summary.semesters.filter(f => !summary.current || f.id !== summary.current.id);
  const recent = history ? history.transactions.slice(0, 5) : [];
  const course = summary.section ? ` · ${[summary.section.course, summary.section.specialization].filter(Boolean).join(' ')}` : '';

  function pay(fee) {
    if (canPay) startPayment({ fee, partialAllowed: summary.partialPaymentsAllowed, collegeName: ctx.user.collegeName, onDone: refresh });
  }

  return (
    <>
      <PageHeader title="Fees & payments"
        subtitle={`${summary.student.rollNo}${course} · all fees ${formatMoney(summary.totals.outstandingPaise)} outstanding of ${formatMoney(summary.totals.payablePaise)}`} />
      {summary.payments.simulated && <Notice tone="simulated" title="Payment simulator active">This server is in development mode: payments here are SIMULATED and no real money moves. Receipts are marked as test payments.</Notice>}
      {!canPay && <Notice tone="warning" title="Online payments are unavailable">The college has not enabled online payments yet. Please pay at the college office.</Notice>}
      {summary.current
        ? <Statement fee={summary.current} canPay={canPay} onPay={pay} />
        : <EmptyCard>No semester fee has been assigned to you yet. Please contact the college office.</EmptyCard>}

      {recent.length > 0 && <RecentPayments list={recent} />}

      {others.length > 0 && (
        <section className="mt-24">
          <div className="sec-head"><h2>Other semesters</h2></div>
          <DataTable rows={others} columns={[
            { label: 'Session', render: f => f.academicSession?.name || '—' },
            { label: 'Semester', render: f => `Semester ${f.semesterNumber}` },
            ...amountColumns('Fee', canPay, pay)
          ]} />
        </section>
      )}

      {summary.charges.length > 0 && (
        <section className="mt-24">
          <div className="sec-head"><h2>Other charges</h2></div>
          <DataTable rows={summary.charges} columns={[
            { label: 'Charge', render: f => <>{f.description || '—'}{f.dueDate && <div className={`small ${f.overdue ? 'text-red' : 'faint'}`}>Due {formatDate(f.dueDate)}</div>}</> },
            { label: 'Type', render: f => CATEGORY[f.category] || f.category },
            ...amountColumns('Amount', canPay, pay)
          ]} />
        </section>
      )}

      {refunds.length > 0 && (
        <section className="mt-24">
          <div className="sec-head"><h2>Refunds</h2></div>
          <div className="rows">
            {refunds.map((r, i) => (
              <div className="row-item" key={i}>
                <div><div className="title">{formatMoney(r.amountPaise)}</div><div className="meta">{formatDate(r.requestedAt)} · {r.reason}</div></div>
                <StatusBadge status={r.status} />
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

async function load({ ctx, refresh }) {
  const [summary, history, refunds] = await Promise.all([feesApi.summary(), feesApi.history().catch(() => null), financeApi.myRefunds().catch(() => [])]);
  ctx.live.on('payment.updated', refresh);
  ctx.live.on('refund.updated', refresh);
  return { summary, history, refunds };
}

export default page(load, Fees);
