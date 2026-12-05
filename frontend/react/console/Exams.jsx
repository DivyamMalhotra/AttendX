import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { openReactModal } from '../lib/modal.jsx';
import { can } from '../lib/hooks.js';
import { examsApi } from '../../public/js/api/phase2.js';
import { adminApi } from '../../public/js/api/endpoints.js';
import { PageHeader, DataTable, StatusPill } from '../components/ui.jsx';
import { confirmThen } from '../../public/js/components/kit.js';
import { toast } from '../../public/js/components/toast.js';
import { formatDate } from '../../public/js/utils/format.js';

const DEFAULT_BANDS = [
  { minPercent: 90, grade: 'O', points: 10 }, { minPercent: 75, grade: 'A', points: 8 },
  { minPercent: 50, grade: 'C', points: 6 }, { minPercent: 0, grade: 'F', points: 0, pass: false }
];

async function showMarks(id) {
  try {
    const sheet = await examsApi.sheet(id);
    openReactModal(
      <DataTable rows={sheet.students} columns={[
        { label: 'Roll no', render: s => s.rollNo },
        { label: 'Name', render: s => s.name },
        { label: 'Marks', cls: 'right', render: s => (s.absent ? 'Absent' : s.marks ?? '—') }
      ]} />,
      { title: `${sheet.exam.name} — ${sheet.exam.subject}`, wide: true, footer: false });
  } catch (err) { toast(err.message, 'error'); }
}

function review(id, done) {
  openForm({
    title: 'Review marks', submit: 'Save decision',
    fields: [
      { name: 'decision', type: 'select', label: 'Decision', options: [{ value: 'approve', label: 'Approve' }, { value: 'return', label: 'Return to teacher' }] },
      { name: 'reason', type: 'textarea', label: 'Note (needed when returning)' }
    ],
    async onSubmit(v) { await examsApi.review(id, { decision: v.decision, reason: v.reason || undefined }); done(); }
  });
}

function reopen(id, done) {
  openForm({
    title: 'Reopen results', submit: 'Reopen', intro: 'Published results will be hidden from students until corrected and published again.',
    fields: [{ name: 'reason', label: 'Reason', required: true }],
    async onSubmit(v) { await examsApi.reopen(id, v.reason); done(); }
  });
}

const confirmStep = (id, step, title, message, done) => confirmThen({ title, message, confirmText: title, run: () => examsApi[step](id), after: done });

async function schedule(done) {
  const [sections, sessions] = await Promise.all([adminApi.sections(), adminApi.academicSessions()]);
  const subjects = sections.flatMap(s => (s.subjects || []).map(x => ({ value: x._id || x.id, label: `${x.name} — ${s.name} ${s.sem}` })));
  openForm({
    title: 'Schedule an exam', wide: true, submit: 'Schedule',
    fields: [
      { name: 'name', label: 'Name', required: true },
      { name: 'type', type: 'select', label: 'Type', half: true, options: ['internal', 'midterm', 'final', 'practical', 'other'].map(v => ({ value: v, label: v })) },
      { name: 'subjectId', type: 'select', label: 'Subject', half: true, required: true, options: subjects },
      { name: 'academicSessionId', type: 'select', label: 'Academic session', options: sessions.map(s => ({ value: s._id, label: s.name })) },
      { name: 'date', type: 'date', label: 'Date', required: true, half: true },
      { name: 'venue', label: 'Venue', half: true },
      { name: 'startTime', type: 'time', label: 'Start', half: true },
      { name: 'endTime', type: 'time', label: 'End', half: true },
      { name: 'maxMarks', type: 'number', label: 'Maximum marks', required: true, half: true, value: 100 },
      { name: 'passMarks', type: 'number', label: 'Pass marks', required: true, half: true, value: 40 }
    ],
    async onSubmit(v) {
      await examsApi.create({
        ...v, venue: v.venue || undefined, startTime: v.startTime || undefined, endTime: v.endTime || undefined,
        maxMarks: Number(v.maxMarks), passMarks: Number(v.passMarks)
      });
      done();
    }
  });
}

async function gradingPolicy() {
  const policy = await examsApi.policy().catch(() => null);
  const bands = policy?.bands || DEFAULT_BANDS;
  openForm({
    title: 'Grading policy', intro: 'One band per line: minimum percent, grade, points, and "fail" for a failing band. Results are published with a frozen copy of this scale.',
    fields: [
      { name: 'name', label: 'Policy name', value: policy?.name || 'Grading scale', required: true },
      { name: 'bands', type: 'textarea', rows: 8, label: 'Bands', value: bands.map(b => `${b.minPercent}, ${b.grade}, ${b.points}${b.pass === false ? ', fail' : ''}`).join('\n') }
    ],
    async onSubmit(v) {
      const parsed = v.bands.split('\n').map(line => line.split(',').map(x => x.trim())).filter(parts => parts[0])
        .map(([min, grade, points, fail]) => ({ minPercent: Number(min), grade, points: Number(points), pass: fail !== 'fail' }));
      await examsApi.savePolicy({ name: v.name, bands: parsed });
    }
  });
}

function Actions({ exam: e, ctx, refresh }) {
  const button = (label, onClick, tone = 'btn-primary') => <> <button type="button" className={`btn ${tone} btn-sm`} onClick={onClick}>{label}</button></>;
  return (
    <>
      <button type="button" className="btn btn-outline btn-sm" onClick={() => showMarks(e._id)}>Marks</button>
      {e.status === 'submitted' && can(ctx, 'marks.review') && button('Review', () => review(e._id, refresh))}
      {e.status === 'reviewed' && can(ctx, 'results.publish') && button('Lock', () => confirmStep(e._id, 'lock', 'Lock marks', 'No further changes are possible without reopening.', refresh))}
      {e.status === 'locked' && can(ctx, 'results.publish') && button('Publish', () => confirmStep(e._id, 'publish', 'Publish results', 'Students see their grades and are notified. A snapshot is frozen.', refresh))}
      {['locked', 'published'].includes(e.status) && can(ctx, 'results.reopen') && button('Reopen', () => reopen(e._id, refresh), 'btn-ghost')}
    </>
  );
}

function Exams({ data: exams, ctx, refresh }) {
  return (
    <>
      <PageHeader title="Examinations" subtitle="Schedule exams, review submitted marks, then lock and publish results."
        actions={can(ctx, 'exams.configure') && (
          <>
            <button type="button" className="btn btn-outline" onClick={gradingPolicy}>Grading policy</button>
            <button type="button" className="btn btn-primary" onClick={() => schedule(refresh)}>Schedule exam</button>
          </>
        )} />
      <DataTable empty="No examinations scheduled." rows={exams} columns={[
        {
          label: 'Exam',
          render: e => <><span className="cell-strong">{e.name}</span><div className="small muted">{e.subject?.name} · {e.section ? `${e.section.name} ${e.section.sem}` : ''}</div></>
        },
        { label: 'Date', render: e => formatDate(e.date) },
        { label: 'Status', render: e => <StatusPill status={e.status} /> },
        { label: '', cls: 'right', render: e => <Actions exam={e} ctx={ctx} refresh={refresh} /> }
      ]} />
    </>
  );
}

export default page(() => examsApi.list({}), Exams);
