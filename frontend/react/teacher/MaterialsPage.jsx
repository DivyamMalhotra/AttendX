import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { facultyApi } from '../../public/js/api/endpoints.js';
import { courseworkApi } from '../../public/js/api/phase2.js';
import { PageHeader, DataTable, Badge, EmptyCard } from '../components/ui.jsx';
import { act } from '../../public/js/components/kit.js';
import { confirmDialog } from '../../public/js/components/modal.js';
import { toast } from '../../public/js/components/toast.js';
import { formatDate } from '../../public/js/utils/format.js';

const TYPES = { lecture_notes: 'Lecture notes', slides: 'Slides', reference: 'Reference', question_paper: 'Question paper', other: 'Other' };
const sizeOf = bytes => (bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

function upload(subjects, done) {
  openForm({
    title: 'Share study material', submit: 'Upload',
    fields: [
      { name: 'subjectId', type: 'select', label: 'Subject', required: true, options: subjects.map(s => ({ value: s.id, label: `${s.name} — ${s.section.name} · ${s.section.sem}` })) },
      { name: 'title', label: 'Title', required: true, maxlength: 140 },
      { name: 'topic', label: 'Topic or unit', maxlength: 100 },
      { name: 'resourceType', type: 'select', label: 'Type', options: Object.entries(TYPES).map(([value, label]) => ({ value, label })) },
      { name: 'file', type: 'file', label: 'File', required: true, accept: '.pdf,.png,.jpg,.jpeg,.docx,.pptx,.xlsx,.txt,.zip' }
    ],
    async onSubmit(v) {
      const form = new FormData();
      form.append('subjectId', v.subjectId);
      form.append('title', v.title);
      if (v.topic) form.append('topic', v.topic);
      form.append('resourceType', v.resourceType);
      form.append('files', v.file, v.file.name);
      await courseworkApi.addMaterial(form);
      toast('Shared with the class.', 'success');
      done();
    }
  });
}

async function remove(m, refresh) {
  const sure = await confirmDialog({ title: 'Remove material', message: `Students will no longer see "${m.title}".`, confirmText: 'Remove' });
  if (sure) act(() => courseworkApi.removeMaterial(m._id), { success: 'Removed.', after: refresh });
}

function Materials({ data, refresh }) {
  const { rows, subjects } = data;
  const columns = [
    { label: 'Title', render: m => <><span className="cell-strong">{m.title}</span>{m.topic && <div className="small muted">{m.topic}</div>}</> },
    { label: 'Subject', render: m => m.subject?.name || '' },
    { label: 'Type', render: m => <Badge tone="gray">{TYPES[m.resourceType] || 'Other'}</Badge> },
    { label: 'Added', render: m => formatDate(m.createdAt) },
    {
      label: '', cls: 'right',
      render: m => (
        <>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => act(() => courseworkApi.file('material', m._id, 0, m.file.originalName))}>Download</button>{' '}
          <span className="small faint">{sizeOf(m.file.size)}</span>{' '}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => remove(m, refresh)}>Remove</button>
        </>
      )
    }
  ];
  return (
    <>
      <PageHeader title="Study material" subtitle="Notes, slides and papers for the classes you teach. Students of that class see them straight away."
        actions={<button type="button" className="btn btn-primary" onClick={() => upload(subjects, refresh)} disabled={!subjects.length}>Upload material</button>} />
      {rows.length ? <DataTable columns={columns} rows={rows} /> : <EmptyCard>Nothing shared yet. Upload notes or slides for a subject.</EmptyCard>}
    </>
  );
}

export default page(async () => {
  const [rows, subjects] = await Promise.all([courseworkApi.materials(), facultyApi.subjects()]);
  return { rows, subjects };
}, Materials);
