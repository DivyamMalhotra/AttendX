import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { mentorApi } from '../../public/js/api/phase2.js';
import { adminApi } from '../../public/js/api/endpoints.js';
import { PageHeader, DataTable, Tabs, Loader } from '../components/ui.jsx';
import { confirmThen } from '../../public/js/components/kit.js';
import { cap } from '../../public/js/utils/format.js';

/** Every student of a section. The server sends at most 100 at a time, so this reads page by page. */
async function studentsOf(sectionId) {
  const all = [];
  for (let number = 1; ; number += 1) {
    const { rows, meta } = await adminApi.students({ sectionId, page: number, limit: 100 });
    all.push(...rows);
    if (number >= (meta.pages || 1)) return all;
  }
}

async function assignMentor(done) {
  const [sections, teachers] = await Promise.all([adminApi.sections(), adminApi.teachers()]);
  openForm({
    title: 'Assign a mentor', intro: 'Every active student of the chosen section gets this mentor; any previous mentor is ended and kept in the history.',
    fields: [
      { name: 'sectionId', type: 'select', label: 'Section', options: sections.map(s => ({ value: s._id, label: `${s.name} · ${s.sem}` })) },
      { name: 'mentorId', type: 'select', label: 'Mentor', options: teachers.filter(t => t.active).map(t => ({ value: t.id, label: t.name })) }
    ],
    async onSubmit(v) {
      const rows = await studentsOf(v.sectionId);
      if (!rows.length) throw new Error('That section has no students.');
      await mentorApi.assign({ studentIds: rows.map(s => s.id), mentorId: v.mentorId });
      done();
    }
  });
}

function createParent(done) {
  openForm({
    title: 'Create parent account', intro: 'Record how the person was verified (for example, ID checked at the office). Access is limited to this one student.',
    fields: [
      { name: 'name', label: 'Parent name', required: true },
      { name: 'email', type: 'email', label: 'Email (sign-in)', required: true },
      { name: 'password', type: 'password', label: 'Temporary password', required: true },
      { name: 'rollNo', label: 'Student roll number', required: true },
      { name: 'relationship', type: 'select', label: 'Relationship', options: ['mother', 'father', 'guardian', 'other'].map(v => ({ value: v, label: cap(v) })) },
      { name: 'verificationNote', label: 'How was the relationship verified?', required: true }
    ],
    async onSubmit({ rollNo, ...v }) {
      const wanted = rollNo.replace(/\s+/g, '').toUpperCase();
      const { rows } = await adminApi.students({ q: rollNo, limit: 5 });
      const student = rows.find(s => s.rollNo === wanted);
      if (!student) throw new Error('No student with that roll number.');
      await mentorApi.createParent({ ...v, studentId: student.id });
      done();
    }
  });
}

const Mentors = () => (
  <Loader load={() => mentorApi.assignments()}>
    {(rows, reload) => (
      <>
        <div className="toolbar"><button type="button" className="btn btn-primary" onClick={() => assignMentor(reload)}>Assign a mentor to a class</button></div>
        <DataTable empty="No mentors assigned yet." rows={rows} columns={[
          {
            label: 'Student',
            render: a => <><span className="cell-strong">{a.student?.user?.name}</span><div className="small muted">{a.student?.rollNo} · {a.student?.section?.name}</div></>
          },
          { label: 'Mentor', render: a => a.mentor?.name },
          { label: 'Since', render: a => String(a.from).slice(0, 10) }
        ]} />
      </>
    )}
  </Loader>
);

const Parents = () => (
  <Loader load={() => mentorApi.parents({})}>
    {(rows, reload) => (
      <>
        <div className="toolbar"><button type="button" className="btn btn-primary" onClick={() => createParent(reload)}>Create parent account</button></div>
        <DataTable empty="No parent accounts." rows={rows} columns={[
          { label: 'Parent', render: l => <><span className="cell-strong">{l.parent?.name}</span><div className="small muted">{l.parent?.email}</div></> },
          { label: 'Student', render: l => <>{l.student?.user?.name}<div className="small muted">{l.student?.rollNo} · {cap(l.relationship)}</div></> },
          { label: 'Verified', render: l => String(l.verifiedAt).slice(0, 10) },
          {
            label: '', cls: 'right',
            render: l => (
              <button type="button" className="btn btn-outline btn-sm" onClick={() => confirmThen({
                title: 'Revoke access', message: 'The parent can no longer see this student.', confirmText: 'Revoke', run: () => mentorApi.revokeLink(l._id), after: reload
              })}>Revoke</button>
            )
          }
        ]} />
      </>
    )}
  </Loader>
);

const Mentoring = () => (
  <>
    <PageHeader title="Mentors & parents" subtitle="Each student has one active mentor. Parents get access to one verified child: published results and fees only." />
    <Tabs items={[{ key: 'mentors', label: 'Mentors', render: () => <Mentors /> }, { key: 'parents', label: 'Parents', render: () => <Parents /> }]} />
  </>
);

export default page(async () => null, Mentoring);
