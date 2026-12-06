import { useState } from 'react';
import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { useLive } from '../lib/hooks.js';
import { helpdeskApi } from '../../public/js/api/phase2.js';
import { PageHeader, DataTable, Badge, Notice } from '../components/ui.jsx';
import { TICKET_TONE, TICKET_LABEL } from '../shared/TicketThread.jsx';
import { toast } from '../../public/js/components/toast.js';
import { formatDateTime, cap } from '../../public/js/utils/format.js';

export const CATEGORIES = [
  { value: 'academic', label: 'Academics (classes, timetable, attendance) — your HOD' },
  { value: 'fees', label: 'Fees and payments — Accounts' },
  { value: 'exams', label: 'Exams and results — Exam Cell' },
  { value: 'library', label: 'Library — Administrator' },
  { value: 'it', label: 'Login, portal or IT problem — Administrator' },
  { value: 'other', label: 'Something else — Administrator' }
];

function raise(ctx) {
  openForm({
    title: 'Raise a ticket', submit: 'Send ticket', intro: 'Pick the topic so it reaches the right person. You will be notified as soon as someone replies.',
    fields: [
      { name: 'category', type: 'select', label: 'Topic', required: true, options: CATEGORIES },
      { name: 'subject', label: 'Short title', required: true, maxlength: 120, placeholder: 'e.g. Tuition fee shown twice' },
      { name: 'body', type: 'textarea', label: 'Describe the problem', required: true, rows: 5 },
      { name: 'priority', type: 'select', label: 'Priority', value: 'normal', options: [{ value: 'low', label: 'Low' }, { value: 'normal', label: 'Normal' }, { value: 'high', label: 'High — urgent' }] }
    ],
    async onSubmit(v) {
      const ticket = await helpdeskApi.open(v);
      toast('Ticket sent.', 'success');
      ctx.navigate(`helpdesk/${ticket.id}`);
    }
  });
}

function Helpdesk({ data, ctx }) {
  const [rows, setRows] = useState(data);
  useLive(ctx, 'ticket.updated', () => helpdeskApi.mine().then(setRows).catch(() => {}));
  const waiting = rows.filter(t => t.status !== 'closed' && !t.lastFromStudent).length;
  return (
    <>
      <PageHeader title="Helpdesk" subtitle="Ask a question or report a problem. The right office replies here."
        actions={<button type="button" className="btn btn-primary" id="raiseTicket" onClick={() => raise(ctx)}>Raise a ticket</button>} />
      {waiting > 0 && <Notice tone="info" title={`${waiting} ticket${waiting > 1 ? 's have' : ' has'} a new reply`}>Open it to read the answer.</Notice>}
      <DataTable empty="You have not raised any tickets." rows={rows} columns={[
        { label: '#', render: t => t.number },
        { label: 'Title', render: t => <a href={`#helpdesk/${t.id}`} className="cell-strong">{t.subject}</a> },
        { label: 'Topic', render: t => cap(t.category) },
        { label: 'Status', render: t => <Badge tone={TICKET_TONE[t.status]}>{TICKET_LABEL[t.status]}</Badge> },
        { label: 'Replies', cls: 'right', render: t => t.replies },
        { label: 'Updated', render: t => formatDateTime(t.updatedAt) }
      ]} />
    </>
  );
}

export default page(() => helpdeskApi.mine(), Helpdesk);
