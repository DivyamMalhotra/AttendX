import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { useFilters, useList } from '../lib/hooks.js';
import { feeAdminApi, adminApi } from '../../public/js/api/endpoints.js';
import { PageHeader, DataTable, StatusBadge, StatCards, Pager } from '../components/ui.jsx';
import { toast } from '../../public/js/components/toast.js';
import { formatMoney, parseRupees, cap } from '../../public/js/utils/format.js';

const filters = { sectionId: '', sessionId: '', status: '', q: '', page: 1 };

const fetchAssignments = () => feeAdminApi.assignments({
  sectionId: filters.sectionId || undefined, sessionId: filters.sessionId || undefined,
  status: filters.status || undefined, q: filters.q.trim() || undefined, page: filters.page, limit: 25
});

function assignStructure({ structures, sections }, done) {
  if (!structures.length) return toast('Create a fee structure first.', 'error');
  openForm({
    title: 'Assign fee structure', submit: 'Assign',
    fields: [
      {
        name: 'structureId', type: 'select', label: 'Fee structure', required: true,
        options: structures.map(s => ({ value: s._id, label: `${s.course}${s.specialization ? ` ${s.specialization}` : ''} · ${s.academicSession?.name} · Sem ${s.semesterNumber} · ${formatMoney(s.totalPaise)}` }))
      },
      {
        name: 'sectionId', type: 'select', label: 'Section', required: true,
        options: sections.map(s => ({ value: s._id, label: `${s.name} · ${s.sem} (${s.studentCount} students)` })),
        hint: 'Every active student in the section receives this fee. Students who already have a fee for that session and semester are skipped, never overwritten.'
      }
    ],
    async onSubmit(v) {
      const result = await feeAdminApi.assign(v);
      toast(`Assigned to ${result.created} student(s)${result.skipped ? `, ${result.skipped} already had it` : ''}.`, 'success');
      done();
    }
  });
}

function adjust(a, done) {
  openForm({
    title: `Adjust fee — ${a.student?.rollNo}`, submit: 'Apply',
    intro: `Currently payable ${formatMoney(a.totalPayablePaise)}, paid ${formatMoney(a.paidPaise)}. Adjustments are recorded permanently and cannot be deleted.`,
    fields: [
      { name: 'kind', type: 'select', label: 'Type', required: true, options: [{ value: 'concession', label: 'Concession / scholarship (reduces fee)' }, { value: 'charge', label: 'Additional charge (increases fee)' }] },
      { name: 'label', label: 'Description', required: true, placeholder: 'e.g. Merit scholarship', maxlength: 120 },
      { name: 'amount', label: 'Amount (₹)', required: true, placeholder: '0.00' }
    ],
    async onSubmit(v) {
      const amountPaise = parseRupees(v.amount);
      if (!amountPaise) throw new Error('Enter a valid amount.');
      await feeAdminApi.adjust(a._id, { kind: v.kind, label: v.label, amountPaise });
      toast('Fee adjusted.', 'success');
      done();
    }
  });
}

function FeeAssignments({ data }) {
  const { sections, sessions, summary } = data;
  const [f, change] = useFilters(filters);
  const [list, reload] = useList(data.list, fetchAssignments, [f.sectionId, f.sessionId, f.status, f.q, f.page]);
  const exportCsv = () => feeAdminApi.exportOutstanding({ sectionId: f.sectionId || undefined, sessionId: f.sessionId || undefined }).catch(err => toast(err.message, 'error'));
  const select = (key, label, all, options) => (
    <select aria-label={label} value={f[key]} onChange={e => change({ [key]: e.target.value })}>
      <option value="">{all}</option>
      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select>
  );

  return (
    <>
      <PageHeader title="Fee Assignments" subtitle="Assign a fee structure to a section, then track what each student owes."
        actions={
          <>
            <button type="button" className="btn btn-outline" id="exportOut" onClick={exportCsv}>Export outstanding (CSV)</button>
            <button type="button" className="btn btn-primary" id="assignBtn" onClick={() => assignStructure(data, reload)}>Assign fee structure</button>
          </>
        } />
      <StatCards items={[
        { label: 'Total payable', value: formatMoney(summary.payablePaise) },
        { label: 'Collected', value: formatMoney(summary.collectedPaise), tone: 'green' },
        { label: 'Outstanding', value: formatMoney(summary.outstandingPaise), tone: summary.outstandingPaise ? 'red' : '' }
      ]} />
      <div className="toolbar">
        <input type="search" id="fq" placeholder="Roll number" aria-label="Search by roll number" style={{ width: 160 }} value={f.q} onChange={e => change({ q: e.target.value })} />
        {select('sectionId', 'Section', 'All sections', sections.map(s => [s._id, `${s.name} · ${s.sem}`]))}
        {select('sessionId', 'Academic session', 'All sessions', sessions.map(s => [s._id, s.name]))}
        {select('status', 'Status', 'Any status', ['unpaid', 'partial', 'paid'].map(v => [v, cap(v)]))}
      </div>
      <DataTable empty="No fee assignments match." rows={list.rows} columns={[
        { label: 'Roll No', render: a => <span className="roll">{a.student?.rollNo}</span> },
        { label: 'Student', render: a => <span className="cell-strong">{a.student?.user?.name}</span> },
        { label: 'Session', render: a => a.academicSession?.name },
        { label: 'Sem', render: a => a.semesterNumber },
        { label: 'Payable', cls: 'right', render: a => formatMoney(a.totalPayablePaise) },
        { label: 'Paid', cls: 'right', render: a => formatMoney(a.paidPaise) },
        { label: 'Outstanding', cls: 'right', render: a => formatMoney(a.outstandingPaise) },
        { label: 'Status', render: a => <><StatusBadge status={a.status} /> {a.overdue && <span className="badge badge-red">Overdue</span>}</> },
        { label: '', cls: 'right', render: a => <button type="button" className="btn btn-outline btn-sm" onClick={() => adjust(a, reload)}>Adjust</button> }
      ]} />
      <Pager meta={list.meta} onPage={number => change({ page: number })} />
    </>
  );
}

async function load() {
  const [sections, sessions, structures, summary, list] = await Promise.all([
    adminApi.sections(), adminApi.academicSessions(), feeAdminApi.structures(), feeAdminApi.summary(), fetchAssignments()
  ]);
  return { sections, sessions, structures, summary, list };
}

export default page(load, FeeAssignments);
