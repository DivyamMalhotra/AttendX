import { page } from '../lib/page.jsx';
import { studentApi } from '../../public/js/api/endpoints.js';
import { PageHeader, Notice, Stat, StatusBadge, ProgressBar, Empty } from '../components/ui.jsx';
import { formatPct, plural } from '../../public/js/utils/format.js';

const POLICY_TEXT = {
  exclude: 'Classes you missed on days covered by approved duty leave are removed from the total, so they do not lower your percentage.',
  count_present: 'Classes you missed on days covered by approved duty leave are counted as attended.'
};

function guidance(r, threshold) {
  if (r.status === 'no_data') return 'No classes held yet.';
  if (r.belowThreshold) {
    return r.classesNeeded === null ? 'The required percentage can no longer be reached.'
      : `Attend the next ${plural(r.classesNeeded, 'class', 'classes')} in a row to reach ${threshold}%.`;
  }
  return r.canSkip > 0 ? `You can miss up to ${plural(r.canSkip, 'class', 'classes')} and stay at ${threshold}% or above.` : 'You are at the minimum — do not miss the next class.';
}

function SubjectCard({ r, threshold }) {
  return (
    <div className={`subject-att ${r.belowThreshold ? 'alert-card' : ''}`}>
      <div className="subject-att-head">
        <div>
          <div className="strong">{r.subject.name} {r.subject.code && <span className="faint small">· {r.subject.code}</span>}</div>
          <div className="small muted">{r.subject.teacher || 'Faculty not assigned'}</div>
        </div>
        <div className="flex gap-10"><StatusBadge status={r.status} /></div>
      </div>
      <div className="mt-12" style={{ maxWidth: 420 }}><ProgressBar percentage={r.percentage} threshold={threshold} /></div>
      <div className="subject-att-nums">
        <span><b>{r.eligible}</b>Eligible classes</span><span><b>{r.attended}</b>Attended</span>
        <span><b>{r.missed}</b>Missed</span><span><b>{r.exempt}</b>Duty leave exempt</span>
      </div>
      <p className={`small ${r.belowThreshold ? 'text-red' : 'muted'}`} style={{ margin: '10px 0 0' }}>{guidance(r, threshold)}</p>
    </div>
  );
}

function Attendance({ data }) {
  const { overall, subjects, threshold, shortages } = data;
  const low = overall.percentage !== null && overall.percentage < threshold;
  return (
    <>
      <PageHeader title="My Attendance" subtitle={`Required attendance: ${threshold}% in every subject`} />
      {shortages.length > 0 && (
        <Notice tone="danger" title={`${plural(shortages.length, 'subject')} below ${threshold}%`}>
          {shortages.map((r, i) => <div key={i}>{r.subject.name}: <b>{formatPct(r.percentage)}</b></div>)}
        </Notice>
      )}
      <div className="stat-grid">
        <Stat label="Overall attendance" value={formatPct(overall.percentage)} tone={low ? 'red' : 'green'} hint="All subjects combined" />
        <Stat label="Attended" value={overall.attended} hint={`of ${overall.eligible} eligible classes`} />
        <Stat label="Missed" value={overall.missed} hint="Not covered by duty leave" />
        <Stat label="Duty leave exemptions" value={overall.exempt} hint="Approved only" />
      </div>
      <div className="card">
        <div className="card-title">By subject</div>
        {subjects.length
          ? subjects.map((r, i) => <SubjectCard key={i} r={r} threshold={threshold} />)
          : <Empty>No subjects have been set up for your section yet.</Empty>}
      </div>
      <p className="small muted mt-16">{POLICY_TEXT[data.dutyLeavePolicy]} Pending or rejected duty leave is never counted. The mark on each bar shows the required {threshold}%.</p>
    </>
  );
}

export default page(() => studentApi.attendance(), Attendance);
