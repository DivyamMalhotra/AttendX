import { page } from '../lib/page.jsx';
import { courseworkApi } from '../../public/js/api/phase2.js';
import { PageHeader, DataTable, Badge, EmptyCard } from '../components/ui.jsx';
import { act } from '../../public/js/components/kit.js';
import { formatDate } from '../../public/js/utils/format.js';

const TYPES = { lecture_notes: 'Lecture notes', slides: 'Slides', reference: 'Reference', question_paper: 'Question paper', other: 'Other' };
const sizeOf = bytes => (bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

const columns = [
  { label: 'Title', render: r => <><span className="cell-strong">{r.title}</span>{r.topic && <div className="small muted">{r.topic}</div>}</> },
  { label: 'Subject', render: r => r.subject?.name || '' },
  { label: 'Type', render: r => <Badge tone="gray">{TYPES[r.resourceType] || 'Other'}</Badge> },
  { label: 'Added', render: r => formatDate(r.createdAt) },
  {
    label: 'File',
    render: r => (
      <>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => act(() => courseworkApi.file('material', r.id, 0, r.fileName))}>Download</button>{' '}
        <span className="small faint">{sizeOf(r.size)}</span>
      </>
    )
  }
];

const Materials = ({ data: rows }) => (
  <>
    <PageHeader title="Study material" subtitle="Notes, slides and papers shared by your teachers." />
    {rows.length ? <DataTable columns={columns} rows={rows} /> : <EmptyCard>No study material has been shared yet.</EmptyCard>}
  </>
);

export default page(() => courseworkApi.myMaterials(), Materials);
