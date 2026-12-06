import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { courseworkApi } from '../../public/js/api/phase2.js';
import { PageHeader, DataTable, Badge } from '../components/ui.jsx';
import { act } from '../../public/js/components/kit.js';
import { toast } from '../../public/js/components/toast.js';
import { formatDateTime, plural } from '../../public/js/utils/format.js';

const STATE = { submitted: ['blue', 'Submitted'], graded: ['green', 'Graded'], returned: ['amber', 'Returned'] };

function grade(assignment, row, refresh) {
  const s = row.submission;
  openForm({
    title: `Grade — ${row.name}`, submit: 'Save',
    intro: `Out of ${assignment.maxMarks}. Students see marks and feedback only after you release the results.`,
    fields: [
      { name: 'action', type: 'select', label: 'Decision', options: [{ value: 'grade', label: 'Grade it' }, { value: 'return', label: 'Return for revision' }] },
      { name: 'marks', type: 'number', label: 'Marks', min: 0, max: assignment.maxMarks, step: '0.5', value: s.marks ?? '' },
      { name: 'feedback', type: 'textarea', label: 'Feedback', rows: 3, max: 2000, value: s.feedback }
    ],
    async onSubmit(v) {
      const marks = v.marks === '' || v.marks == null ? null : Number(v.marks);
      if (v.action === 'grade' && marks === null) throw new Error('Enter the marks.');
      await courseworkApi.grade(assignment._id, row.studentId, { action: v.action, marks, feedback: v.feedback || '' });
      toast('Saved.', 'success');
      refresh();
    }
  });
}

function Submissions({ data, refresh }) {
  const { assignment, rows } = data;
  const turnedIn = rows.filter(r => r.submission).length;
  const toRelease = rows.filter(r => r.submission && r.submission.status !== 'submitted' && !r.submission.releasedAt).length;
  const columns = [
    { label: 'Roll no', render: r => <span className="roll">{r.rollNo}</span> },
    { label: 'Student', render: r => <span className="cell-strong">{r.name}</span> },
    {
      label: 'Status',
      render: r => {
        if (!r.submission) return <Badge tone="gray">Not submitted</Badge>;
        const [tone, label] = STATE[r.submission.status] || ['gray', r.submission.status];
        return <><Badge tone={tone}>{label}</Badge>{r.submission.late && <> <Badge tone="red">Late</Badge></>}<div className="small muted">{formatDateTime(r.submission.submittedAt)}{r.submission.attempt > 1 ? ` · attempt ${r.submission.attempt}` : ''}</div></>;
      }
    },
    {
      label: 'Files',
      render: r => r.submission?.files.length
        ? r.submission.files.map((name, i) => <div key={i}><button type="button" className="btn-link" onClick={() => act(() => courseworkApi.file('submission', r.submission.id, i, name))}>{name}</button></div>)
        : <span className="faint">—</span>
    },
    { label: 'Marks', cls: 'right', render: r => (r.submission?.marks ?? '—') + (r.submission?.marks != null ? ` / ${assignment.maxMarks}` : '') },
    { label: '', cls: 'right', render: r => r.submission && <button type="button" className="btn btn-outline btn-sm" onClick={() => grade(assignment, r, refresh)}>{r.submission.status === 'graded' ? 'Edit grade' : 'Grade'}</button> }
  ];
  return (
    <>
      <a className="back-link" href="#assignments">&larr; All assignments</a>
      <PageHeader title={assignment.title} subtitle={`Due ${formatDateTime(assignment.deadline)} · ${assignment.maxMarks} marks · ${turnedIn} of ${plural(rows.length, 'student')} submitted`}
        actions={toRelease > 0 && <button type="button" className="btn btn-primary" onClick={() => act(() => courseworkApi.release(assignment._id), { success: 'Results released to students.', after: refresh })}>Release {plural(toRelease, 'result')}</button>} />
      {assignment.instructions && <p className="muted" style={{ whiteSpace: 'pre-wrap', maxWidth: '70ch' }}>{assignment.instructions}</p>}
      <DataTable columns={columns} rows={rows} empty="There are no students in this class." />
    </>
  );
}

export default page(({ params, ctx, refresh }) => {
  ctx.live.on('assignment.submitted', refresh);
  return courseworkApi.submissions(params.id);
}, Submissions);
