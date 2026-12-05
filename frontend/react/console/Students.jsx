import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { useFilters, useList } from '../lib/hooks.js';
import { adminApi } from '../../public/js/api/endpoints.js';
import { PageHeader, DataTable, Badge, Empty, Pager, Icon } from '../components/ui.jsx';
import { toast } from '../../public/js/components/toast.js';
import { initials } from '../../public/js/utils/format.js';

const filters = { q: '', sectionId: '', includeInactive: false, page: 1, layout: 'table' };

const fetchStudents = () => adminApi.students({
  q: filters.q || undefined, sectionId: filters.sectionId || undefined,
  includeInactive: filters.includeInactive || undefined, page: filters.page, limit: 25
});

/** The command palette can hand over a roll number to search for. */
function takeHandoff() {
  const value = sessionStorage.getItem('attendx.q.students');
  if (!value) return;
  sessionStorage.removeItem('attendx.q.students');
  Object.assign(filters, { q: value, page: 1 });
}

const sectionOptions = sections => sections.map(s => ({ value: s._id, label: `${s.name} · ${s.sem}` }));

function addStudent(sections, done) {
  if (!sections.length) return toast('Create a section first.', 'error');
  openForm({
    title: 'Add student', submit: 'Add student',
    fields: [
      { name: 'rollNo', label: 'Roll number', required: true, placeholder: 'CSE2026001', maxlength: 40, half: true, hint: 'Letters, digits, "-" or "/". Case and spaces are ignored; must be unique.' },
      { name: 'name', label: 'Full name', required: true, maxlength: 120, half: true },
      { name: 'email', type: 'email', label: 'Email (sign-in)', required: true },
      { name: 'password', type: 'password', label: 'Temporary password', required: true, hint: 'The student must change it at first sign-in.' },
      { name: 'sectionId', type: 'select', label: 'Section', required: true, options: sectionOptions(sections), half: true },
      { name: 'phone', type: 'tel', label: 'Phone', maxlength: 20, half: true }
    ],
    async onSubmit(v) {
      await adminApi.createStudent({ ...v, phone: v.phone || undefined });
      toast('Student added.', 'success');
      done();
    }
  });
}

function editStudent(s, sections, done) {
  openForm({
    title: `Edit ${s.name}`, submit: 'Save changes', intro: 'Deactivating keeps all attendance, duty leave and fee records.',
    fields: [
      { name: 'rollNo', label: 'Roll number', required: true, value: s.rollNo, maxlength: 40, half: true, hint: 'Changing a roll number is recorded in the audit log.' },
      { name: 'name', label: 'Full name', required: true, value: s.name, maxlength: 120, half: true },
      { name: 'sectionId', type: 'select', label: 'Section', required: true, value: s.section?._id, options: sectionOptions(sections), half: true },
      { name: 'phone', type: 'tel', label: 'Phone', value: s.phone, maxlength: 20, half: true },
      { name: 'active', type: 'checkbox', label: 'Active (can sign in and appears in class lists)', value: s.active },
      { name: 'password', type: 'password', label: 'Reset password' }
    ],
    async onSubmit(v) {
      const { password, ...rest } = v;
      await adminApi.updateStudent(s.id, { ...rest, ...(password ? { password } : {}) });
      toast('Student updated.', 'success');
      done();
    }
  });
}

function Directory({ rows, onEdit }) {
  if (!rows.length) return <Empty>No students match.</Empty>;
  return (
    <div className="dir-grid">
      {rows.map(s => (
        <article className={`person ${s.active ? '' : 'faint'}`} key={s.id}>
          <span className="avatar" aria-hidden="true">{initials(s.name)}</span>
          <div>
            <div className="p-name">{s.name}</div>
            <div className="p-meta">{s.rollNo}{s.section ? ` · ${s.section.name}` : ''}</div>
            <div className="p-meta">{s.email}</div>
            <div className="p-actions">
              {!s.active && <Badge tone="gray">Inactive</Badge>}{' '}
              <button type="button" className="btn btn-outline btn-sm" onClick={() => onEdit(s)}>Edit</button>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

function Students({ data }) {
  const { sections } = data;
  const [f, change] = useFilters(filters);
  const [list, reload] = useList(data.list, fetchStudents, [f.q, f.sectionId, f.includeInactive, f.page]);
  const { rows, meta } = list;
  const edit = s => editStudent(s, sections, reload);
  const columns = [
    { label: 'Roll No', render: s => <span className="roll">{s.rollNo}</span> },
    { label: 'Name', render: s => <span className="cell-strong">{s.name}</span> },
    { label: 'Email', render: s => <span className="muted">{s.email}</span> },
    { label: 'Section', render: s => (s.section ? <span className="badge badge-gray">{s.section.name} · {s.section.sem}</span> : '—') },
    { label: 'Status', render: s => <Badge tone={s.active ? 'green' : 'gray'}>{s.active ? 'Active' : 'Inactive'}</Badge> },
    { label: '', cls: 'right', render: s => <button type="button" className="btn btn-outline btn-sm" onClick={() => edit(s)}>Edit</button> }
  ];
  const layoutButton = (value, label) => (
    <button type="button" className={f.layout === value ? 'on' : ''} aria-pressed={f.layout === value} onClick={() => change({ layout: value, page: f.page })}>{label}</button>
  );

  return (
    <>
      <PageHeader title="Students" subtitle={`${meta.total} ${f.includeInactive ? 'records' : 'enrolled'}`}
        actions={<button type="button" className="btn btn-primary" id="addStudent" onClick={() => addStudent(sections, reload)}><Icon name="plus" /> Add Student</button>} />
      <div className="toolbar">
        <input type="search" id="q" placeholder="Search name, email or roll no." aria-label="Search students" style={{ minWidth: 240 }} value={f.q} onChange={e => change({ q: e.target.value })} />
        <select id="sectionFilter" aria-label="Filter by section" value={f.sectionId} onChange={e => change({ sectionId: e.target.value })}>
          <option value="">All sections</option>
          {sectionOptions(sections).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <label className="check" style={{ margin: 0 }}><input type="checkbox" id="inactive" checked={f.includeInactive} onChange={e => change({ includeInactive: e.target.checked })} /> Show inactive</label>
        <div className="view-toggle" role="group" aria-label="Layout">{layoutButton('table', 'Table')}{layoutButton('grid', 'Directory')}</div>
      </div>
      {f.layout === 'grid' ? <Directory rows={rows} onEdit={edit} /> : <DataTable columns={columns} rows={rows} empty="No students match." />}
      <Pager meta={meta} onPage={number => change({ page: number })} />
    </>
  );
}

async function load() {
  takeHandoff();
  const [sections, list] = await Promise.all([adminApi.sections(), fetchStudents()]);
  return { sections, list };
}

export default page(load, Students);
