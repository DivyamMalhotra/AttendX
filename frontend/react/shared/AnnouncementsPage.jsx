import { useEffect } from 'react';
import { page } from '../lib/page.jsx';
import { noticeApi } from '../../public/js/api/phase2.js';
import { PageHeader, Badge, EmptyCard } from '../components/ui.jsx';
import { act } from '../../public/js/components/kit.js';
import { formatDateTime } from '../../public/js/utils/format.js';

const TONE = { urgent: 'red', high: 'amber', normal: 'blue', low: 'gray' };

/** What the college has addressed to the signed-in person. */
function Announcements({ data: items, refresh, ctx }) {
  const unread = items.filter(a => !a.read).length;

  // Opening the page counts as reading what is on screen: the server is told at once and the menu badge clears.
  // The "New" marks stay on the cards you are looking at, so you can still see what was new.
  useEffect(() => {
    const fresh = items.filter(a => !a.read);
    if (!fresh.length) { ctx.shell?.setBadge('announcements', 0); return; }
    Promise.all(fresh.map(a => noticeApi.read(a.id).catch(() => {}))).then(() => ctx.shell?.setBadge('announcements', 0));
  }, [items]);

  return (
    <>
      <PageHeader title="Announcements" subtitle={unread ? `${unread} unread` : 'You are up to date'} />
      {!items.length && <EmptyCard>No announcements.</EmptyCard>}
      {items.map(a => (
        <article key={a.id} className="card card-pad" style={{ marginBottom: 12, borderLeft: a.read ? undefined : '4px solid var(--blue)' }}>
          <div className="flex-between wrap">
            <h2 style={{ margin: 0, fontSize: 17 }}>{a.title}</h2>
            <span className="flex gap-8"><Badge tone={TONE[a.priority] || 'blue'}>{a.priority}</Badge>{!a.read && <Badge tone="blue">New</Badge>}</span>
          </div>
          <div className="small faint">{formatDateTime(a.publishedAt)}{a.edited ? ' · edited' : ''}</div>
          <div style={{ whiteSpace: 'pre-wrap', marginTop: 10 }}>{a.body}</div>
          {a.attachments.length > 0 && (
            <div className="flex gap-8 wrap mt-12">
              {a.attachments.map(f => <button key={f.index} type="button" className="btn btn-outline btn-sm" onClick={() => act(() => noticeApi.attachment('announcement', a.id, f.index, f.name))}>{f.name}</button>)}
            </div>
          )}
          {!a.read && <div className="mt-12"><button type="button" className="btn btn-ghost btn-sm" onClick={() => act(() => noticeApi.read(a.id), { after: refresh })}>Mark as read</button></div>}
        </article>
      ))}
    </>
  );
}

async function load({ ctx, refresh }) {
  const items = await noticeApi.feed();
  ctx.live.on('notification', refresh);
  return items;
}

export default page(load, Announcements);
