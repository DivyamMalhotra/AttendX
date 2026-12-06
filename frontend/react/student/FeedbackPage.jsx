import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { surveyApi } from '../../public/js/api/phase2.js';
import { PageHeader, Card, Notice, Empty, Badge } from '../components/ui.jsx';
import { toast } from '../../public/js/components/toast.js';
import { formatDate } from '../../public/js/utils/format.js';

const SCALE = [
  { value: '5', label: '5 · Excellent' }, { value: '4', label: '4 · Good' }, { value: '3', label: '3 · Average' },
  { value: '2', label: '2 · Poor' }, { value: '1', label: '1 · Very poor' }
];

function answer(round, subject, questions, refresh) {
  openForm({
    title: `${subject.name} · ${subject.teacher}`, submit: 'Send feedback',
    intro: 'Your name is never stored with your answers. The college only sees combined results.',
    fields: [
      ...questions.map((q, i) => ({ name: `q${i}`, type: 'select', label: q, value: '4', options: SCALE })),
      { name: 'comment', type: 'textarea', label: 'Anything to add?', rows: 3, max: 500 }
    ],
    async onSubmit(v) {
      await surveyApi.answer(round.id, subject.id, { ratings: questions.map((q, i) => Number(v[`q${i}`])), comment: v.comment || undefined });
      toast('Thank you for your feedback.', 'success');
      refresh();
    }
  });
}

function Feedback({ data, refresh }) {
  const { rounds, questions } = data;
  return (
    <>
      <PageHeader title="Feedback" subtitle="Rate your courses and teachers. It takes a minute and it is anonymous." />
      {!rounds.length && <Card title="Surveys"><Empty>No feedback survey is open for your section right now.</Empty></Card>}
      {rounds.map(r => {
        const left = r.subjects.filter(s => !s.answered).length;
        return (
          <Card key={r.id} title={r.title} actions={<span className="small muted">Open until {formatDate(r.closesOn)}</span>}>
            {left === 0 && <Notice tone="success">You have rated every subject. Thank you!</Notice>}
            {r.subjects.map(s => (
              <div className="list-row" key={s.id}>
                <div><div className="strong">{s.name}</div><div className="small muted">{s.teacher}</div></div>
                {s.answered ? <Badge tone="green">Done</Badge>
                  : <button type="button" className="btn btn-primary btn-sm" onClick={() => answer(r, s, questions, refresh)}>Give feedback</button>}
              </div>
            ))}
          </Card>
        );
      })}
    </>
  );
}

export default page(() => surveyApi.open(), Feedback);
