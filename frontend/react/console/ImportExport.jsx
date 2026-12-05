import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { openReactModal } from '../lib/modal.jsx';
import { can } from '../lib/hooks.js';
import { dataApi, examsApi } from '../../public/js/api/phase2.js';
import { PageHeader, DataTable, StatusPill, Card } from '../components/ui.jsx';
import { act } from '../../public/js/components/kit.js';
import { toast } from '../../public/js/components/toast.js';
import { formatDateTime, cap } from '../../public/js/utils/format.js';

const KINDS = [['students', 'Students', 'students.manage'], ['marks', 'Student Marks', 'marks.upload']];
const EXPORTS = [['students', 'Students', 'students.view'], ['marks', 'Student Marks', 'results.view']];

function showResult(done) {
  openReactModal(
    <>
      <p>{done.totals.ok} imported · {done.totals.skipped} skipped · {done.totals.failed} failed.</p>
      {done.extras?.welcomeRequested > 0 && <p className="small muted">{done.extras.welcomeRequested} new students were sent a set-your-password email (only if email is configured).</p>}
      {(done.failures || []).map(f => <div className="small" key={f.line}>Line {f.line}: {f.message}</div>)}
    </>,
    { title: 'Import finished', confirmText: 'Close', onConfirm: () => true });
}

/** Step 2 of an import: show what was found. Nothing is written until the user confirms. */
function preview(p, refresh) {
  const { valid, invalid, rows } = p.totals;
  openReactModal(
    <>
      <p className="muted small" style={{ marginTop: 0 }}>{rows} rows · {valid} valid · {invalid} with problems. Nothing has been imported yet.</p>
      {p.errors.length > 0 && (
        <div className="notice notice-warning">
          <div>
            <div className="notice-title">Problems found{p.errors.length > 20 ? ' (first 20 shown)' : ''}</div>
            {p.errors.slice(0, 20).map(e => <div className="small" key={e.line}>Line {e.line}: {e.errors.join(' ')}</div>)}
          </div>
        </div>
      )}
    </>,
    {
      title: `Preview: ${p.fileName || p.kind}`, wide: true,
      confirmText: valid ? (invalid ? 'Import valid rows only' : 'Confirm import') : 'Close',
      async onConfirm() {
        if (!valid) return true;
        showResult(await dataApi.confirm(p.id, invalid > 0));
        refresh();
      }
    });
}

/** Step 1: choose the file (and, for marks, the examination). */
async function upload(kind, refresh) {
  const exams = kind === 'marks' ? (await examsApi.list({})).filter(x => ['draft', 'marks_entry'].includes(x.status)) : [];
  openForm({
    title: `Upload ${kind} CSV`, submit: 'Check file',
    fields: [
      ...(kind === 'marks' ? [{ name: 'examId', type: 'select', label: 'Examination', required: true, options: exams.map(x => ({ value: x._id, label: `${x.name} · ${x.subject?.name || ''}` })) }] : []),
      { name: 'file', type: 'file', label: 'CSV file (up to 1 MB, 2000 rows)', required: true, accept: '.csv,text/csv' }
    ],
    async onSubmit(v) {
      if (!v.file) throw new Error('Choose a CSV file.');
      const form = new FormData();
      if (v.examId) form.append('examId', v.examId);
      form.append('file', v.file, v.file.name);
      preview(await dataApi.preview(kind, form), refresh);
    }
  });
}

const openBatch = (id, refresh) => dataApi.batch(id).then(p => preview(p, refresh), err => toast(err.message, 'error'));

function ImportExport({ data: batches, ctx, refresh }) {
  const importer = can(ctx, 'imports.manage');
  return (
    <>
      <PageHeader title="Import & export" subtitle="Imports are checked first; nothing changes until you confirm the preview." />
      {importer && (
        <Card title="Import from CSV">
          <div className="flex gap-8 wrap">
            {KINDS.filter(k => can(ctx, k[2])).map(([key, label]) => (
              <div className="card card-pad" style={{ minWidth: 210 }} key={key}>
                <div className="strong">{label}</div>
                <button type="button" className="btn btn-outline btn-sm mt-8" onClick={() => act(() => dataApi.template(key))}>Download template</button>
                <button type="button" className="btn btn-primary btn-sm mt-8" onClick={() => upload(key, refresh)}>Upload file</button>
              </div>
            ))}
          </div>
        </Card>
      )}
      {can(ctx, 'reports.export') && (
        <Card title="Export to CSV">
          <div className="flex gap-8 wrap">
            {EXPORTS.filter(x => can(ctx, x[2])).map(([key, label]) => (
              <button type="button" className="btn btn-outline" key={key} onClick={() => act(() => dataApi.exportCsv(key))}>{label}</button>
            ))}
          </div>
          <p className="small muted">Exports are recorded in the audit log. Cells that could run as spreadsheet formulas are exported as plain text.</p>
        </Card>
      )}
      {importer && (
        <Card title="Recent imports">
          <DataTable empty="No imports yet." rows={batches} columns={[
            { label: 'When', render: b => formatDateTime(b.createdAt) },
            { label: 'Type', render: b => cap(b.kind) },
            { label: 'File', render: b => b.fileName },
            { label: 'Rows', cls: 'right', render: b => `${b.totals.valid}/${b.totals.rows} valid` },
            { label: 'Status', render: b => <StatusPill status={b.status} /> },
            { label: '', cls: 'right', render: b => b.status === 'previewed' && <button type="button" className="btn btn-outline btn-sm" onClick={() => openBatch(b.id, refresh)}>Review</button> }
          ]} />
        </Card>
      )}
    </>
  );
}

export default page(({ ctx }) => (can(ctx, 'imports.manage') ? dataApi.imports() : Promise.resolve([])), ImportExport);
