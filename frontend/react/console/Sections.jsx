import { useState } from 'react';
import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { adminApi } from '../../public/js/api/endpoints.js';
import { PageHeader, EmptyCard, Icon } from '../components/ui.jsx';
import { confirmDialog } from '../../public/js/components/modal.js';
import { toast } from '../../public/js/components/toast.js';
import { plural } from '../../public/js/utils/format.js';

const opened = new Set();   // remembers which panels are open after a refresh

const SELECT_STYLE = { padding: '5px 8px', border: '1px solid var(--border)', borderRadius: 7 };

function editSection(section, refresh) {
  openForm({
    title: section ? 'Edit section' : 'New section',
    submit: section ? 'Save' : 'Create',
    fields: [
      { name: 'name', label: 'Section name', required: true, value: section?.name, placeholder: 'e.g. CS-C', maxlength: 40, half: true },
      { name: 'semesterNumber', type: 'number', label: 'Semester no.', required: true, min: 1, max: 12, value: section?.semesterNumber, half: true },
      { name: 'course', label: 'Course', value: section?.course, placeholder: 'B.Tech', maxlength: 80, half: true },
      { name: 'specialization', label: 'Specialization', value: section?.specialization, placeholder: 'CSE', maxlength: 80, half: true,
        hint: 'Course and specialization are used to match fee structures to students.' }
    ],
    async onSubmit(v) {
      const body = { name: v.name, semesterNumber: Number(v.semesterNumber), course: v.course || undefined, specialization: v.specialization || undefined };
      if (section) await adminApi.updateSection(section._id, body);
      else await adminApi.createSection(body);
      toast(section ? 'Section updated.' : 'Section created.', 'success');
      refresh();
    }
  });
}

const TeacherOptions = ({ teachers, blank }) => (
  <>
    <option value="">{blank}</option>
    {teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
  </>
);

/** The opened part of a section: its mentor and its subjects. */
function SubjectPanel({ section: s, teachers, run }) {
  const [mentor, setMentor] = useState(s.mentor ? String(s.mentor._id) : '');
  const [subject, setSubject] = useState({ name: '', code: '', teacherId: '' });
  const type = part => setSubject(old => ({ ...old, ...part }));

  async function remove(id) {
    const sure = await confirmDialog({ title: 'Remove subject', message: 'Remove this subject? Subjects with attendance history cannot be removed.', confirmText: 'Remove', danger: true });
    if (sure) run(() => adminApi.deleteSubject(id), 'Subject removed.');
  }

  function add() {
    if (!subject.name.trim()) return toast('Enter a subject name.', 'error');
    run(() => adminApi.createSubject(s._id, { name: subject.name.trim(), code: subject.code.trim() || undefined, teacherId: subject.teacherId || null }), 'Subject added.');
  }

  return (
    <div className="subject-panel">
      <div className="flex-center gap-10 wrap" style={{ paddingBottom: 14, marginBottom: 14, borderBottom: '1px solid var(--border)' }}>
        <label className="small strong muted" htmlFor={`mentor_${s._id}`}>Mentor (reviews this section's duty leave):</label>
        <select id={`mentor_${s._id}`} style={{ ...SELECT_STYLE, maxWidth: 220 }} value={mentor} onChange={e => setMentor(e.target.value)}>
          <TeacherOptions teachers={teachers} blank="Not set" />
        </select>
        <button type="button" className="btn-link" onClick={() => run(() => adminApi.setMentor(s._id, mentor || null), 'Mentor updated.')}>Save</button>
      </div>
      {s.subjects.length ? s.subjects.map(sub => (
        <div className="subject-row" key={sub._id}>
          <span><span className="strong">{sub.name}</span> {sub.code && <span className="faint">· {sub.code}</span>}</span>
          <span className="flex-center gap-8">
            <select aria-label={`Teacher for ${sub.name}`} style={SELECT_STYLE} defaultValue={sub.teacher ? String(sub.teacher._id) : ''}
              onChange={e => run(() => adminApi.updateSubject(sub._id, { teacherId: e.target.value || null }), 'Teacher updated.')}>
              <TeacherOptions teachers={teachers} blank="Unassigned" />
            </select>
            <button type="button" className="btn-link danger" onClick={() => remove(sub._id)}>Remove</button>
          </span>
        </div>
      )) : <div className="faint small">No subjects added yet.</div>}
      <div className="add-subject-form">
        <input type="text" placeholder="Subject name" aria-label="Subject name" maxLength={100} value={subject.name} onChange={e => type({ name: e.target.value })} />
        <input type="text" placeholder="Code (optional)" aria-label="Subject code" maxLength={20} style={{ width: 130 }} value={subject.code} onChange={e => type({ code: e.target.value })} />
        <select aria-label="Teacher" value={subject.teacherId} onChange={e => type({ teacherId: e.target.value })}>
          <TeacherOptions teachers={teachers} blank="Unassigned" />
        </select>
        <button type="button" className="btn btn-outline btn-sm" onClick={add}>+ Add Subject</button>
      </div>
    </div>
  );
}

function SectionCard({ s, teachers, run, refresh }) {
  const [open, setOpen] = useState(opened.has(s._id));

  function toggle() {
    if (open) opened.delete(s._id); else opened.add(s._id);
    setOpen(!open);
  }

  async function remove() {
    const sure = await confirmDialog({ title: 'Delete section', message: 'Delete this section and its subjects? This cannot be undone.', confirmText: 'Delete', danger: true });
    if (sure) run(() => adminApi.deleteSection(s._id), 'Section deleted.');
  }

  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <div className="section-row-head">
        <div className="flex-center gap-12">
          <div className="class-icon"><Icon name="grid" /></div>
          <div>
            <div className="strong">{s.name} · {s.sem}</div>
            <div className="small muted">{s.studentCount} students · {s.subjects.length} subjects · Mentor: {s.mentor?.name || 'Not set'}{s.course ? ` · ${s.course}${s.specialization ? ` ${s.specialization}` : ''}` : ''}</div>
          </div>
        </div>
        <div className="flex gap-8">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => editSection(s, refresh)}>Edit</button>
          <button type="button" className="btn btn-outline btn-sm" disabled={s.studentCount > 0} title={s.studentCount ? 'Cannot delete: section has students' : undefined} onClick={remove}>Delete</button>
          <button type="button" className="btn-icon" aria-expanded={open} aria-label="Show subjects" onClick={toggle}><span className={`chev ${open ? 'open' : ''}`}><Icon name="chevron" /></span></button>
        </div>
      </div>
      {open && <SubjectPanel section={s} teachers={teachers} run={run} />}
    </div>
  );
}

function Sections({ data, refresh }) {
  const [sections, teachers] = data;
  const active = teachers.filter(t => t.active);

  async function run(action, message) {
    try { await action(); toast(message, 'success'); refresh(); } catch (err) { toast(err.message, 'error'); }
  }

  return (
    <>
      <PageHeader title="Sections" subtitle={plural(sections.length, 'section')}
        actions={<button type="button" className="btn btn-primary" id="newSection" onClick={() => editSection(null, refresh)}><Icon name="plus" /> New Section</button>} />
      {sections.length
        ? sections.map(s => <SectionCard key={s._id} s={s} teachers={active} run={run} refresh={refresh} />)
        : <EmptyCard>No sections yet. Create your first one.</EmptyCard>}
    </>
  );
}

export default page(() => Promise.all([adminApi.sections(), adminApi.teachers()]), Sections);
