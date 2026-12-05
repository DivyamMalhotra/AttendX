import { page } from '../lib/page.jsx';
import { facultyApi } from '../../public/js/api/endpoints.js';
import { PageHeader, EmptyCard, Icon } from '../components/ui.jsx';
import { formatDate, formatDateLong } from '../../public/js/utils/format.js';

function SessionBadge({ counts }) {
  const { present, absent } = counts;
  const total = present + absent;
  const tone = total === 0 ? 'gray' : present === total ? 'green' : present / total >= 0.75 ? 'blue' : 'red';
  return <span className={`badge badge-${tone}`}>{present}/{total}</span>;
}

function ClassCard({ s }) {
  return (
    <div className="card class-card">
      <div className="class-card-top">
        <div className="class-title-row">
          <div className="class-icon"><Icon name="classes" /></div>
          <div className="class-title"><h3>{s.name}</h3><div className="sub">{s.section.name} · {s.section.sem}{s.code ? ` · ${s.code}` : ''}</div></div>
        </div>
        <div className="class-actions">
          <a className="btn btn-outline" href={`#summary/${s.id}`}>Attendance summary</a>
          <a className="btn btn-primary" href={`#session/new/${s.id}`}>New Session</a>
        </div>
      </div>
      <div className="class-meta">
        <span className="badge badge-gray">{s.studentCount} students</span>
        <span className="muted small">Last: {s.sessions[0] ? formatDate(s.sessions[0].date) : '—'}</span>
      </div>
      {s.sessions.length > 0 && (
        <div className="past-sessions">
          <div className="ps-label">Recent sessions</div>
          {s.sessions.map(x => (
            <div className="ps-row" key={x.id}>
              <span>{formatDate(x.date)}, {x.slot}</span>
              <span className="ps-right"><SessionBadge counts={x.counts} /><a className="btn-link" href={`#session/edit/${x.id}`}>Edit</a></span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const Classes = ({ data: subjects }) => (
  <>
    <PageHeader title="My Classes" subtitle={formatDateLong()} />
    {subjects.length
      ? subjects.map(s => <ClassCard key={s.id} s={s} />)
      : <EmptyCard>You have no classes assigned yet. Contact the Administrator.</EmptyCard>}
  </>
);

export default page(() => facultyApi.subjects(), Classes);
