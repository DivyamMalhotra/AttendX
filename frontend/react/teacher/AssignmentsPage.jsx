import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { facultyApi } from '../../public/js/api/endpoints.js';
import { courseworkApi } from '../../public/js/api/phase2.js';
import { PageHeader, DataTable, Badge, EmptyCard } from '../components/ui.jsx';
import { act } from '../../public/js/components/kit.js';
import { toast } from '../../public/js/components/toast.js';
import { formatDateTime, plural } from '../../public/js/utils/format.js';

const TONE = { draft: 'gray', published: 'green', closed: 'red' };

/** The form for a new assignment. The file, if any, travels with the other fields in one FormData body. */
function newAssignment(subjects, done) {
  openForm({
    title: 'New assignment', submit: 'Create', wide: true,
    fields: [
      { name: 'subjectId', type: 'select', label: 'Subject', required: true, options: subjects.map(s => ({ value: s.id, label: `${s.name} — ${s.section.name} · ${s.section.sem}` })) },
      { name: 'title', label: 'Title', required: true, maxlength: 140 },
      { name: 'instructions', type: 'textarea', label: 'Instructions', rows: 4, max: 5000 },
      { name: 'deadline', type: 'datetime-local', label: 'Deadline', required: true, half: true },
      { name: 'maxMarks', type: 'number', label: 'Maximum marks', value: 10, min: 0, max: 1000, half: true },
      { name: 'allowLate', type: 'checkbox', label: 'Accept late submissions (marked as late)' },
      { name: 'allowResubmit', type: 'checkbox', label: 'Let students submit again before grading', value: true },
      { name: 'publishNow', type: 'checkbox', label: 'Publish now (students are notified)', value: true },
      { name: 'file', type: 'file', label: 'Attachment', accept: '.pdf,.png,.jpg,.jpeg,.docx,.pptx,.xlsx,.txt,.zip' }
    ],
    async onSubmit(v) {
      const form = new FormData();
      form.append('subjectId', v.subjectId);
      form.append('title', v.title);
      if (v.instructions) form.append('instructions', v.instructions);
      form.append('deadline', new Date(v.deadline).toISOString());
      form.append('maxMarks', String(v.maxMarks || 10));
      form.append('allowLate', String(Boolean(v.allowLate)));
      form.append('allowResubmit', String(Boolean(v.allowResubmit)));
      if (v.file) form.append('files', v.file, v.file.name);
      const created = await courseworkApi.createAssignment(form);
      if (v.publishNow) await courseworkApi.publishAssignment(created.id || created._id);
      toast(v.publishNow ? 'Assignment published to the class.' : 'Saved as a draft.', 'success');
      done();
    }
  });
}

function Assignments({ data, refresh }) {
  const { rows, subjects } = data;
  const waiting = rows.reduce((n, a) => n + Math.max(0, a.submissionCount - a.gradedCount), 0);
  const columns = [
    { label: 'Assignment', render: a => <><a className="cell-strong" href={`#assignment/${a._id}`}>{a.title}</a><div className="small muted">{a.subject?.name} · {a.section?.name} · {a.section?.sem}</div></> },
    { label: 'Deadline', render: a => formatDateTime(a.deadline) },
    { label: 'Status', render: a => <Badge tone={TONE[a.status]}>{a.status}</Badge> },
    { label: 'Submissions', render: a => <>{a.submissionCount}{a.submissionCount > a.gradedCount && <span className="small muted"> · {a.submissionCount - a.gradedCount} to grade</span>}</> },
    {
      label: '', cls: 'right',
      render: a => (
        <>
          <a className="btn btn-primary btn-sm" href={`#assignment/${a._id}`}>Review</a>{' '}
          {a.status === 'draft' && <button type="button" className="btn btn-outline btn-sm" onClick={() => act(() => courseworkApi.publishAssignment(a._id), { success: 'Published.', after: refresh })}>Publish</button>}
          {a.status === 'published' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => act(() => courseworkApi.closeAssignment(a._id), { success: 'Closed.', after: refresh })}>Close</button>}
        </>
      )
    }
  ];
  return (
    <>
      <PageHeader title="Assignments" subtitle={waiting ? `${plural(waiting, 'submission')} waiting to be graded` : 'Set work for your classes and grade what students submit.'}
        actions={<button type="button" className="btn btn-primary" onClick={() => newAssignment(subjects, refresh)} disabled={!subjects.length}>New assignment</button>} />
      {rows.length ? <DataTable columns={columns} rows={rows} /> : <EmptyCard>No assignments yet. Create one for a subject you teach.</EmptyCard>}
    </>
  );
}

async function load({ ctx, refresh }) {
  const [rows, subjects] = await Promise.all([courseworkApi.assignments(), facultyApi.subjects()]);
  ctx.shell?.setBadge('assignments', rows.reduce((n, a) => n + Math.max(0, a.submissionCount - a.gradedCount), 0));
  ctx.live.on('assignment.submitted', refresh);   // a student has just handed work in
  return { rows, subjects };
}

export default page(load, Assignments);
