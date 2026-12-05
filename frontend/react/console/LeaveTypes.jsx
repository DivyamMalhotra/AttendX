import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { leaveTypesApi } from '../../public/js/api/phase2.js';
import { PageHeader, DataTable, Badge } from '../components/ui.jsx';

function editType(type, done) {
  openForm({
    title: type ? `Edit ${type.name}` : 'Add leave type',
    fields: [
      ...(type ? [] : [{ name: 'key', label: 'Key (letters, digits, _)', required: true }]),
      { name: 'name', label: 'Name', required: true, value: type?.name },
      { name: 'description', label: 'Description', value: type?.description },
      { name: 'exemptsAttendance', type: 'checkbox', label: 'Approved leave of this type does not count against attendance', value: type?.exemptsAttendance },
      { name: 'requiresDocument', type: 'checkbox', label: 'A supporting document is required', value: type?.requiresDocument },
      { name: 'sensitive', type: 'checkbox', label: 'Sensitive (only designated reviewers see reasons and documents)', value: type?.sensitive },
      { name: 'maxDaysPerRequest', type: 'number', label: 'Longest request (days, 1–31)', value: type?.maxDaysPerRequest, min: 1, max: 31 },
      { name: 'active', type: 'checkbox', label: 'Available to students', value: type ? type.active : true }
    ],
    async onSubmit({ maxDaysPerRequest, description, ...v }) {
      const body = { ...v, description: description || undefined, ...(maxDaysPerRequest ? { maxDaysPerRequest: Number(maxDaysPerRequest) } : {}) };
      if (type) await leaveTypesApi.update(type._id, body);
      else await leaveTypesApi.create(body);
      done();
    }
  });
}

const LeaveTypes = ({ data: types, refresh }) => (
  <>
    <PageHeader title="Leave types" subtitle="Decide what each kind of leave does to attendance."
      actions={<button type="button" className="btn btn-primary" onClick={() => editType(null, refresh)}>Add leave type</button>} />
    <DataTable rows={types} columns={[
      { label: 'Type', render: t => <><span className="cell-strong">{t.name}</span><div className="small muted">{t.description}</div></> },
      { label: 'Attendance', render: t => (t.exemptsAttendance ? <Badge tone="green">Not counted against</Badge> : <Badge tone="gray">No effect</Badge>) },
      { label: 'Rules', render: t => <>{t.requiresDocument && <Badge tone="blue">document</Badge>} {t.sensitive && <Badge tone="red">sensitive</Badge>}</> },
      { label: 'Status', render: t => <Badge tone={t.active ? 'green' : 'gray'}>{t.active ? 'Active' : 'Off'}</Badge> },
      { label: '', cls: 'right', render: t => <button type="button" className="btn btn-outline btn-sm" onClick={() => editType(t, refresh)}>Edit</button> }
    ]} />
    <p className="small muted">Changing a type only affects new approvals; leave already approved keeps the rule it was approved under.</p>
  </>
);

export default page(() => leaveTypesApi.list(), LeaveTypes);
