// One helpdesk ticket as a conversation. The student and the staff member both use this screen.
import { useState } from 'react';
import { page } from '../lib/page.jsx';
import { useLive } from '../lib/hooks.js';
import { PageHeader, Badge, Card } from '../components/ui.jsx';
import { toast } from '../../public/js/components/toast.js';
import { confirmDialog } from '../../public/js/components/modal.js';
import { formatDateTime, cap } from '../../public/js/utils/format.js';

export const TICKET_TONE = { open: 'blue', in_progress: 'amber', resolved: 'green', closed: 'gray' };
export const TICKET_LABEL = { open: 'Open', in_progress: 'In progress', resolved: 'Resolved', closed: 'Closed' };

function Thread({ first, ctx, params, side, back }) {
  const [ticket, setTicket] = useState(first);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const mine = side.role === 'student';

  const reload = () => side.detail(params.id).then(setTicket).catch(() => {});
  useLive(ctx, 'ticket.updated', reload);

  async function run(action, done) {
    setBusy(true);
    try { setTicket(await action()); if (done) done(); } catch (err) { toast(err.message, 'error'); } finally { setBusy(false); }
  }
  const send = e => {
    e.preventDefault();
    if (!text.trim()) return;
    run(() => side.reply(params.id, text.trim()), () => setText(''));
  };
  async function closeIt() {
    if (await confirmDialog({ title: 'Close this ticket', message: 'You will not be able to reply after closing it.', confirmText: 'Close ticket' })) run(() => side.close(params.id));
  }
  const closed = ticket.status === 'closed';

  return (
    <>
      <PageHeader title={`#${ticket.number} · ${ticket.subject}`}
        subtitle={<>{cap(ticket.category)} · {ticket.student ? `${ticket.student} (${ticket.rollNo}) · ` : ''}<Badge tone={TICKET_TONE[ticket.status]}>{TICKET_LABEL[ticket.status]}</Badge></>}
        actions={<>
          <a className="btn btn-outline" href={back}>Back</a>
          {mine && !closed && <button type="button" className="btn btn-outline" disabled={busy} onClick={closeIt}>Close ticket</button>}
          {!mine && !closed && ['in_progress', 'resolved'].filter(s => s !== ticket.status).map(s => (
            <button key={s} type="button" className="btn btn-outline" disabled={busy} onClick={() => run(() => side.setStatus(params.id, s))}>
              {s === 'resolved' ? 'Mark resolved' : 'Mark in progress'}
            </button>
          ))}
        </>} />
      <Card title="Conversation">
        <div id="thread">
          {ticket.messages.map((m, i) => (
            <div key={i} style={{ marginBottom: 14, display: 'flex', flexDirection: 'column', alignItems: (m.from === 'student') === mine ? 'flex-end' : 'flex-start' }}>
              <div className="small muted">{m.from === 'student' ? (mine ? 'You' : m.author) : `${m.author} (staff)`} · {formatDateTime(m.at)}</div>
              <div style={{ background: (m.from === 'student') === mine ? 'var(--sage-2)' : 'var(--surface-2, #f4f4f0)', padding: '8px 12px', borderRadius: 10, maxWidth: 560, whiteSpace: 'pre-wrap' }}>{m.body}</div>
            </div>
          ))}
        </div>
        {closed ? <p className="muted small">This ticket is closed.{mine && ' Raise a new ticket if you need more help.'}</p> : (
          <form onSubmit={send}>
            <div className="field"><label htmlFor="reply">Your reply</label>
              <textarea id="reply" rows={3} maxLength={2000} value={text} onChange={e => setText(e.target.value)} placeholder="Write a message" /></div>
            <button type="submit" className="btn btn-primary" id="sendReply" disabled={busy || !text.trim()}>Send</button>
          </form>
        )}
      </Card>
    </>
  );
}

/** side = { role, detail(id), reply(id, text), close?(id), setStatus?(id, status) } */
export const ticketPage = (side, back) => page(({ params }) => side.detail(params.id), ({ data, ctx, params }) => <Thread first={data} ctx={ctx} params={params} side={side} back={back} />);
