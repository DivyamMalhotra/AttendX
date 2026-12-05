import { useState } from 'react';
import { page } from '../lib/page.jsx';
import { openFormModal } from '../lib/modal.jsx';
import { examsApi } from '../../public/js/api/phase2.js';
import { PageHeader, DataTable, StatusPill, EmptyCard } from '../components/ui.jsx';
import { act, confirmThen } from '../../public/js/components/kit.js';
import { readForm, requireFields } from '../../public/js/components/forms.js';
import { toast } from '../../public/js/components/toast.js';
import { formatDate } from '../../public/js/utils/format.js';

const examColumns = [
  { label: 'Exam', render: e => <><span className="cell-strong">{e.name}</span><div className="small muted">{e.subject?.name} · {e.section?.name}</div></> },
  { label: 'Date', render: e => formatDate(e.date) },
  { label: 'Max', cls: 'right', render: e => e.maxMarks },
  { label: 'Status', render: e => <StatusPill status={e.status} /> },
  { label: '', cls: 'right', render: e => <a className="btn btn-outline btn-sm" href={`#exam/${e._id}`}>{['draft', 'marks_entry'].includes(e.status) ? 'Enter marks' : 'View'}</a> }
];

const ExamList = ({ exams }) => (
  <>
    <PageHeader title="Examinations" subtitle="Enter marks for your exams, then submit them for review." />
    {exams.length ? <DataTable columns={examColumns} rows={exams} /> : <EmptyCard>No examinations are assigned to you.</EmptyCard>}
  </>
);

function askReason(save, refresh) {
  openFormModal(
    <div className="field"><label htmlFor="mkReason">Reason</label><input id="mkReason" name="reason" maxLength={200} /></div>,
    {
      title: 'Reason for correction', confirmText: 'Save',
      async onConfirm(dialog, { showError }) {
        const missing = requireFields(dialog, ['reason']);
        if (missing) { showError(missing); return false; }
        await save(readForm(dialog).reason);
        toast('Marks saved.', 'success');
        refresh();
      }
    });
}

/** Marks entry for one exam. */
function MarkSheet({ sheet, id, refresh }) {
  const { exam, students, editable } = sheet;
  const [entries, setEntries] = useState(() => Object.fromEntries(students.map(s => [s.id, { marks: s.marks ?? '', absent: Boolean(s.absent) }])));
  const change = (studentId, part) => setEntries(all => ({ ...all, [studentId]: { ...all[studentId], ...part } }));

  const save = reason => examsApi.saveMarks(id, {
    entries: students.map(s => {
      const { marks, absent } = entries[s.id];
      return { studentId: s.id, absent, marks: absent || marks === '' ? null : Number(marks) };
    }),
    ...(reason ? { reason } : {})
  });

  function submitForm(event) {
    event.preventDefault();
    if (exam.revision > 1) return askReason(save, refresh);
    act(() => save(), { success: 'Marks saved.', after: refresh });
  }

  function submitForReview() {
    confirmThen({
      title: 'Submit for review', message: 'Marks are saved and locked for editing until the examination cell returns them.', confirmText: 'Submit',
      run: async () => { await save(exam.revision > 1 ? 'Resubmitted' : undefined); await examsApi.submit(id); },
      success: 'Submitted for review.', after: refresh
    });
  }

  const columns = [
    { label: 'Roll no', render: s => <span className="roll">{s.rollNo}</span> },
    { label: 'Name', render: s => s.name },
    {
      label: 'Marks',
      render: s => <input type="number" step="0.5" min="0" max={exam.maxMarks} disabled={!editable} style={{ width: 100 }}
        aria-label={`Marks for ${s.name}`} value={entries[s.id].marks} onChange={e => change(s.id, { marks: e.target.value })} />
    },
    {
      label: 'Absent',
      render: s => <input type="checkbox" disabled={!editable} aria-label={`${s.name} absent`} checked={entries[s.id].absent} onChange={e => change(s.id, { absent: e.target.checked })} />
    }
  ];

  return (
    <>
      <a className="back-link" href="#exams">&larr; Examinations</a>
      <PageHeader title={`${exam.name} — ${exam.subject}`} subtitle={`Maximum ${exam.maxMarks} · pass ${exam.passMarks} · ${exam.status.replace('_', ' ')}`} />
      {exam.revision > 1 && editable && <div className="notice notice-warning"><div>This exam was reopened. Give a reason when you save corrected marks.</div></div>}
      <form id="marks" onSubmit={submitForm}>
        <DataTable columns={columns} rows={students} />
        {editable && (
          <div className="flex gap-8 mt-12">
            <button className="btn btn-primary" type="submit">Save marks</button>
            <button className="btn btn-outline" type="button" id="submitReview" onClick={submitForReview}>Submit for review</button>
          </div>
        )}
      </form>
    </>
  );
}

async function load({ params }) {
  if (params.id) return { id: params.id, sheet: await examsApi.facultySheet(params.id) };
  return { exams: await examsApi.facultyList() };
}

const Exams = ({ data, refresh }) => (data.sheet ? <MarkSheet sheet={data.sheet} id={data.id} refresh={refresh} /> : <ExamList exams={data.exams} />);

export default page(load, Exams);
