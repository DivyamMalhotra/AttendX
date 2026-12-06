import { page } from '../lib/page.jsx';
import { forecastApi } from '../../public/js/api/phase2.js';
import { PageHeader, StatCards, Card, DataTable, Badge, Notice, Empty } from '../components/ui.jsx';
import { Chart, BAR, PERCENT, useChartLibrary } from '../components/Chart.jsx';
import { formatDate, formatPct, plural } from '../../public/js/utils/format.js';

/** How each verdict is shown: a colour and a short label. */
const VERDICT = {
  recover: ['red', 'Recover'], must_attend: ['red', 'Must attend'], careful: ['amber', 'Be careful'], safe: ['green', 'Safe to miss'], no_data: ['gray', 'No classes yet']
};

function advice(s, threshold) {
  if (s.verdict === 'no_data') return 'No classes have been held yet.';
  if (s.verdict === 'recover') {
    if (s.classesNeeded === null) return `The required ${threshold}% can no longer be reached. Please speak to your mentor.`;
    return s.recoverable
      ? `Attend the next ${plural(s.classesNeeded, 'class', 'classes')} in a row to get back to ${threshold}%.`
      : `You need ${plural(s.classesNeeded, 'class', 'classes')} in a row, but only ${s.coming} are planned in the next 14 days. Please speak to your mentor.`;
  }
  if (s.verdict === 'must_attend') return 'You are exactly at the limit. Missing one more class puts you below the required percentage.';
  return `You can miss at most ${plural(s.maxMisses, 'of the next ' + s.coming + ' classes', 'of the next ' + s.coming + ' classes')} and stay at ${threshold}% or above.`;
}

function Insights({ data }) {
  const library = useChartLibrary();
  const { subjects, days, trend, threshold, summary } = data;
  const stats = [
    { label: 'Must attend', value: summary.recover + summary.mustAttend, tone: summary.recover + summary.mustAttend ? 'red' : undefined, hint: 'Subjects with no room to miss a class' },
    { label: 'Be careful', value: summary.careful, hint: 'One or two classes can be missed' },
    { label: 'Safe to miss', value: summary.safe, hint: 'Three or more classes of room' },
    { label: 'Overall attendance', value: formatPct(data.overall.percentage), hint: `Required ${threshold}%` }
  ];
  return (
    <>
      <PageHeader title="Attendance forecast" subtitle={`Which of your next ${data.horizonDays} days of classes you can miss, and which you must attend`} />
      <StatCards items={stats} />
      {subjects.some(s => s.verdict === 'recover') && (
        <Notice tone="danger" title="You are below the required attendance in some subjects">
          Attend every class in the subjects marked "Recover" below.
        </Notice>
      )}
      <Card title="By subject">
        <DataTable empty="No subjects have been set up for your section yet." rows={subjects} columns={[
          { label: 'Subject', render: s => <><span className="cell-strong">{s.subject}</span>{s.code && <div className="small muted">{s.code}</div>}</> },
          { label: 'Now', cls: 'right', render: s => formatPct(s.percentage) },
          { label: 'Next classes', cls: 'right', render: s => s.coming },
          { label: 'If you miss them all', cls: 'right', render: s => (s.verdict === 'no_data' ? '—' : formatPct(s.ifAllMissed)) },
          { label: 'If you attend them all', cls: 'right', render: s => (s.verdict === 'no_data' ? '—' : formatPct(s.ifAllAttended)) },
          { label: 'Verdict', render: s => <Badge tone={VERDICT[s.verdict][0]}>{VERDICT[s.verdict][1]}</Badge> },
          { label: 'What to do', render: s => <span className="small">{advice(s, threshold)}</span> }
        ]} />
      </Card>
      <div className="grid-2">
        <Card title="Attendance now, and where it could go">
          <Chart library={library} type="bar" title="Attendance by subject chart" options={{ ...PERCENT, plugins: { legend: { display: true } } }}
            labels={subjects.map(s => s.subject)}
            datasets={[
              { label: 'Now', values: subjects.map(s => s.percentage), color: '#315B46' },
              { label: 'If you miss every class', values: subjects.map(s => s.ifAllMissed), color: '#C26B5A' },
              { label: 'If you attend every class', values: subjects.map(s => s.ifAllAttended), color: '#7A9A85' }
            ]} />
        </Card>
        <Card title="Your weekly attendance">
          <Chart library={library} type="line" title="Weekly attendance chart" label="Present %" color="#315B46" options={PERCENT}
            labels={trend.map(w => w.weekStart.slice(5))} values={trend.map(w => w.presentRate)} />
        </Card>
      </div>
      <Card title="Day by day">
        {!days.length && <Empty>No classes are planned in the next {data.horizonDays} days.</Empty>}
        {days.map(d => (
          <div className="list-row" key={d.date}>
            <div style={{ minWidth: 110 }}>
              <div className="strong">{formatDate(d.date)}</div>
              {d.canMissDay && <span className="badge badge-green">Day can be missed</span>}
            </div>
            <div className="flex gap-8 wrap" style={{ flex: 1 }}>
              {d.classes.map((c, i) => (
                <span key={i} className={`badge badge-${c.advice === 'must' ? 'red' : 'green'}`} title={c.advice === 'must' ? 'Do not miss this class' : 'You can afford to miss this class'}>
                  {c.startTime} {c.subject}: {c.advice === 'must' ? 'attend' : 'optional'}
                </span>
              ))}
            </div>
          </div>
        ))}
      </Card>
      <p className="small muted">
        This is a guide, not a promise. It uses your approved timetable, the classes already marked, and the college's {threshold}% rule.
        Each class is counted on its own: if you plan to miss several optional classes of one subject, check the "can miss at most" figure first.
      </p>
    </>
  );
}

export default page(() => forecastApi.student(), Insights);
