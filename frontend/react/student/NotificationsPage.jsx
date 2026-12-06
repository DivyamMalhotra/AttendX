import { page } from '../lib/page.jsx';
import { studentApi } from '../../public/js/api/endpoints.js';
import { PageHeader, Empty } from '../components/ui.jsx';
import { toast } from '../../public/js/components/toast.js';
import { formatDateTime } from '../../public/js/utils/format.js';

const TONE = { attendance_shortage: 'red', attendance_recovered: 'green', duty_leave: 'blue', payment: 'green', helpdesk: 'blue', placement: 'green' };
const LABEL = { attendance_shortage: 'Attendance', attendance_recovered: 'Attendance', duty_leave: 'Duty leave', payment: 'Payment', helpdesk: 'Helpdesk', placement: 'Placement' };

function Notifications({ data, refresh }) {
  const { rows, meta } = data;
  const run = action => action().then(refresh).catch(err => toast(err.message, 'error'));
  return (
    <>
      <PageHeader title="Notifications" subtitle={`${meta.unread} unread`}
        actions={meta.unread > 0 && <button type="button" className="btn btn-outline" id="readAll" onClick={() => run(() => studentApi.markAllRead())}>Mark all as read</button>} />
      <div className="card">
        {!rows.length && <Empty>You have no notifications.</Empty>}
        {rows.map(n => (
          <div className="list-row" key={n._id} style={n.read ? undefined : { background: 'var(--tint-2)' }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="flex gap-8 wrap">
                <span className={`badge badge-${TONE[n.type] || 'gray'}`}>{LABEL[n.type] || 'Update'}</span>
                {!n.read && <span className="badge badge-blue">New</span>}
              </div>
              <div className="strong mt-8">{n.title}</div>
              <div className="muted small">{n.message}</div>
              <div className="faint small mt-8">{formatDateTime(n.createdAt)}</div>
            </div>
            {!n.read && <button type="button" className="btn btn-ghost btn-sm" onClick={() => run(() => studentApi.markRead(n._id))}>Mark as read</button>}
          </div>
        ))}
      </div>
    </>
  );
}

async function load({ ctx }) {
  const data = await studentApi.notifications({ limit: 50 });
  ctx.shell.setBadge('notifications', data.meta.unread || 0);
  return data;
}

export default page(load, Notifications);
