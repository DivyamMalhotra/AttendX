// Writing and publishing notices (the reading screen is in shared/AnnouncementsPage.jsx).
import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { openReactModal } from '../lib/modal.jsx';
import { can } from '../lib/hooks.js';
import { noticeApi } from '../../public/js/api/phase2.js';
import { PageHeader, DataTable, Badge, StatusPill } from '../components/ui.jsx';
import { confirmThen } from '../../public/js/components/kit.js';
import { toast } from '../../public/js/components/toast.js';
import { formatDateTime } from '../../public/js/utils/format.js';

const ROLES = [['student', 'Students'], ['teacher', 'Teachers'], ['hod', 'HODs'], ['accounts_clerk', 'Accounts Clerks'], ['exam_cell', 'Exam Cell'], ['parent', 'Parents']];

function newAnnouncement(done) {
  openForm({
    title: 'New announcement', wide: true,
    fields: [
      { name: 'title', label: 'Title', required: true, maxlength: 160 },
      { name: 'body', type: 'textarea', label: 'Message', required: true, rows: 6, max: 10000 },
      { name: 'priority', type: 'select', label: 'Priority', options: ['normal', 'high', 'urgent', 'low'].map(v => ({ value: v, label: v })) },
      { name: 'everyone', type: 'checkbox', label: 'Send to everyone in the college', value: true },
      ...ROLES.map(([key, label]) => ({ name: `role_${key}`, type: 'checkbox', label: `Only ${label.toLowerCase()} (when "everyone" is unticked)` })),
      { name: 'notifyEmail', type: 'checkbox', label: 'Also send by email (urgent notices are always emailed)' },
      { name: 'publishNow', type: 'checkbox', label: 'Publish immediately', value: true },
      { name: 'file', type: 'file', label: 'Attachment', accept: '.pdf,.png,.jpg,.jpeg,.docx,.pptx,.xlsx,.txt' }
    ],
    async onSubmit(v) {
      const roles = ROLES.map(([key]) => key).filter(key => v[`role_${key}`]);
      if (!v.everyone && !roles.length) throw new Error('Choose who should receive it.');
      const form = new FormData();                      // a FormData body can carry the attached file
      form.append('title', v.title);
      form.append('body', v.body);
      form.append('priority', v.priority);
      form.append('audience', JSON.stringify(v.everyone ? { all: true } : { roles }));
      form.append('notifyEmail', String(v.notifyEmail));
      form.append('publishNow', String(v.publishNow));
      if (v.file) form.append('files', v.file, v.file.name);
      await noticeApi.create(form);
      done();
    }
  });
}

async function readers(id) {
  try {
    const stats = await noticeApi.stats(id);
    openReactModal(
      <>
        <p>{stats.read} of {stats.recipients} have read it.</p>
        {stats.unreadNames.length > 0 && <div className="small muted">Not yet read: {stats.unreadNames.map(u => u.name).join(', ')}</div>}
      </>,
      { title: 'Readers', footer: false });
  } catch (err) { toast(err.message, 'error'); }
}

const audienceText = a => (a.audience?.all
  ? 'Everyone'
  : [...(a.audience?.roles || []), ...(a.audience?.semesters || []).map(s => `Sem ${s}`)].join(', ') || 'Selected groups');

const priorityTone = p => (p === 'urgent' ? 'red' : p === 'high' ? 'amber' : 'gray');

function Announcements({ data: notices, ctx, refresh }) {
  const publisher = can(ctx, 'announcements.publish');
  const publish = id => confirmThen({ title: 'Publish', message: 'Recipients will be notified.', confirmText: 'Publish', run: () => noticeApi.publish(id), success: 'Published.', after: refresh });
  const withdraw = id => confirmThen({ title: 'Withdraw', message: "It disappears from everyone's feed.", confirmText: 'Withdraw', danger: true, run: () => noticeApi.withdraw(id), success: 'Withdrawn.', after: refresh });
  return (
    <>
      <PageHeader title="Announcements" subtitle="Circulars and notices for students and staff."
        actions={publisher && <button type="button" className="btn btn-primary" onClick={() => newAnnouncement(refresh)}>New announcement</button>} />
      <DataTable empty="No announcements yet." rows={notices} columns={[
        { label: 'Title', render: a => <><span className="cell-strong">{a.title}</span><div className="small muted">{audienceText(a)}</div></> },
        { label: 'Priority', render: a => <Badge tone={priorityTone(a.priority)}>{a.priority}</Badge> },
        { label: 'Status', render: a => <StatusPill status={a.expired ? 'closed' : a.status} /> },
        { label: 'Published', render: a => formatDateTime(a.publishedAt) },
        {
          label: '', cls: 'right',
          render: a => (
            <>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => readers(a._id)}>Readers</button>
              {publisher && a.status === 'draft' && <> <button type="button" className="btn btn-primary btn-sm" onClick={() => publish(a._id)}>Publish</button></>}
              {publisher && a.status === 'published' && <> <button type="button" className="btn btn-ghost btn-sm" onClick={() => withdraw(a._id)}>Withdraw</button></>}
            </>
          )
        }
      ]} />
    </>
  );
}

export default page(() => noticeApi.manage(), Announcements);
