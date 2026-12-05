import { page } from '../lib/page.jsx';
import { openFormModal } from '../lib/modal.jsx';
import { courseworkApi } from '../../public/js/api/phase2.js';
import { PageHeader, Badge, EmptyCard } from '../components/ui.jsx';
import { act } from '../../public/js/components/kit.js';
import { readForm } from '../../public/js/components/forms.js';
import { formatDateTime } from '../../public/js/utils/format.js';

const ACCEPT = '.pdf,.png,.jpg,.jpeg,.docx,.pptx,.xlsx,.txt';
const download = (kind, id, file) => act(() => courseworkApi.file(kind, id, file.index, file.name));

function stateOf(a, now) {
  if (a.submission) {
    if (a.submission.status === 'returned') return ['amber', 'Returned for revision'];
    if (a.submission.status === 'graded') return ['green', 'Graded'];
    return ['blue', a.submission.late ? 'Submitted late' : 'Submitted'];
  }
  if (a.closed) return ['gray', 'Closed'];
  if (new Date(a.deadline) < now) return a.allowLate ? ['amber', 'Overdue — late allowed'] : ['red', 'Missed'];
  return ['amber', 'To do'];
}

function canSubmit(a, now) {
  if (a.closed) return false;
  if (!a.submission) return new Date(a.deadline) >= now || a.allowLate;
  return a.allowResubmit && a.submission.status !== 'graded';
}

function openSubmit(a, refresh) {
  const late = new Date(a.deadline) < new Date();
  const intro = a.submission ? 'This replaces your previous version; earlier versions are kept for your teacher.'
    : late ? 'The deadline has passed. This will be recorded as a late submission.' : '';
  const fields = (
    <>
      {intro && <p className="muted small" style={{ marginTop: 0 }}>{intro}</p>}
      <div className="field"><label htmlFor="asFiles">Files (PDF, image, Office document or text — up to 3)</label><input id="asFiles" name="files" type="file" multiple accept={ACCEPT} /></div>
      <div className="field"><label htmlFor="asNote">Note for your teacher <span className="faint">(optional)</span></label><textarea id="asNote" name="note" rows={3} maxLength={1000} /></div>
    </>
  );
  openFormModal(fields, {
    title: `Submit: ${a.title}`,
    confirmText: 'Submit',
    async onConfirm(dialog, { showError }) {
      const files = [...dialog.querySelector('input[type=file]').files];
      if (!files.length) { showError('Choose at least one file.'); return false; }
      const form = new FormData();
      files.slice(0, 3).forEach(f => form.append('files', f));
      const { note } = readForm(dialog);
      if (note) form.append('note', note);
      await courseworkApi.submit(a.id, form);
      refresh();
    }
  });
}

function Submission({ a }) {
  const s = a.submission;
  return (
    <div className="small mt-12">
      <b>Your submission</b> (attempt {s.attempt}, {formatDateTime(s.submittedAt)}):{' '}
      {s.files.map(f => <button key={f.index} type="button" className="btn-link" onClick={() => download('submission', a.id, f)}>{f.name} </button>)}
      {s.marks !== null && s.marks !== undefined && <div className="mt-8"><b>Marks:</b> {s.marks}/{a.maxMarks}</div>}
      {s.feedback && <div className="mt-8"><b>Feedback:</b> {s.feedback}</div>}
    </div>
  );
}

function AssignmentCard({ a, now, refresh }) {
  const [tone, label] = stateOf(a, now);
  return (
    <div className="card card-pad" style={{ marginBottom: 12 }}>
      <div className="flex-between wrap">
        <div>
          <div className="muted small">{a.subject?.name}</div><div className="strong">{a.title}</div>
          <div className="small muted">Due {formatDateTime(a.deadline)} · {a.maxMarks} marks</div>
        </div>
        <Badge tone={tone}>{label}</Badge>
      </div>
      {a.instructions && <p className="small" style={{ whiteSpace: 'pre-wrap' }}>{a.instructions}</p>}
      {a.attachments.length > 0 && (
        <div className="flex gap-8 wrap">{a.attachments.map(f => <button key={f.index} type="button" className="btn btn-outline btn-sm" onClick={() => download('assignment', a.id, f)}>{f.name}</button>)}</div>
      )}
      {a.submission && <Submission a={a} />}
      {canSubmit(a, now) && (
        <div className="mt-12"><button type="button" className="btn btn-primary btn-sm" onClick={() => openSubmit(a, refresh)}>{a.submission ? 'Submit a new version' : 'Submit work'}</button></div>
      )}
    </div>
  );
}

function Assignments({ data: items, refresh }) {
  const now = new Date();
  const open = items.filter(a => !a.submission && !a.closed && (new Date(a.deadline) >= now || a.allowLate));
  const rest = items.filter(a => !open.includes(a));
  const cards = list => list.map(a => <AssignmentCard key={a.id} a={a} now={now} refresh={refresh} />);
  return (
    <>
      <PageHeader title="Assignments" subtitle="Work set by your teachers. Marks and feedback appear once your teacher releases them." />
      {open.length ? <><h3 className="card-section-label">To do</h3>{cards(open)}</> : <EmptyCard>Nothing is waiting for you.</EmptyCard>}
      {rest.length > 0 && <><h3 className="card-section-label mt-24">Everything else</h3>{cards(rest)}</>}
    </>
  );
}

async function load({ ctx, refresh }) {
  const items = await courseworkApi.mine();
  ctx.live.on('notification', refresh);
  return items;
}

export default page(load, Assignments);
