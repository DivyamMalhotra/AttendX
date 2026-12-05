import { page } from '../lib/page.jsx';
import { can } from '../lib/hooks.js';
import { feeAdminApi } from '../../public/js/api/endpoints.js';
import { financeApi } from '../../public/js/api/phase2.js';
import { PageHeader, StatCards } from '../components/ui.jsx';
import { formatMoney } from '../../public/js/utils/format.js';

const LINKS = [
  ['#fees/structures', 'Structures', 'Define what each course and semester costs.', ['fees.configure', 'fees.view']],
  ['#fees/assign', 'Assign', 'Give a fee structure to a section or to students, and apply concessions.', ['fees.assign', 'fees.view']],
  ['#fees/transactions', 'Transactions', 'Every payment attempt, with receipts and reconciliation.', ['payments.view']],
  ['#fees/reports', 'Reports', 'Outstanding fees by session, section and semester, with CSV export.', ['fees.view']],
  ['#fees/refunds', 'Refunds & late fees', 'Refund approvals, the late-fee policy and waivers.', ['refunds.request', 'refunds.approve', 'latefees.waive', 'fees.configure']]
];

const Row = ({ title, value, tone }) => <div className="row-item"><div className="title">{title}</div><b className={`num ${tone || ''}`}>{value}</b></div>;

async function load({ ctx }) {
  const [summary, pending] = await Promise.all([
    feeAdminApi.summary(),
    can(ctx, 'refunds.approve') ? financeApi.refunds({ status: 'requested', limit: 1 }).catch(() => null) : null
  ]);
  return { summary, waiting: pending ? (pending.meta.total ?? pending.rows.length) : null };
}

/** Where the college's fees stand, and the doors to the other fee pages. */
function FeeOverview({ data, ctx }) {
  const { summary: s, waiting } = data;
  const count = status => s.byStatus[status]?.count || 0;
  return (
    <>
      <PageHeader title="Fees overview" subtitle="Verified payments against what has been assigned to students." />
      <StatCards items={[
        { label: 'Assigned', value: formatMoney(s.payablePaise), hint: 'Total payable across all fees' },
        { label: 'Collected', value: formatMoney(s.collectedPaise), hint: 'Verified payments' },
        { label: 'Outstanding', value: formatMoney(s.outstandingPaise), tone: s.outstandingPaise ? 'red' : '', hint: 'Still to be paid' },
        { label: 'Needs reconciliation', value: s.needsReview, tone: s.needsReview ? 'red' : '', hint: 'Verified but not applied' }
      ]} />
      <section>
        <div className="sec-head"><h2>Payments by status</h2></div>
        <div className="rows">
          <Row title="Successful" value={count('success')} />
          <Row title="Pending" value={count('pending')} />
          <Row title="Failed" value={count('failed')} />
          {waiting !== null && <Row title="Refunds waiting for approval" value={waiting} tone={waiting ? 'text-red' : ''} />}
        </div>
      </section>
      <section className="mt-24">
        <div className="sec-head"><h2>Go to</h2></div>
        <div className="rows">
          {LINKS.filter(link => can(ctx, ...link[3])).map(([href, title, text]) => (
            <div className="row-item" key={href}>
              <div><div className="title">{title}</div><div className="meta">{text}</div></div>
              <a className="btn btn-outline btn-sm" href={href}>Open</a>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

export default page(load, FeeOverview);
