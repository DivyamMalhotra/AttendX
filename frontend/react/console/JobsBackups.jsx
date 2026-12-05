import { page } from '../lib/page.jsx';
import { can } from '../lib/hooks.js';
import { systemApi } from '../../public/js/api/phase2.js';
import { PageHeader, DataTable, StatusPill, Card } from '../components/ui.jsx';
import { act } from '../../public/js/components/kit.js';
import { formatDateTime } from '../../public/js/utils/format.js';

const size = bytes => (bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

async function load({ ctx }) {
  const [jobs, backups] = await Promise.all([
    can(ctx, 'system.health', 'system.jobs') ? systemApi.jobs() : [],
    can(ctx, 'system.backup', 'system.health') ? systemApi.backups() : []
  ]);
  return { jobs, backups };
}

function JobsBackups({ data, ctx, refresh }) {
  const { jobs, backups } = data;
  return (
    <>
      <PageHeader title="Jobs & backups" subtitle="Background work and data protection." />
      {jobs.length > 0 && (
        <Card title="Background jobs">
          <DataTable rows={jobs} columns={[
            { label: 'Job', render: j => j.name },
            { label: 'Every', render: j => `${j.intervalMin} min` },
            { label: 'Last run', render: j => (j.last ? formatDateTime(j.last.startedAt) : 'never') },
            { label: 'Result', render: j => (j.last ? <><StatusPill status={j.last.status} />{j.last.error && <div className="small text-red">{j.last.error}</div>}</> : '—') },
            {
              label: '', cls: 'right',
              render: j => can(ctx, 'system.jobs') && <button type="button" className="btn btn-outline btn-sm" onClick={() => act(() => systemApi.runJob(j.name), { success: 'Job finished.', after: refresh })}>Run now</button>
            }
          ]} />
        </Card>
      )}
      {can(ctx, 'system.backup', 'system.health') && (
        <Card title="Backups">
          {can(ctx, 'system.backup') && (
            <div className="toolbar"><button type="button" className="btn btn-primary" onClick={() => act(() => systemApi.createBackup(), { success: 'Backup created and verified.', after: refresh })}>Back up now</button></div>
          )}
          <DataTable empty="No backups yet." rows={backups} columns={[
            { label: 'Started', render: b => formatDateTime(b.startedAt) },
            { label: 'Status', render: b => <StatusPill status={b.status} /> },
            { label: 'Size', render: b => (b.sizeBytes ? size(b.sizeBytes) : '—') },
            { label: 'Documents', cls: 'right', render: b => b.documents },
            { label: 'Encrypted', render: b => (b.encrypted ? 'yes' : 'no') },
            { label: 'Note', render: b => b.error || (b.file ? '' : 'removed by retention') },
            {
              label: '', cls: 'right',
              render: b => b.file && can(ctx, 'system.backup') && (
                <button type="button" className="btn btn-outline btn-sm" onClick={() => act(() => systemApi.verifyBackup(b.id), { success: 'Backup verified: checksum and contents are intact.' })}>Verify</button>
              )
            }
          ]} />
          <p className="small muted">Uploaded files are not part of the backup; copy the uploads folder separately. Restore with <code>npm run restore</code> into a new database.</p>
        </Card>
      )}
    </>
  );
}

export default page(load, JobsBackups);
