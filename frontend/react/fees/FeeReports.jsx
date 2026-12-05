import { page } from '../lib/page.jsx';
import { can, useFilters, useList } from '../lib/hooks.js';
import { adminApi, feeAdminApi } from '../../public/js/api/endpoints.js';
import { api } from '../../public/js/api/client.js';
import { PageHeader, DataTable } from '../components/ui.jsx';
import { act } from '../../public/js/components/kit.js';
import { formatDate, formatMoney, plural } from '../../public/js/utils/format.js';

const filters = { sessionId: '', sectionId: '', semesterNumber: '' };
const query = () => ({ sessionId: filters.sessionId || undefined, sectionId: filters.sectionId || undefined, semesterNumber: filters.semesterNumber || undefined });
const fetchOutstanding = () => api.get('/api/admin/fees/reports/outstanding', query());

/** Students who still owe fees, with CSV downloads. */
function FeeReports({ data, ctx }) {
  const { sections, sessions } = data;
  const [f, change] = useFilters(filters);
  const [rows] = useList(data.rows, fetchOutstanding, [f.sessionId, f.sectionId, f.semesterNumber]);
  const total = rows.reduce((sum, r) => sum + (r.totalPayablePaise - r.paidPaise), 0);
  const select = (key, label, all, options) => (
    <select aria-label={label} value={f[key]} onChange={e => change({ [key]: e.target.value })}>
      <option value="">{all}</option>
      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select>
  );

  return (
    <>
      <PageHeader title="Fee reports" subtitle="Students who still owe fees. The same list can be downloaded as a spreadsheet."
        actions={
          <>
            <button type="button" className="btn btn-outline" onClick={() => act(() => feeAdminApi.exportOutstanding(query()))}>Download outstanding (CSV)</button>
            {can(ctx, 'payments.view') && <button type="button" className="btn btn-outline" onClick={() => act(() => feeAdminApi.exportTransactions({}))}>Download transactions (CSV)</button>}
          </>
        } />
      <div className="toolbar">
        {select('sessionId', 'Academic session', 'All sessions', sessions.map(s => [s._id, s.name]))}
        {select('sectionId', 'Section', 'All sections', sections.map(s => [s._id, `${s.name} · ${s.sem}`]))}
        {select('semesterNumber', 'Semester', 'All semesters', Array.from({ length: 8 }, (_, i) => [String(i + 1), `Semester ${i + 1}`]))}
      </div>
      <p className="muted small">{plural(rows.length, 'fee')} outstanding · {formatMoney(total)} in total{rows.length >= 5000 ? ' (first 5,000 shown)' : ''}</p>
      <DataTable empty="No outstanding fees match these filters." rows={rows} columns={[
        { label: 'Roll no', render: r => r.student?.rollNo },
        { label: 'Student', render: r => r.student?.user?.name },
        { label: 'Section', render: r => r.student?.section?.name },
        { label: 'Session', render: r => r.academicSession?.name },
        { label: 'Semester', render: r => r.semesterNumber || '—' },
        { label: 'Payable', cls: 'right', render: r => formatMoney(r.totalPayablePaise) },
        { label: 'Outstanding', cls: 'right', render: r => formatMoney(r.totalPayablePaise - r.paidPaise) },
        { label: 'Due', render: r => (r.dueDate ? formatDate(r.dueDate) : '—') }
      ]} />
    </>
  );
}

async function load() {
  const [sections, sessions, rows] = await Promise.all([adminApi.sections(), adminApi.academicSessions(), fetchOutstanding()]);
  return { sections, sessions, rows };
}

export default page(load, FeeReports);
