import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { can } from '../lib/hooks.js';
import { timetableApi } from '../../public/js/api/phase2.js';
import { adminApi } from '../../public/js/api/endpoints.js';
import { PageHeader, DataTable, StatusPill, Badge } from '../components/ui.jsx';
import { act, confirmThen } from '../../public/js/components/kit.js';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function newTimetable(sections, sessions) {
  openForm({
    title: 'New timetable (draft)', intro: 'If the class already has a timetable, its entries are copied into the new draft.',
    fields: [
      { name: 'sectionId', type: 'select', label: 'Class', options: sections.map(s => ({ value: s._id, label: `${s.name} · ${s.sem}` })) },
      { name: 'academicSessionId', type: 'select', label: 'Academic session', options: sessions.map(s => ({ value: s._id, label: s.name })) },
      { name: 'effectiveFrom', type: 'date', label: 'Effective from', required: true }
    ],
    async onSubmit(v) {
      const created = await timetableApi.create({ ...v, copyFromLatest: true });
      location.hash = `#timetable/${created._id}`;
    }
  });
}

function addClass(id, section, teachers, done) {
  openForm({
    title: 'Add a class', intro: 'A clash with another class of the same teacher, room or section is refused unless you give an override reason.',
    fields: [
      { name: 'subjectId', type: 'select', label: 'Subject', options: (section?.subjects || []).map(s => ({ value: s._id, label: s.name })) },
      { name: 'teacherId', type: 'select', label: 'Teacher', options: [{ value: '', label: "Subject's teacher" }, ...teachers.map(t => ({ value: t.id, label: t.name }))] },
      { name: 'dayOfWeek', type: 'select', label: 'Day', half: true, options: DAYS.map((d, i) => ({ value: i + 1, label: d })) },
      { name: 'room', label: 'Room', half: true },
      { name: 'startTime', type: 'time', label: 'Start', half: true, required: true },
      { name: 'endTime', type: 'time', label: 'End', half: true, required: true },
      { name: 'overrideReason', label: 'Override reason (only to accept a clash)' }
    ],
    async onSubmit({ teacherId, room, overrideReason, ...v }) {
      await timetableApi.addEntry(id, {
        ...v, dayOfWeek: Number(v.dayOfWeek), room: room || undefined,
        ...(teacherId ? { teacherId } : {}), ...(overrideReason ? { overrideReason } : {})
      });
      done();
    }
  });
}

function List({ data, ctx }) {
  const { rows, sections, sessions } = data;
  const manage = can(ctx, 'timetable.manage');
  return (
    <>
      <PageHeader title="Timetables" subtitle="Each change is a new version; approved versions generate the daily classes."
        actions={manage && <button type="button" className="btn btn-primary" onClick={() => newTimetable(sections, sessions)}>New timetable</button>} />
      <DataTable empty="No timetables yet." rows={rows} columns={[
        { label: 'Class', render: t => (t.section ? `${t.section.name} · ${t.section.sem}` : '') },
        { label: 'Session', render: t => t.academicSession?.name },
        { label: 'Version', render: t => `v${t.version}` },
        { label: 'Effective', render: t => `${t.effectiveFrom}${t.effectiveTo ? ` → ${t.effectiveTo}` : ''}` },
        { label: 'Status', render: t => (t.status === 'archived' ? <Badge tone="gray">Archived</Badge> : <StatusPill status={t.status} />) },
        { label: '', cls: 'right', render: t => <a className="btn btn-outline btn-sm" href={`#timetable/${t._id}`}>{t.status === 'draft' && manage ? 'Edit' : 'View'}</a> }
      ]} />
    </>
  );
}

function Detail({ data, ctx, refresh }) {
  const { timetable: t, entries, section, teachers, id } = data;
  const draft = t.status === 'draft' && can(ctx, 'timetable.manage');
  const approve = () => confirmThen({
    title: 'Approve timetable', message: 'It replaces the current version from its start date and classes are generated.', confirmText: 'Approve',
    run: () => timetableApi.approve(id), success: 'Approved.', after: refresh
  });
  return (
    <>
      <a className="back-link" href="#timetable">&larr; Timetables</a>
      <PageHeader title={`${section?.name || 'Timetable'} — version ${t.version}`} subtitle={`${t.status} · effective from ${t.effectiveFrom}`}
        actions={draft && (
          <>
            <button type="button" className="btn btn-outline" onClick={() => addClass(id, section, teachers, refresh)}>Add class</button>
            <button type="button" className="btn btn-primary" onClick={approve}>Approve</button>
          </>
        )} />
      {t.status === 'draft' && (
        <div className="notice notice-warning" role="status">
          <div><div className="notice-title">This is a draft</div>Teachers and students will not see these classes, and no daily classes are created, until you press <b>Approve</b>.</div>
        </div>
      )}
      <DataTable empty="No classes yet." rows={entries} columns={[
        { label: 'Day', render: e => DAYS[e.dayOfWeek - 1] },
        { label: 'Time', render: e => `${e.startTime}–${e.endTime}` },
        { label: 'Subject', render: e => e.subject?.name },
        { label: 'Teacher', render: e => e.teacher?.name },
        { label: 'Room', render: e => e.room || '' },
        { label: '', cls: 'right', render: e => draft && <button type="button" className="btn btn-ghost btn-sm" onClick={() => act(() => timetableApi.removeEntry(id, e._id), { after: refresh })}>Remove</button> }
      ]} />
    </>
  );
}

async function load({ params }) {
  if (!params.id) {
    const [rows, sections, sessions] = await Promise.all([timetableApi.list(), adminApi.sections(), adminApi.academicSessions()]);
    return { rows, sections, sessions };
  }
  const [detail, sections, teachers] = await Promise.all([timetableApi.detail(params.id), adminApi.sections(), adminApi.teachers()]);
  return { ...detail, id: params.id, teachers, section: sections.find(s => s._id === String(detail.timetable.section)) };
}

const Timetables = props => (props.data.rows ? <List {...props} /> : <Detail {...props} />);

export default page(load, Timetables);
