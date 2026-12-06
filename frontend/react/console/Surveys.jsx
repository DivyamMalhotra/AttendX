import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { surveyApi } from '../../public/js/api/phase2.js';
import { PageHeader, DataTable, Badge, Card, StatCards, Notice, Empty } from '../components/ui.jsx';
import { Chart, PERCENT, useChartLibrary } from '../components/Chart.jsx';
import { confirmThen } from '../../public/js/components/kit.js';
import { toast } from '../../public/js/components/toast.js';
import { formatDate, formatPct, todayISO } from '../../public/js/utils/format.js';

async function create(refresh) {
  const sections = await surveyApi.sections();
  if (!sections.length) { toast('There is no section you can run a survey for.', 'error'); return; }
  const inAWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  openForm({
    title: 'New feedback survey', submit: 'Open survey',
    intro: 'Every student of the section rates each of its subjects on four fixed questions. Answers are anonymous.',
    fields: [
      { name: 'title', label: 'Title', required: true, value: 'Mid-semester feedback', maxlength: 120 },
      { name: 'sectionId', type: 'select', label: 'Section', required: true, options: sections.map(s => ({ value: s.id, label: s.name })) },
      { name: 'closesOn', type: 'date', label: 'Last date to answer', required: true, value: inAWeek, min: todayISO() }
    ],
    async onSubmit(v) { await surveyApi.create(v); toast('Survey opened.', 'success'); refresh(); }
  });
}

function Surveys({ data, refresh }) {
  return (
    <>
      <PageHeader title="Feedback surveys" subtitle="Anonymous student feedback on teachers and courses."
        actions={<button type="button" className="btn btn-primary" id="newSurvey" onClick={() => create(refresh)}>New survey</button>} />
      <DataTable empty="No surveys yet. Open one for a section to start collecting feedback." rows={data} columns={[
        { label: 'Survey', render: s => <a href={`#surveys/${s.id}`} className="cell-strong">{s.title}</a> },
        { label: 'Section', render: s => s.section },
        { label: 'Closes', render: s => formatDate(s.closesOn) },
        { label: 'Answers', cls: 'right', render: s => s.answers },
        { label: 'Response rate', cls: 'right', render: s => formatPct(s.responseRate) },
        { label: 'Status', render: s => <Badge tone={s.closed ? 'gray' : 'green'}>{s.closed ? 'Closed' : 'Open'}</Badge> },
        {
          label: '', cls: 'right',
          render: s => (
            <span className="flex gap-8">
              <a className="btn btn-outline btn-sm" href={`#surveys/${s.id}`}>Results</a>
              {!s.closed && <button type="button" className="btn btn-outline btn-sm" onClick={() => confirmThen({
                title: 'Close survey', message: 'Students will no longer be able to answer.', confirmText: 'Close', run: () => surveyApi.close(s.id), after: refresh
              })}>Close</button>}
            </span>
          )
        }
      ]} />
    </>
  );
}

export default page(() => surveyApi.list(), Surveys);

/* ------------------------------------------------------------------ results of one survey */

function Results({ data }) {
  const library = useChartLibrary();
  const { round, subjects, students, questions, minResponses } = data;
  const answered = subjects.filter(s => s.responses > 0);
  const best = answered.length ? [...answered].sort((a, b) => b.overall - a.overall)[0] : null;
  return (
    <>
      <PageHeader title={round.title} subtitle={`${round.section} · ${students} students · closes ${formatDate(round.closesOn)}${round.closed ? ' (closed)' : ''}`}
        actions={<a className="btn btn-outline" href="#surveys">Back</a>} />
      <StatCards items={[
        { label: 'Subjects rated', value: `${answered.length} of ${subjects.length}` },
        { label: 'Total answers', value: subjects.reduce((t, s) => t + s.responses, 0) },
        { label: 'Highest rated', value: best ? `${best.overall} / 5` : '—', hint: best ? `${best.subject} · ${best.teacher}` : 'No answers yet' }
      ]} />
      {answered.length > 0 && (
        <div className="grid-2">
          <Card title="Average rating by subject (out of 5)">
            <Chart library={library} type="bar" title="Average rating by subject" label="Rating" color="#315B46"
              options={{ plugins: { legend: { display: false } }, scales: { y: { min: 0, max: 5 } } }}
              labels={subjects.map(s => s.subject)} values={subjects.map(s => s.overall)} />
          </Card>
          <Card title="How the ratings were spread">
            <Chart library={library} type="bar" title="Number of ratings from 1 to 5" options={{ scales: { y: { beginAtZero: true } }, plugins: { legend: { display: true } } }}
              labels={['1', '2', '3', '4', '5']}
              datasets={subjects.map((s, i) => ({ label: s.subject, values: s.distribution, color: ['#315B46', '#B98A2E', '#7A9A85', '#C26B5A'][i % 4] }))} />
          </Card>
        </div>
      )}
      {subjects.map(s => (
        <Card key={s.subjectId} title={`${s.subject} · ${s.teacher}`} actions={<span className="small muted">{s.responses} answers ({formatPct(s.responseRate)} of students)</span>}>
          {!s.responses ? <Empty>No answers yet.</Empty> : (
            <>
              <DataTable rows={s.perQuestion} columns={[
                { label: 'Question', render: q => q.question },
                { label: 'Average (of 5)', cls: 'right', render: q => q.average }
              ]} />
              <p className="strong mt-12">Overall {s.overall} / 5</p>
              {s.commentsHidden
                ? <Notice tone="info">Comments stay hidden until {minResponses} students have answered, so nobody can be identified.</Notice>
                : s.comments.length > 0 && <><div className="strong">Comments</div><ul>{s.comments.map((c, i) => <li key={i}>{c}</li>)}</ul></>}
            </>
          )}
        </Card>
      ))}
    </>
  );
}

export const SurveyResults = page(({ params }) => surveyApi.summary(params.id), Results);
