import { page } from '../lib/page.jsx';
import { forecastApi } from '../../public/js/api/phase2.js';
import { PageHeader, StatCards, Card, DataTable } from '../components/ui.jsx';
import { Chart, PERCENT, useChartLibrary } from '../components/Chart.jsx';
import { formatPct } from '../../public/js/utils/format.js';

function Insights({ data }) {
  const library = useChartLibrary();
  const { subjects, trend, threshold } = data;
  const students = subjects.reduce((t, s) => t + s.students, 0);
  const short = subjects.reduce((t, s) => t + s.shortage, 0);
  const close = subjects.reduce((t, s) => t + s.borderline, 0);
  return (
    <>
      <PageHeader title="Class insights" subtitle={`How attendance stands in the subjects you teach (required ${threshold}%)`} />
      <StatCards items={[
        { label: 'Subjects', value: subjects.length }, { label: 'Students', value: students },
        { label: 'Below the limit', value: short, tone: short ? 'red' : undefined, hint: `Under ${threshold}%` },
        { label: 'Close to the limit', value: close, hint: `Within 5 points of ${threshold}%` }
      ]} />
      {subjects.length > 0 && (
        <div className="grid-2">
          <Card title="Students by standing">
            <Chart library={library} type="bar" title="Students by attendance standing" labels={subjects.map(s => s.subject)}
              options={{ scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } }, plugins: { legend: { display: true } } }}
              datasets={[
                { label: 'Good', values: subjects.map(s => s.good), color: '#7A9A85' },
                { label: 'Close', values: subjects.map(s => s.borderline), color: '#B98A2E' },
                { label: 'Below limit', values: subjects.map(s => s.shortage), color: '#C26B5A' }
              ]} />
          </Card>
          <Card title="Present rate by week">
            <Chart library={library} type="line" title="Weekly attendance of your classes" label="Present %" color="#315B46" options={PERCENT}
              labels={trend.map(w => w.weekStart.slice(5))} values={trend.map(w => w.presentRate)} />
          </Card>
        </div>
      )}
      <Card title="Your subjects">
        <DataTable empty="No subject is assigned to you yet." rows={subjects} columns={[
          { label: 'Subject', render: s => <a href={`#summary/${s.subjectId}`} className="cell-strong">{s.subject}</a> },
          { label: 'Section', render: s => s.section },
          { label: 'Students', cls: 'right', render: s => s.students },
          { label: 'Average attendance', cls: 'right', render: s => formatPct(s.average) },
          { label: 'Below limit', cls: 'right', render: s => s.shortage },
          { label: 'Close', cls: 'right', render: s => s.borderline }
        ]} />
      </Card>
    </>
  );
}

export default page(() => forecastApi.teacher(), Insights);
