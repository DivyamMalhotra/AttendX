import { useState } from 'react';
import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { useList } from '../lib/hooks.js';
import { libraryApi } from '../../public/js/api/phase2.js';
import { PageHeader, DataTable, Badge, StatusPill, Pager, Tabs, Loader } from '../components/ui.jsx';
import { act } from '../../public/js/components/kit.js';
import { formatDate, formatMoney } from '../../public/js/utils/format.js';

function addBook(done) {
  openForm({
    title: 'Add a book',
    fields: [
      { name: 'title', label: 'Title', required: true },
      { name: 'author', label: 'Author' },
      { name: 'isbn', label: 'ISBN', half: true },
      { name: 'category', label: 'Category', half: true },
      { name: 'copies', type: 'number', label: 'Copies', value: 1, min: 0, max: 200 }
    ],
    async onSubmit(v) {
      await libraryApi.addBook({ title: v.title, author: v.author || undefined, isbn: v.isbn || undefined, category: v.category || undefined, copies: Number(v.copies) });
      done();
    }
  });
}

function issueBook(books, done) {
  openForm({
    title: 'Issue a book',
    fields: [
      { name: 'rollNo', label: 'Student roll number', required: true },
      { name: 'bookId', type: 'select', label: 'Book', required: true, options: books.map(b => ({ value: b._id, label: `${b.title} (${b.availableCopies} available)` })) }
    ],
    async onSubmit(v) { await libraryApi.issue({ student: { rollNo: v.rollNo }, bookId: v.bookId }); done(); }
  });
}

function returnBook(done) {
  openForm({
    title: 'Return a book',
    fields: [{ name: 'accessionNo', label: 'Copy number (e.g. LIB-000001)', required: true }],
    async onSubmit(v) {
      const result = await libraryApi.returnBook({ accessionNo: v.accessionNo });
      alert(result.fine ? `Returned late. A fine of ${formatMoney(result.fine)} was added to the student's fees.` : 'Returned.');
      done();
    }
  });
}

function addCopies(id, done) {
  openForm({
    title: 'Add copies',
    fields: [{ name: 'count', type: 'number', label: 'How many', value: 1, min: 1, max: 200, required: true }],
    async onSubmit(v) { await libraryApi.addCopies(id, Number(v.count)); done(); }
  });
}

function Books({ first }) {
  const [search, setSearch] = useState('');
  const [number, setNumber] = useState(1);
  const [data, reload] = useList(first, () => libraryApi.books({ q: search.trim() || undefined, page: number, limit: 25 }), [search.trim(), number]);
  const { rows, meta } = data;
  return (
    <>
      <div className="toolbar">
        <input type="search" id="q" placeholder="Search title, author or ISBN" style={{ minWidth: 240 }} value={search} onChange={e => { setSearch(e.target.value); setNumber(1); }} />
        <button type="button" className="btn btn-primary" onClick={() => addBook(reload)}>Add book</button>
        <button type="button" className="btn btn-outline" onClick={() => issueBook(rows, reload)}>Issue a book</button>
        <button type="button" className="btn btn-outline" onClick={() => returnBook(reload)}>Return a book</button>
      </div>
      <DataTable empty="No books found." rows={rows} columns={[
        { label: 'Title', render: b => <><span className="cell-strong">{b.title}</span><div className="small muted">{b.author} {b.isbn ? `· ${b.isbn}` : ''}</div></> },
        { label: 'Category', render: b => b.category },
        { label: 'Available', cls: 'right', render: b => `${b.availableCopies}/${b.totalCopies}` },
        { label: '', cls: 'right', render: b => <button type="button" className="btn btn-outline btn-sm" onClick={() => addCopies(b._id, reload)}>Add copies</button> }
      ]} />
      <Pager meta={meta} onPage={setNumber} />
    </>
  );
}

function Loans() {
  const [overdue, setOverdue] = useState(false);
  const fetchLoans = () => libraryApi.loans({ overdue: overdue ? 'true' : undefined, limit: 100 });
  return (
    <>
      <div className="toolbar"><label className="check" style={{ margin: 0 }}><input type="checkbox" checked={overdue} onChange={e => setOverdue(e.target.checked)} /> Overdue only</label></div>
      <Loader key={String(overdue)} load={fetchLoans}>
        {({ rows }, reload) => (
          <DataTable empty="No loans." rows={rows} columns={[
            { label: 'Book', render: l => <><span className="cell-strong">{l.book?.title}</span><div className="small muted">{l.copy?.accessionNo}</div></> },
            { label: 'Student', render: l => (l.student ? `${l.student.rollNo} · ${l.student.user?.name || ''}` : '') },
            { label: 'Due', render: l => <>{formatDate(l.dueDate)}{l.overdue && <> <Badge tone="red">{`${l.daysOverdue}d late`}</Badge></>}</> },
            { label: 'Status', render: l => <StatusPill status={l.status} /> },
            { label: 'Fine', cls: 'right', render: l => (l.fineNowPaise ? formatMoney(l.fineNowPaise) : '—') },
            {
              label: '', cls: 'right',
              render: l => l.status === 'issued' && <button type="button" className="btn btn-outline btn-sm" onClick={() => act(() => libraryApi.lost(l.id), { success: 'Marked as lost.', after: reload })}>Mark lost</button>
            }
          ]} />
        )}
      </Loader>
    </>
  );
}

const Library = () => (
  <>
    <PageHeader title="Library" subtitle="Catalogue, loans and returns. Late fines become a separate charge on the student's fees." />
    <Tabs items={[
      { key: 'books', label: 'Books', render: () => <Loader load={() => libraryApi.books({ limit: 25 })}>{first => <Books first={first} />}</Loader> },
      { key: 'loans', label: 'Loans', render: () => <Loans /> }
    ]} />
  </>
);

export default page(async () => null, Library);
