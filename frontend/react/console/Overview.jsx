import { page } from '../lib/page.jsx';
import { can } from '../lib/hooks.js';
import { adminApi, feeAdminApi, dutyLeaveApi } from '../../public/js/api/endpoints.js';
import { financeApi, timetableApi } from '../../public/js/api/phase2.js';
import { StatCards, Empty } from '../components/ui.jsx';
import { formatDate, formatDateLong, formatMoney } from '../../public/js/utils/format.js';

/** Each number is only asked for when the person may see it. A failed one is simply left out. */
async function load({ ctx }) {
  const showFees = ctx.user.role !== 'admin';   // fee information belongs to the staff console
  const when = (allowed, request) => (allowed ? request().catch(() => null) : null);
  const [overview, fees, leave, refunds, unmarked] = await Promise.all([
    adminApi.overview(),
    when(showFees && can(ctx, 'fees.view', 'payments.view'), () => feeAdminApi.summary()),
    when(can(ctx, 'leave.review'), () => dutyLeaveApi.unassigned({ limit: 1 })),
    when(showFees && can(ctx, 'refunds.approve'), () => financeApi.refunds({ status: 'requested', limit: 1 })),
    when(can(ctx, 'attendance.view'), () => timetableApi.unmarked())
  ]);
  return { overview, fees, leave, refunds, unmarked };
}

const count = list => list && (list.meta.total ?? list.rows.length);

const MoneyLine = ({ label, value, tone }) => <div className="money-line"><span className="muted">{label}</span><b className={tone}>{value}</b></div>;

function Overview({ data, ctx }) {
  const { overview: o, fees, leave, refunds, unmarked } = data;
  const waiting = [
    { label: 'Leave requests with no mentor to decide them', n: count(leave), href: '#duty-leave' },
    { label: 'Refunds waiting for approval', n: count(refunds), href: '#fees/refunds' },
    { label: 'Classes held without attendance', n: unmarked?.length, href: '#attendance' },
    { label: 'Payments verified but not applied', n: fees?.needsReview, href: '#fees/transactions' }
  ].filter(item => item.n > 0);

  const stats = [
    { label: 'Students enrolled', value: o.students, hint: `${o.sections} sections` },
    { label: 'Classes this month', value: o.sessionsThisMonth, hint: 'Attendance sessions recorded' },
    ...(fees ? [
      { label: 'Fees collected', value: formatMoney(fees.collectedPaise), hint: 'Verified payments' },
      { label: 'Fees outstanding', value: formatMoney(fees.outstandingPaise), tone: fees.outstandingPaise ? 'red' : '', hint: 'Across assigned fees' }
    ] : [])
  ];

  return (
    <>
      <div className="dash-head"><div><h1>Overview</h1><div className="sub">{ctx.user.collegeName} · {formatDateLong()}</div></div></div>
      <StatCards items={stats} />
      <div className="dash-layout">
        <div className="dash-main">
          <section>
            <div className="sec-head"><h2>Needs your attention</h2></div>
            {waiting.length ? (
              <div className="rows">
                {waiting.map(item => (
                  <div className="row-item alert" key={item.label}>
                    <div className="title">{item.label}</div>
                    <div className="flex gap-12"><b className="num">{item.n}</b><a className="btn btn-outline btn-sm" href={item.href}>Open</a></div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="attention ok"><div className="title">Nothing is waiting</div><div className="muted small">No pending approvals, shortages or unreconciled payments.</div></div>
            )}
          </section>
          <section>
            <div className="sec-head"><h2>Recent attendance sessions</h2><a className="btn-link" href="#attendance">Reports</a></div>
            <div className="rows">
              {o.recent.length ? o.recent.map((s, i) => (
                <div className="row-item" key={i}>
                  <div>
                    <div className="title">{s.subject?.name || 'Subject'}</div>
                    <div className="meta">{s.section ? `${s.section.name} · ${s.section.sem}` : ''} · {s.teacher?.name || 'Unassigned'} · {formatDate(s.date)}, {s.slot}</div>
                  </div>
                  <span className={`badge ${s.counts.absent ? 'badge-amber' : 'badge-green'}`}>{s.counts.present}/{s.counts.present + s.counts.absent} present</span>
                </div>
              )) : <Empty>No sessions recorded yet.</Empty>}
            </div>
          </section>
        </div>
        <aside className="dash-rail">
          {fees && (
            <section>
              <div className="sec-head"><h2>Payments</h2><a className="btn-link" href="#fees/transactions">All</a></div>
              <div className="card card-pad">
                <MoneyLine label="Successful" value={fees.byStatus.success?.count || 0} />
                <MoneyLine label="Failed" value={fees.byStatus.failed?.count || 0} />
                <MoneyLine label="Pending" value={fees.byStatus.pending?.count || 0} />
                <MoneyLine label="Needs reconciliation" value={fees.needsReview} tone={fees.needsReview ? 'text-red' : ''} />
              </div>
            </section>
          )}
          {can(ctx, 'analytics.view') && (
            <section>
              <div className="sec-head"><h2>Insight</h2></div>
              <p className="muted small" style={{ margin: 0 }}>Attendance trends, fee collection and results are on the <a className="btn-link" href="#analytics">Analytics</a> page.</p>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}

export default page(load, Overview);
