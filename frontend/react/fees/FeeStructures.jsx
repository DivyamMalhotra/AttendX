import { useState } from 'react';
import { page } from '../lib/page.jsx';
import { openReactModal } from '../lib/modal.jsx';
import { feeAdminApi, adminApi } from '../../public/js/api/endpoints.js';
import { PageHeader, DataTable, Notice, Icon } from '../components/ui.jsx';
import { confirmDialog } from '../../public/js/components/modal.js';
import { readForm } from '../../public/js/components/forms.js';
import { toast } from '../../public/js/components/toast.js';
import { formatMoney, formatDate, parseRupees } from '../../public/js/utils/format.js';

const KINDS = [['tuition', 'Tuition'], ['examination', 'Examination'], ['registration', 'Registration'], ['other', 'Other']];

/** Turns the typed lines into what the server expects, or explains what is wrong. */
function readLines(lines) {
  const components = [];
  for (const line of lines) {
    const name = line.name.trim();
    const amount = line.amount.trim();
    if (!name && !amount) continue;
    const amountPaise = parseRupees(amount);
    if (!name || amountPaise === null || amountPaise <= 0) return { error: 'Every fee line needs a name and an amount greater than zero.' };
    components.push({ name, kind: line.kind, amountPaise });
  }
  return components.length ? { components } : { error: 'Add at least one fee line.' };
}

const toLine = (c, key) => ({ key, name: c.name || '', kind: c.kind || 'tuition', amount: c.amountPaise ? (c.amountPaise / 100).toFixed(2) : '' });

/** The editable fee lines inside the dialog. `store` keeps the latest lines for the Save button. */
function FeeLines({ store }) {
  const [lines, setLines] = useState(store.lines);
  const update = next => { store.lines = next; setLines(next); };
  const change = (key, part) => update(lines.map(l => (l.key === key ? { ...l, ...part } : l)));
  const result = readLines(lines);

  return (
    <>
      <h4 className="card-section-label">Fee lines</h4>
      {lines.map(line => (
        <div className="field-row comp-row" style={{ alignItems: 'flex-end', marginBottom: 8 }} key={line.key}>
          <div className="field" style={{ margin: 0, flex: 2 }}><input type="text" aria-label="Fee name" placeholder="Fee name" maxLength={80} value={line.name} onChange={e => change(line.key, { name: e.target.value })} /></div>
          <div className="field" style={{ margin: 0 }}>
            <select aria-label="Type" value={line.kind} onChange={e => change(line.key, { kind: e.target.value })}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </div>
          <div className="field" style={{ margin: 0 }}>
            <div className="input-prefix"><span>₹</span><input type="text" aria-label="Amount in rupees" inputMode="decimal" placeholder="0.00" value={line.amount} onChange={e => change(line.key, { amount: e.target.value })} /></div>
          </div>
          <button type="button" className="btn-icon" aria-label="Remove fee line" onClick={() => update(lines.filter(l => l.key !== line.key))}><Icon name="x" /></button>
        </div>
      ))}
      <button type="button" className="btn btn-outline btn-sm" onClick={() => update([...lines, toLine({}, Date.now())])}><Icon name="plus" /> Add fee line</button>
      <div className="flex-between mt-16">
        <b>Total semester fee</b>
        <b className="num">{result.components ? formatMoney(result.components.reduce((total, c) => total + c.amountPaise, 0)) : '—'}</b>
      </div>
    </>
  );
}

function newStructure(sessions, refresh) {
  if (!sessions.length) return toast('Create an academic session first (Settings).', 'error');
  const store = { lines: [['Tuition fee', 'tuition'], ['Examination fee', 'examination'], ['Registration fee', 'registration']].map(([name, kind], i) => toLine({ name, kind }, i)) };
  openReactModal(
    <form>
      <div className="field-row">
        <div className="field"><label htmlFor="fc">Course</label><input id="fc" name="course" type="text" placeholder="B.Tech" maxLength={80} /></div>
        <div className="field"><label htmlFor="fs">Specialization</label><input id="fs" name="specialization" type="text" placeholder="CSE" maxLength={80} /></div>
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="fa">Academic session</label>
          <select id="fa" name="academicSessionId" defaultValue={sessions.find(s => s.isCurrent)?._id}>{sessions.map(s => <option key={s._id} value={s._id}>{s.name}</option>)}</select>
        </div>
        <div className="field"><label htmlFor="fn">Semester</label><input id="fn" name="semesterNumber" type="number" min="1" max="12" defaultValue="1" /></div>
        <div className="field"><label htmlFor="fd">Due date</label><input id="fd" name="dueDate" type="date" /></div>
      </div>
      <FeeLines store={store} />
    </form>,
    {
      title: 'New fee structure', wide: true, confirmText: 'Create structure',
      async onConfirm(dialog, { showError }) {
        const { components, error } = readLines(store.lines);
        if (error) { showError(error); return false; }
        const v = readForm(dialog.querySelector('form'));
        if (!v.course) { showError('Enter the course.'); return false; }
        await feeAdminApi.createStructure({
          course: v.course, specialization: v.specialization || undefined, academicSessionId: v.academicSessionId,
          semesterNumber: Number(v.semesterNumber), dueDate: v.dueDate || null, components
        });
        toast('Fee structure created.', 'success');
        refresh();
      }
    });
}

function editStructure(s, refresh) {
  const store = { lines: s.components.map(toLine) };
  openReactModal(
    <form>
      <Notice tone="info">{`${s.assignedCount} student(s) already hold this fee. They keep the amounts they were assigned; changes apply to future assignments only.`}</Notice>
      <div className="field"><label htmlFor="ed">Due date</label><input id="ed" name="dueDate" type="date" defaultValue={s.dueDate || ''} /></div>
      <FeeLines store={store} />
    </form>,
    {
      title: `Edit ${s.course} Sem ${s.semesterNumber}`, wide: true, confirmText: 'Save changes',
      async onConfirm(dialog, { showError }) {
        const { components, error } = readLines(store.lines);
        if (error) { showError(error); return false; }
        await feeAdminApi.updateStructure(s._id, { components, dueDate: dialog.querySelector('[name=dueDate]').value || null });
        toast('Fee structure updated.', 'success');
        refresh();
      }
    });
}

async function remove(id, refresh) {
  if (!await confirmDialog({ title: 'Delete fee structure', message: 'Delete this unassigned fee structure?', confirmText: 'Delete', danger: true })) return;
  try { await feeAdminApi.deleteStructure(id); toast('Deleted.', 'success'); refresh(); } catch (err) { toast(err.message, 'error'); }
}

function FeeStructures({ data, refresh }) {
  const [structures, sessions] = data;
  return (
    <>
      <PageHeader title="Fee Structures" subtitle="Define what each course, session and semester costs. Editing a structure never changes fees already assigned to students."
        actions={<button type="button" className="btn btn-primary" id="newStructure" onClick={() => newStructure(sessions, refresh)}><Icon name="plus" /> New fee structure</button>} />
      {!sessions.length && <Notice tone="warning" title="No academic session yet">Ask the Administrator to create one in Settings before adding fee structures.</Notice>}
      <DataTable empty="No fee structures yet." rows={structures} columns={[
        { label: 'Course', render: s => <><div className="cell-strong">{s.course}</div><div className="small muted">{s.specialization || '—'}</div></> },
        { label: 'Session', render: s => <>{s.academicSession?.name}{s.academicSession?.isCurrent && <> <span className="badge badge-blue">Current</span></>}</> },
        { label: 'Semester', render: s => `Semester ${s.semesterNumber}` },
        { label: 'Total', cls: 'right', render: s => formatMoney(s.totalPaise) },
        { label: 'Due', render: s => (s.dueDate ? formatDate(s.dueDate) : '—') },
        { label: 'Assigned', cls: 'right', render: s => s.assignedCount },
        {
          label: '', cls: 'right',
          render: s => (
            <>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => editStructure(s, refresh)}>Edit</button>{' '}
              <button type="button" className="btn btn-ghost btn-sm" disabled={s.assignedCount > 0} title={s.assignedCount ? 'Already assigned to students' : undefined} onClick={() => remove(s._id, refresh)}>Delete</button>
            </>
          )
        }
      ]} />
    </>
  );
}

export default page(() => Promise.all([feeAdminApi.structures(), adminApi.academicSessions()]), FeeStructures);
