import { useEffect, useRef } from 'react';
import { page } from '../lib/page.jsx';
import { analyticsApi } from '../../public/js/api/phase2.js';
import { PageHeader, StatCards, DataTable, Card } from '../components/ui.jsx';
import { formatMoney } from '../../public/js/utils/format.js';

/** Chart.js is served by this server (/vendor/chart.umd.js), loaded only when this page opens. */
function loadChartLibrary() {
  if (window.Chart) return Promise.resolve(window.Chart);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/vendor/chart.umd.js';
    script.onload = () => resolve(window.Chart);
    script.onerror = () => reject(new Error('Charts could not be loaded.'));
    document.head.appendChild(script);
  });
}

/** One chart. React owns the canvas; Chart.js draws on it and is cleaned up when it leaves. */
function Chart({ library, type, labels, values, label, color, options, height = 200, title }) {
  const canvas = useRef(null);
  useEffect(() => {
    if (!library) return undefined;
    const dataset = type === 'line' ? { label, data: values, borderColor: color, spanGaps: true } : { label, data: values, backgroundColor: color };
    const chart = new library(canvas.current, { type, data: { labels, datasets: [dataset] }, options });
    return () => chart.destroy();
  }, []);
  return <canvas ref={canvas} height={height} aria-label={title} role="img" />;
}

const BAR = { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } };
const percent = value => (value === null || value === undefined ? '—' : `${value}%`);

function Analytics({ data, ctx }) {
  const { overview: o, library } = data;
  const a = o.attendance;
  const fees = ctx.user.role === 'admin' ? null : o.fees;   // fee figures belong to the staff console

  const stats = [
    { label: 'Students', value: o.totals.students, hint: `${o.totals.sections} sections` },
    { label: 'Average attendance', value: percent(a?.average), hint: a ? `${a.belowThreshold} below ${a.threshold}%` : '' },
    ...(fees ? [{ label: 'Fee collection', value: percent(fees.collectionRate), hint: `${formatMoney(fees.outstandingPaise)} outstanding` }] : []),
    { label: 'Result pass rate', value: percent(o.results?.passRate), hint: o.results ? `${o.results.exams} published exams` : '' }
  ];

  return (
    <>
      <PageHeader title="Analytics" subtitle={o.scope === 'department' ? 'Your departments only' : 'Whole college'} />
      <StatCards items={stats} />
      {a && (
        <>
          <div className="grid-2" style={{ marginBottom: 16 }}>
            <Card title="Attendance distribution">
              <Chart library={library} type="bar" title="Attendance distribution chart" label="Students" color="#315B46" options={BAR}
                labels={a.distribution.map(d => d.label)} values={a.distribution.map(d => d.students)} />
            </Card>
            <Card title="Present rate by week">
              <Chart library={library} type="line" title="Weekly attendance trend" label="Present %" color="#7A9A85" options={{ scales: { y: { min: 0, max: 100 } } }}
                labels={o.attendanceTrend.map(w => w.weekStart.slice(5))} values={o.attendanceTrend.map(w => w.presentRate)} />
            </Card>
          </div>
          <Card title="Sections">
            <DataTable rows={a.bySection} columns={[
              { label: 'Section', render: s => s.section },
              { label: 'Department', render: s => s.department || '—' },
              { label: 'Students', cls: 'right', render: s => s.students },
              { label: 'Average', cls: 'right', render: s => percent(s.average) },
              { label: 'Below threshold', cls: 'right', render: s => s.belowThreshold }
            ]} />
          </Card>
        </>
      )}
      {fees && (
        <div className="grid-2" style={{ marginBottom: 16 }}>
          <Card title="Fees">
            <dl className="kv">
              <dt>Payable</dt><dd>{formatMoney(fees.totalPayablePaise)}</dd>
              <dt>Collected</dt><dd>{formatMoney(fees.collectedPaise)}</dd>
              <dt>Outstanding</dt><dd>{formatMoney(fees.outstandingPaise)}</dd>
              <dt>Paid / partial / unpaid</dt><dd>{fees.counts.paid} / {fees.counts.partial} / {fees.counts.unpaid}</dd>
              <dt>Overdue</dt><dd>{fees.counts.overdue} ({formatMoney(fees.overduePaise)})</dd>
            </dl>
          </Card>
          <Card title="Collections, last 30 days">
            <Chart library={library} type="bar" title="Daily collections chart" label="INR" color="#7A9A85" options={BAR}
              labels={fees.last30Days.map(d => d.date.slice(5))} values={fees.last30Days.map(d => d.amountPaise / 100)} />
          </Card>
        </div>
      )}
      {o.departments.length > 1 && (
        <Card title="Departments">
          <DataTable rows={o.departments} columns={[
            { label: 'Department', render: d => d.department },
            { label: 'Students', cls: 'right', render: d => d.students },
            { label: 'Average attendance', cls: 'right', render: d => percent(d.averageAttendance) },
            { label: 'Below threshold', cls: 'right', render: d => d.belowThreshold }
          ]} />
        </Card>
      )}
      {o.facilities && (
        <Card title="Library"><dl className="kv"><dt>Books on loan</dt><dd>{o.facilities.library.onLoan} ({o.facilities.library.overdue} overdue)</dd></dl></Card>
      )}
      {o.results?.grades.length > 0 && (
        <Card title="Grade distribution">
          <Chart library={library} type="bar" height={160} title="Grade distribution chart" label="Students" color="#B98A2E" options={BAR}
            labels={o.results.grades.map(g => g.grade)} values={o.results.grades.map(g => g.students)} />
        </Card>
      )}
    </>
  );
}

async function load() {
  const [overview, library] = await Promise.all([analyticsApi.overview(), loadChartLibrary().catch(() => null)]);
  return { overview, library };
}

export default page(load, Analytics);
