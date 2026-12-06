import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { placementApi } from '../../public/js/api/phase2.js';
import { PageHeader, Card, Badge, Tabs, Empty, Loader } from '../components/ui.jsx';
import { toast } from '../../public/js/components/toast.js';
import { confirmDialog } from '../../public/js/components/modal.js';
import { formatDate, formatDateTime, cap } from '../../public/js/utils/format.js';

const TONE = { applied: 'blue', shortlisted: 'amber', interview: 'amber', selected: 'green', rejected: 'red', withdrawn: 'gray' };

function apply(opening, done) {
  openForm({
    title: `Apply: ${opening.title}`, submit: 'Send application',
    intro: `${opening.company}${opening.location ? ` · ${opening.location}` : ''}. Your name, roll number and class details go to the placement staff.`,
    fields: [{ name: 'note', type: 'textarea', label: 'A short note to the placement team', rows: 3, max: 500 }],
    async onSubmit(v) { await placementApi.apply(opening.id, v.note); toast('Application sent.', 'success'); done(); }
  });
}

const Openings = () => (
  <Loader load={() => placementApi.openings()}>
    {(rows, reload) => (
      <>
        {!rows.length && <Card title="Openings"><Empty>No openings right now. Check back soon.</Empty></Card>}
        {rows.map(o => (
          <Card key={o.id} title={`${o.company} · ${o.title}`} actions={<Badge tone="gray">{cap(o.kind)}</Badge>}>
            <div className="small muted">
              {[o.location, o.package, `Apply by ${formatDate(o.deadline)}`, o.minAttendance ? `Needs ${o.minAttendance}% attendance` : null, o.departments.length ? o.departments.join(', ') : 'All departments'].filter(Boolean).join(' · ')}
            </div>
            {o.description && <p style={{ whiteSpace: 'pre-wrap' }}>{o.description}</p>}
            {o.applied ? <Badge tone={TONE[o.applicationStatus]}>Your application: {cap(o.applicationStatus)}</Badge>
              : o.eligible ? <button type="button" className="btn btn-primary btn-sm" onClick={() => apply(o, reload)}>Apply</button>
                : <div className="small text-red">{o.reasons.map((r, i) => <div key={i}>{r}</div>)}</div>}
          </Card>
        ))}
      </>
    )}
  </Loader>
);

const Applications = () => (
  <Loader load={() => placementApi.mine()}>
    {(rows, reload) => (
      <>
        {!rows.length && <Card title="My applications"><Empty>You have not applied to anything yet.</Empty></Card>}
        {rows.map(a => (
          <Card key={a.id} title={`${a.company} · ${a.title}`} actions={<Badge tone={TONE[a.status]}>{cap(a.status)}</Badge>}>
            <ol className="small" style={{ margin: 0, paddingLeft: 18 }}>
              {a.history.map((h, i) => <li key={i}><b>{cap(h.status)}</b> · {formatDateTime(h.at)}{h.note ? ` — ${h.note}` : ''}</li>)}
            </ol>
            {a.canWithdraw && (
              <button type="button" className="btn btn-outline btn-sm mt-12" onClick={async () => {
                if (!(await confirmDialog({ title: 'Withdraw application', message: 'The placement team will see that you withdrew.', confirmText: 'Withdraw' }))) return;
                try { await placementApi.withdraw(a.id); reload(); } catch (err) { toast(err.message, 'error'); }
              }}>Withdraw</button>
            )}
          </Card>
        ))}
      </>
    )}
  </Loader>
);

const Placement = () => (
  <>
    <PageHeader title="Placements" subtitle="Jobs and internships you can apply for, and where each application stands." />
    <Tabs items={[{ key: 'openings', label: 'Openings', render: () => <Openings /> }, { key: 'mine', label: 'My applications', render: () => <Applications /> }]} />
  </>
);

export default page(async () => null, Placement);
