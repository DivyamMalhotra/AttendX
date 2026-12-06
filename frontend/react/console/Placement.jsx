import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { placementApi } from '../../public/js/api/phase2.js';
import { PageHeader, DataTable, Badge, Card, StatCards } from '../components/ui.jsx';
import { Chart, useChartLibrary } from '../components/Chart.jsx';
import { toast } from '../../public/js/components/toast.js';
import { act } from '../../public/js/components/kit.js';
import { formatDate, formatDateTime, cap, todayISO } from '../../public/js/utils/format.js';

const TONE = { applied: 'blue', shortlisted: 'amber', interview: 'amber', selected: 'green', rejected: 'red', withdrawn: 'gray' };
const STEPS = ['applied', 'shortlisted', 'interview', 'selected', 'rejected', 'withdrawn'];

async function post(refresh) {
  const departments = await placementApi.departments();
  openForm({
    title: 'Post an opening', submit: 'Post opening', wide: true,
    intro: 'Students who meet the rules below will see an Apply button. Others see the reason they cannot apply.',
    fields: [
      { name: 'company', label: 'Company', required: true, half: true, maxlength: 100 },
      { name: 'title', label: 'Role', required: true, half: true, maxlength: 120, placeholder: 'e.g. Software Engineer' },
      { name: 'kind', type: 'select', label: 'Type', half: true, options: [{ value: 'job', label: 'Job' }, { value: 'internship', label: 'Internship' }] },
      { name: 'package', label: 'Package or stipend', half: true, maxlength: 60, placeholder: 'e.g. 6 LPA' },
      { name: 'location', label: 'Location', maxlength: 80 },
      { name: 'deadline', type: 'date', label: 'Last date to apply', required: true, half: true, min: todayISO() },
      { name: 'minAttendance', type: 'number', label: 'Minimum attendance %', half: true, value: 75, min: 0, max: 100 },
      { name: 'department', type: 'select', label: 'Open to', options: [{ value: '', label: departments.length > 1 ? 'All departments' : 'My department' }, ...departments.map(d => ({ value: d.id, label: d.name }))] },
      { name: 'description', type: 'textarea', label: 'Details', rows: 4, max: 2000 }
    ],
    async onSubmit(v) {
      await placementApi.create({
        company: v.company, title: v.title, kind: v.kind, package: v.package || undefined, location: v.location || undefined, description: v.description || undefined,
        deadline: v.deadline, minAttendance: Number(v.minAttendance || 0), departmentIds: v.department ? [v.department] : undefined
      });
      toast('Opening posted.', 'success');
      refresh();
    }
  });
}

function Openings({ data, refresh }) {
  return (
    <>
      <PageHeader title="Placements" subtitle="Post jobs and internships, then follow every applicant through to the result."
        actions={<button type="button" className="btn btn-primary" id="postOpening" onClick={() => post(refresh)}>Post an opening</button>} />
      <DataTable empty="No openings yet." rows={data} columns={[
        { label: 'Opening', render: o => <><a href={`#placement/${o.id}`} className="cell-strong">{o.company} · {o.title}</a><div className="small muted">{[cap(o.kind), o.package, o.location].filter(Boolean).join(' · ')}</div></> },
        { label: 'Rules', render: o => <span className="small">{o.minAttendance ? `${o.minAttendance}% attendance` : 'No attendance rule'}<br />{o.departments.length ? o.departments.join(', ') : 'All departments'}</span> },
        { label: 'Last date', render: o => formatDate(o.deadline) },
        { label: 'Applicants', cls: 'right', render: o => Object.values(o.applicants).reduce((t, n) => t + n, 0) },
        { label: 'Selected', cls: 'right', render: o => o.applicants.selected || 0 },
        { label: 'Status', render: o => <Badge tone={o.isOpen ? 'green' : 'gray'}>{o.isOpen ? 'Open' : o.status === 'closed' ? 'Closed' : 'Date passed'}</Badge> },
        {
          label: '', cls: 'right',
          render: o => (
            <span className="flex gap-8">
              <a className="btn btn-outline btn-sm" href={`#placement/${o.id}`}>Applicants</a>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => act(() => (o.status === 'open' ? placementApi.close(o.id) : placementApi.reopen(o.id)), { success: o.status === 'open' ? 'Closed.' : 'Reopened.', after: refresh })}>
                {o.status === 'open' ? 'Close' : 'Reopen'}
              </button>
            </span>
          )
        }
      ]} />
    </>
  );
}

export default page(() => placementApi.list(), Openings);

/* ------------------------------------------------------------------ applicants of one opening */

function move(applicant, status, refresh) {
  openForm({
    title: `${cap(status)}: ${applicant.name}`, submit: 'Confirm', intro: 'The student is told straight away.',
    fields: [{ name: 'note', label: 'Message to the student', maxlength: 300, placeholder: 'e.g. Interview on Monday at 10 AM, Room 204' }],
    async onSubmit(v) { await placementApi.move(applicant.id, status, v.note || undefined); toast('Updated.', 'success'); refresh(); }
  });
}

function Applicants({ data, refresh }) {
  const library = useChartLibrary();
  const { opening, applicants } = data;
  const count = s => applicants.filter(a => a.status === s).length;
  return (
    <>
      <PageHeader title={`${opening.company} · ${opening.title}`} subtitle={`Apply by ${formatDate(opening.deadline)} · ${opening.minAttendance}% attendance`}
        actions={<a className="btn btn-outline" href="#placement">Back</a>} />
      <StatCards items={[
        { label: 'Applicants', value: applicants.length }, { label: 'Shortlisted / interview', value: count('shortlisted') + count('interview') },
        { label: 'Selected', value: count('selected') }, { label: 'Not selected', value: count('rejected') }
      ]} />
      {applicants.length > 0 && (
        <Card title="Where the applicants stand">
          <Chart library={library} type="bar" height={110} title="Applicants by step" label="Applicants" color="#315B46"
            options={{ plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } }}
            labels={STEPS.map(cap)} values={STEPS.map(count)} />
        </Card>
      )}
      <DataTable empty="Nobody has applied yet." rows={applicants} columns={[
        { label: 'Student', render: a => <><span className="cell-strong">{a.name}</span><div className="small muted">{a.rollNo} · {a.section}</div></> },
        { label: 'Applied', render: a => formatDateTime(a.appliedAt) },
        { label: 'Status', render: a => <Badge tone={TONE[a.status]}>{cap(a.status)}</Badge> },
        { label: 'History', render: a => <span className="small">{a.history.map(h => cap(h.status)).join(' → ')}</span> },
        {
          label: 'Move to', cls: 'right',
          render: a => (a.next.length ? (
            <span className="flex gap-8 wrap">{a.next.map(s => <button key={s} type="button" className={`btn btn-sm ${s === 'rejected' ? 'btn-outline' : 'btn-primary'}`} onClick={() => move(a, s, refresh)}>{cap(s)}</button>)}</span>
          ) : <span className="faint small">Final</span>)
        }
      ]} />
    </>
  );
}

export const PlacementApplicants = page(({ params }) => placementApi.applicants(params.id), Applicants);
