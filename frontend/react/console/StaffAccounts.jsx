import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { accessApi } from '../../public/js/api/phase2.js';
import { adminApi } from '../../public/js/api/endpoints.js';
import { PageHeader, DataTable, Badge, Tabs, Loader } from '../components/ui.jsx';
import { act } from '../../public/js/components/kit.js';

const ROLE_TITLE = { hod: 'HOD', accounts_clerk: 'Accounts Clerk', exam_cell: 'Exam Cell', teacher: 'Teacher' };
const STAFF_ROLES = ['hod', 'accounts_clerk', 'exam_cell'].map(value => ({ value, label: ROLE_TITLE[value] }));
const departmentOptions = departments => [{ value: '', label: 'None' }, ...departments.map(d => ({ value: d._id, label: `${d.name} (${d.code})` }))];

function addStaff(departments, done) {
  openForm({
    title: 'Add staff member', intro: 'The temporary password must be changed at first sign-in.',
    fields: [
      { name: 'name', label: 'Full name', required: true },
      { name: 'email', type: 'email', label: 'Email (sign-in)', required: true },
      { name: 'password', type: 'password', label: 'Temporary password', required: true },
      { name: 'role', type: 'select', label: 'Role', required: true, options: STAFF_ROLES },
      { name: 'deptId', type: 'select', label: 'Department (for a HOD)', options: departmentOptions(departments) }
    ],
    async onSubmit({ deptId, ...v }) {
      await accessApi.createStaff({ ...v, departmentIds: v.role === 'hod' && deptId ? [deptId] : [] });
      done();
    }
  });
}

function changeStaff(s, departments, done) {
  openForm({
    title: `Change ${s.name}`,
    fields: [
      ...(s.role === 'hod' ? [{ name: 'deptId', type: 'select', label: 'Department', options: departmentOptions(departments), value: s.departments?.[0]?._id || '' }] : []),
      { name: 'active', type: 'checkbox', label: 'Active', value: s.active }
    ],
    async onSubmit(v) {
      await accessApi.updateStaff(s.id, { active: v.active, ...(s.role === 'hod' ? { departmentIds: v.deptId ? [v.deptId] : [] } : {}) });
      done();
    }
  });
}

function Staff() {
  return (
    <Loader load={() => Promise.all([accessApi.staff(), accessApi.departments()])}>
      {([staff, departments], reload) => (
        <>
          <div className="toolbar"><button type="button" className="btn btn-primary" onClick={() => addStaff(departments, reload)}>Add staff member</button></div>
          <DataTable empty="No staff accounts." rows={staff} columns={[
            { label: 'Name', render: s => <><span className="cell-strong">{s.name}</span><div className="small muted">{s.email}</div></> },
            { label: 'Role', render: s => <Badge tone="blue">{ROLE_TITLE[s.role] || s.role}</Badge> },
            { label: 'Departments', render: s => (s.role === 'hod' ? ((s.departments || []).map(d => d.code).join(', ') || 'None assigned: sees nothing') : '—') },
            { label: 'Status', render: s => <Badge tone={s.active ? 'green' : 'gray'}>{s.active ? 'Active' : 'Inactive'}</Badge> },
            { label: '', cls: 'right', render: s => <button type="button" className="btn btn-outline btn-sm" onClick={() => changeStaff(s, departments, reload)}>Change</button> }
          ]} />
        </>
      )}
    </Loader>
  );
}

function addDepartment(done) {
  openForm({
    title: 'Add department',
    fields: [{ name: 'name', label: 'Name', required: true }, { name: 'code', label: 'Short code (e.g. CSE)', required: true }],
    async onSubmit(v) { await accessApi.createDepartment(v); done(); }
  });
}

function Departments() {
  return (
    <Loader load={() => Promise.all([accessApi.departments(), adminApi.sections()])}>
      {([departments, sections], reload) => (
        <>
          <div className="toolbar"><button type="button" className="btn btn-primary" onClick={() => addDepartment(reload)}>Add department</button></div>
          <DataTable empty="No departments yet." rows={departments} columns={[
            { label: 'Department', render: d => <><span className="cell-strong">{d.name}</span> <span className="faint">{d.code}</span></> },
            { label: 'Head', render: d => d.head?.name || '—' },
            { label: 'Sections', cls: 'right', render: d => d.sectionCount }
          ]} />
          <h3 className="card-section-label mt-24">Section → department</h3>
          <DataTable rows={sections} columns={[
            { label: 'Section', render: s => `${s.name} · ${s.sem}` },
            {
              label: 'Department',
              render: s => (
                <select aria-label={`Department of ${s.name}`} defaultValue={String(s.department?._id || s.department || '')}
                  onChange={e => act(() => accessApi.setSectionDepartment(s._id, e.target.value || null), { success: 'Saved.' })}>
                  <option value="">None</option>
                  {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
                </select>
              )
            }
          ]} />
        </>
      )}
    </Loader>
  );
}

const StaffAccounts = () => (
  <>
    <PageHeader title="Staff accounts" subtitle="Create HOD, Accounts Clerk and Exam Cell accounts. A HOD only sees the departments assigned to them." />
    <Tabs items={[{ key: 'staff', label: 'Staff', render: () => <Staff /> }, { key: 'depts', label: 'Departments', render: () => <Departments /> }]} />
  </>
);

export default page(async () => null, StaffAccounts);
