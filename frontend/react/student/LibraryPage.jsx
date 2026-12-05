import { page } from '../lib/page.jsx';
import { libraryApi } from '../../public/js/api/phase2.js';
import { PageHeader, DataTable, Badge, StatusBadge, Empty } from '../components/ui.jsx';
import { formatDate, formatMoney, plural } from '../../public/js/utils/format.js';

const columns = [
  { label: 'Book', render: l => <><span className="cell-strong">{l.book?.title}</span><div className="small muted">{l.book?.author} {l.copy ? `· ${l.copy.accessionNo}` : ''}</div></> },
  { label: 'Issued', render: l => formatDate(l.issuedOn) },
  { label: 'Due', render: l => <>{formatDate(l.dueDate)}{l.overdue && <> <span className="text-red small">{plural(l.daysOverdue, 'day')} late</span></>}</> },
  { label: 'Status', render: l => (l.overdue ? <Badge tone="red">Overdue</Badge> : <StatusBadge status={l.status} />) },
  { label: 'Fine', cls: 'right', render: l => (l.fineNowPaise ? formatMoney(l.fineNowPaise) : '—') }
];

function Library({ data: loans }) {
  const out = loans.filter(l => l.status === 'issued');
  return (
    <>
      <PageHeader title="Library" subtitle="Your borrowed books and due dates." />
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-title">Library — {plural(out.length, 'book')} on loan</div>
        {loans.length ? <DataTable columns={columns} rows={loans} /> : <Empty>You have not borrowed any books.</Empty>}
        <div className="card-pad small muted">A fine for a late return is added to your fees as a separate charge and paid under Fees &amp; Payments.</div>
      </div>
    </>
  );
}

export default page(() => libraryApi.mine(), Library);
