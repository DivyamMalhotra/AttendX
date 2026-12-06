import { useEffect, useState } from 'react';
import { page } from '../lib/page.jsx';
import { useList, useLive } from '../lib/hooks.js';
import { helpdeskApi } from '../../public/js/api/phase2.js';
import { PageHeader, DataTable, Badge, Pager } from '../components/ui.jsx';
import { TICKET_TONE, TICKET_LABEL, ticketPage } from '../shared/TicketThread.jsx';
import { formatDateTime, cap } from '../../public/js/utils/format.js';

const TABS = [['', 'Active'], ['open', 'Open'], ['in_progress', 'In progress'], ['resolved', 'Resolved'], ['closed', 'Closed'], ['all', 'All']];
const PRIORITY = { high: 'red', normal: 'gray', low: 'gray' };

function Inbox({ data, ctx }) {
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [number, setNumber] = useState(1);
  const [state, reload] = useList(data, () => helpdeskApi.inbox({ status: status || undefined, q: q || undefined, page: number }), [status, q, number]);
  useLive(ctx, 'ticket.updated', reload);
  const { rows, meta } = state;
  useEffect(() => { ctx.shell.setBadge('helpdesk', meta.counts?.open || 0); }, [meta.counts?.open]);
  return (
    <>
      <PageHeader title="Helpdesk" subtitle="Questions and problems raised by students for your office. New tickets appear here as they arrive." />
      <div className="toolbar" role="tablist">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={status === key} className={`btn ${status === key ? 'btn-primary' : 'btn-outline'} btn-sm`}
            onClick={() => { setStatus(key); setNumber(1); }}>{label}{key && meta.counts?.[key] ? ` (${meta.counts[key]})` : ''}</button>
        ))}
        <input type="search" id="tq" placeholder="Search titles" aria-label="Search titles" value={q} onChange={e => { setQ(e.target.value); setNumber(1); }} />
      </div>
      <DataTable empty="No tickets here." rows={rows} columns={[
        { label: '#', render: t => t.number },
        { label: 'Title', render: t => <a href={`#helpdesk/${t.id}`} className="cell-strong">{t.subject}</a> },
        { label: 'Student', render: t => <>{t.student}<div className="small muted">{t.rollNo}</div></> },
        { label: 'Topic', render: t => cap(t.category) },
        { label: 'Priority', render: t => <Badge tone={PRIORITY[t.priority]}>{cap(t.priority)}</Badge> },
        { label: 'Status', render: t => <><Badge tone={TICKET_TONE[t.status]}>{TICKET_LABEL[t.status]}</Badge>{t.lastFromStudent && t.status !== 'closed' && <span className="badge badge-amber" style={{ marginLeft: 6 }}>Needs reply</span>}</> },
        { label: 'Updated', render: t => formatDateTime(t.updatedAt) }
      ]} />
      <Pager meta={meta} onPage={setNumber} />
    </>
  );
}

export default page(() => helpdeskApi.inbox({}), Inbox);

export const StaffTicket = ticketPage({ role: 'staff', detail: helpdeskApi.detail, reply: helpdeskApi.reply, setStatus: helpdeskApi.setStatus }, '#helpdesk');
