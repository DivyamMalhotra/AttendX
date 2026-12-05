import { page } from '../lib/page.jsx';
import { useFilters, useList } from '../lib/hooks.js';
import { adminApi } from '../../public/js/api/endpoints.js';
import { PageHeader, DataTable, Pager } from '../components/ui.jsx';
import { formatDateTime } from '../../public/js/utils/format.js';

const filters = { action: '', page: 1 };
const GROUPS = [['', 'All activity'], ['auth', 'Sign-ins'], ['attendance', 'Attendance'], ['dutyleave', 'Duty leave'], ['student', 'Students'], ['fee', 'Fees'], ['payment', 'Payments'], ['settings', 'Settings']];

const fetchLog = () => adminApi.auditLog({ action: filters.action || undefined, page: filters.page, limit: 40 });

const details = r => [
  r.entityType ? `${r.entityType} ${String(r.entityId).slice(-6)}` : '',
  r.meta && Object.keys(r.meta).length ? ` · ${JSON.stringify(r.meta).slice(0, 160)}` : ''
].join('');

function AuditLog({ data: first }) {
  const [f, change] = useFilters(filters);
  const [{ rows, meta }] = useList(first, fetchLog, [f.action, f.page]);
  return (
    <>
      <PageHeader title="Audit Log" subtitle="A permanent, read-only record of important actions. Entries cannot be edited or deleted." />
      <div className="toolbar">
        <label className="small muted" htmlFor="aFilter">Show</label>
        <select id="aFilter" value={f.action} onChange={e => change({ action: e.target.value })}>
          {GROUPS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <DataTable empty="No activity recorded." rows={rows} columns={[
        { label: 'When', render: r => <span className="small">{formatDateTime(r.createdAt)}</span> },
        { label: 'Who', render: r => <><div className="cell-strong">{r.actorName}</div><div className="small faint">{r.actorRole}</div></> },
        { label: 'Action', render: r => <code>{r.action}</code> },
        { label: 'Details', cls: 'small muted wrap-cell', render: r => <div style={{ maxWidth: 380, overflowWrap: 'anywhere' }}>{details(r)}</div> }
      ]} />
      <Pager meta={meta} onPage={number => change({ page: number })} />
    </>
  );
}

export default page(fetchLog, AuditLog);
