import { page } from '../lib/page.jsx';
import { openFormModal } from '../lib/modal.jsx';
import { timetableApi, qrApi } from '../../public/js/api/phase2.js';
import { PageHeader, DataTable, StatusPill, EmptyCard } from '../components/ui.jsx';
import { openQrWindow } from './QrWindow.jsx';
import { readForm, requireFields } from '../../public/js/components/forms.js';
import { toast } from '../../public/js/components/toast.js';
import { formatDateLong, plural } from '../../public/js/utils/format.js';

function cancelClass(id, refresh) {
  openFormModal(
    <div className="field"><label htmlFor="cxReason">Reason (students are told)</label><input id="cxReason" name="reason" maxLength={200} /></div>,
    {
      title: 'Cancel this class', confirmText: 'Cancel class',
      async onConfirm(dialog, { showError }) {
        const missing = requireFields(dialog, ['reason']);
        if (missing) { showError(missing); return false; }
        await timetableApi.cancelClass(id, readForm(dialog).reason);
        refresh();
      }
    });
}

function explainClass(id, refresh) {
  openFormModal(
    <>
      <div className="field">
        <label htmlFor="exAction">What happened</label>
        <select id="exAction" name="action">
          <option value="explained">Explained (kept as is)</option>
          <option value="cancelled">Class was cancelled</option>
          <option value="completed_without_attendance">Held, attendance not recorded</option>
        </select>
      </div>
      <div className="field"><label htmlFor="exReason">Reason</label><textarea id="exReason" name="reason" rows={3} maxLength={2000} /></div>
    </>,
    {
      title: 'Explain a class without attendance', confirmText: 'Save',
      async onConfirm(dialog, { showError }) {
        const missing = requireFields(dialog, ['reason']);
        if (missing) { showError(missing); return false; }
        await timetableApi.resolve(id, readForm(dialog));
        refresh();
      }
    });
}

const showCode = (c, ctx) => openQrWindow(c, ctx).catch(err => toast(err.message, 'error'));

function Today({ data, ctx, refresh }) {
  const { classes, unmarked } = data;
  const columns = [
    { label: 'Time', render: c => (c.startTime ? `${c.startTime}–${c.endTime}` : c.slot) },
    {
      label: 'Class',
      render: c => (
        <>
          <span className="cell-strong">{c.subject?.name}</span>
          <div className="small muted">{c.section ? `${c.section.name} · ${c.section.sem}` : ''}{c.room ? ` · Room ${c.room}` : ''}</div>
        </>
      )
    },
    {
      label: 'Status',
      render: c => (
        <>
          <StatusPill status={c.status} />
          {c.status === 'submitted' && <span className="small muted"> {c.attendance.present}/{c.attendance.present + c.attendance.absent} present</span>}
        </>
      )
    },
    {
      label: '', cls: 'right',
      render: c => c.status !== 'cancelled' && (
        <>
          <a className="btn btn-primary btn-sm" href={`#session/new/${c.subject._id || c.subject.id}`}>Take attendance</a>{' '}
          <button type="button" className="btn btn-outline btn-sm" onClick={() => showCode(c, ctx)}>QR / code</button>{' '}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => cancelClass(c.id, refresh)}>Cancel class</button>
        </>
      )
    }
  ];

  return (
    <>
      <PageHeader title="Today" subtitle={formatDateLong()} />
      <section className="overview three" aria-label="Today at a glance">
        <div className="fig"><span className="fig-label">Classes today</span><span className="fig-value">{classes.length}</span><span className="fig-hint">{classes.filter(c => c.status === 'cancelled').length} cancelled</span></div>
        <div className="fig"><span className="fig-label">Attendance taken</span><span className="fig-value">{classes.filter(c => c.status === 'submitted').length}</span><span className="fig-hint">of {classes.filter(c => c.status !== 'cancelled').length} held today</span></div>
        <div className={`fig ${unmarked.length ? 'bad' : ''}`}><span className="fig-label">Past, not marked</span><span className="fig-value">{unmarked.length}</span><span className="fig-hint">{unmarked.length ? 'Mark or explain them' : 'All caught up'}</span></div>
      </section>
      {unmarked.length > 0 && (
        <div className="notice notice-warning" role="status">
          <div>
            <div className="notice-title">{plural(unmarked.length, 'class has', 'classes have')} no attendance</div>
            {unmarked.slice(0, 5).map(u => (
              <div className="small" key={u._id}>{u.date} · {u.subject?.name} <button type="button" className="btn-link" onClick={() => explainClass(u._id, refresh)}>Explain</button></div>
            ))}
          </div>
        </div>
      )}
      {classes.length ? <DataTable columns={columns} rows={classes} /> : <EmptyCard>You have no classes scheduled today.</EmptyCard>}
    </>
  );
}

async function load({ ctx, refresh }) {
  const [classes, unmarked] = await Promise.all([timetableApi.today(), timetableApi.unmarked().catch(() => [])]);
  ctx.live.on('notification', refresh);
  return { classes, unmarked };
}

export default page(load, Today);
