import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { adminApi } from '../../public/js/api/endpoints.js';
import { PageHeader, Empty, Icon } from '../components/ui.jsx';
import { confirmDialog } from '../../public/js/components/modal.js';
import { toast } from '../../public/js/components/toast.js';
import { initials, plural } from '../../public/js/utils/format.js';

function addTeacher(refresh) {
  openForm({
    title: 'Add teacher', submit: 'Add teacher',
    fields: [
      { name: 'name', label: 'Full name', required: true, placeholder: 'Dr. Jane Doe', maxlength: 120 },
      { name: 'email', type: 'email', label: 'Email', required: true, placeholder: 'j.doe@college.edu' },
      { name: 'password', type: 'password', label: 'Temporary password', required: true, hint: 'They must change this at first sign-in. At least 8 characters, letters and a number.' }
    ],
    async onSubmit(v) { await adminApi.createTeacher(v); toast('Teacher added.', 'success'); refresh(); }
  });
}

function manage(teacher, refresh) {
  openForm({
    title: `Manage ${teacher.name}`, submit: 'Save changes',
    fields: [
      { name: 'name', label: 'Full name', required: true, value: teacher.name, maxlength: 120 },
      { name: 'active', type: 'checkbox', label: 'Account active (can sign in)', value: teacher.active },
      { name: 'password', type: 'password', label: 'Reset password', hint: 'Leave blank to keep the current password. A new one must be changed at next sign-in.' }
    ],
    async onSubmit(v) {
      await adminApi.updateTeacher(teacher.id, { name: v.name, active: v.active, ...(v.password ? { password: v.password } : {}) });
      toast('Teacher updated.', 'success');
      refresh();
    }
  });
}

function assignSubject(teacherId, sections, refresh) {
  openForm({
    title: 'Assign subject', submit: 'Assign',
    fields: [
      { name: 'sectionId', type: 'select', label: 'Section', required: true, options: sections.map(s => ({ value: s._id, label: `${s.name} · ${s.sem}` })) },
      { name: 'name', label: 'Subject name', required: true, placeholder: 'e.g. Algorithms', maxlength: 100, hint: 'Creates the subject in that section and assigns it to this teacher.' },
      { name: 'code', label: 'Subject code', maxlength: 20 }
    ],
    async onSubmit(v) {
      await adminApi.createSubject(v.sectionId, { name: v.name, code: v.code || undefined, teacherId });
      toast('Subject assigned.', 'success');
      refresh();
    }
  });
}

async function unassign(subjectId, refresh) {
  const sure = await confirmDialog({ title: 'Unassign subject', message: 'Remove this teacher from the subject? The subject and its attendance history are kept.', confirmText: 'Unassign' });
  if (!sure) return;
  try { await adminApi.updateSubject(subjectId, { teacherId: null }); toast('Unassigned.', 'success'); refresh(); } catch (err) { toast(err.message, 'error'); }
}

function Teachers({ data, refresh }) {
  const [teachers, sections] = data;
  return (
    <>
      <PageHeader title="Teachers" subtitle={plural(teachers.length, 'faculty member')}
        actions={<button type="button" className="btn btn-primary" id="addTeacher" onClick={() => addTeacher(refresh)}><Icon name="plus" /> Add Teacher</button>} />
      <div className="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Assigned to</th><th></th></tr></thead>
          <tbody>
            {teachers.length ? teachers.map(t => (
              <tr key={t.id} className={t.active ? '' : 'faint'}>
                <td data-label="Name">
                  <div className="flex-center gap-10">
                    <div className="avatar" style={{ width: 28, height: 28, fontSize: 11 }}>{initials(t.name)}</div>
                    <span className="cell-strong">{t.name}</span>{!t.active && <span className="badge badge-gray">Inactive</span>}
                  </div>
                </td>
                <td data-label="Email" className="muted">{t.email}</td>
                <td data-label="Assigned to">
                  <div className="flex-center gap-8 wrap">
                    {t.subjects.map(s => (
                      <span className="badge badge-blue" key={s.id}>
                        {s.section ? `${s.section.name} — ` : ''}{s.name}{' '}
                        <button type="button" className="badge-btn btn-link" title="Unassign from this teacher" aria-label={`Unassign ${s.name}`} onClick={() => unassign(s.id, refresh)}>✕</button>
                      </span>
                    ))}
                    <button type="button" className="badge badge-gray badge-btn" style={{ border: 0 }} onClick={() => assignSubject(t.id, sections, refresh)}>+ Assign</button>
                  </div>
                </td>
                <td className="right"><button type="button" className="btn btn-outline btn-sm" onClick={() => manage(t, refresh)}>Manage</button></td>
              </tr>
            )) : <tr><td colSpan={4}><Empty>No teachers yet.</Empty></td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default page(() => Promise.all([adminApi.teachers(), adminApi.sections()]), Teachers);
