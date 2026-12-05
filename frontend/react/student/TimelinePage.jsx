import { useState } from 'react';
import { page } from '../lib/page.jsx';
import { timelineApi } from '../../public/js/api/phase2.js';
import { PageHeader, Badge, EmptyCard } from '../components/ui.jsx';
import { toast } from '../../public/js/components/toast.js';
import { formatDateTime } from '../../public/js/utils/format.js';

const LABELS = { attendance: 'Attendance', leave: 'Leave', fees: 'Fees', payments: 'Payments', results: 'Results', assignments: 'Coursework', announcements: 'Notices', mentoring: 'Mentoring' };
const TONES = { attendance: 'red', leave: 'amber', fees: 'blue', payments: 'green', results: 'green', assignments: 'blue', announcements: 'gray', mentoring: 'gray' };
const ALL = Object.keys(LABELS);

const fetchPage = (categories, before) => timelineApi.mine({ categories: categories.join(','), before, limit: 30 });

/** Everything that happened on the student's record, newest first, with filters. */
function Timeline({ data: first }) {
  const [selected, setSelected] = useState(ALL);
  const [result, setResult] = useState(first);

  async function toggle(category) {
    const next = selected.includes(category) ? selected.filter(c => c !== category) : [...selected, category];
    const categories = next.length ? next : ALL;
    setSelected(categories);
    try { setResult(await fetchPage(categories)); } catch (err) { toast(err.message, 'error'); }
  }

  async function loadOlder() {
    try {
      const older = await fetchPage(selected, result.nextBefore);
      setResult({ events: [...result.events, ...older.events], nextBefore: older.nextBefore });
    } catch (err) { toast(err.message, 'error'); }
  }

  return (
    <>
      <PageHeader title="My timeline" subtitle="Everything that has happened on your record, newest first." />
      <div className="toolbar" role="group" aria-label="Filter by type">
        {ALL.map(c => (
          <label key={c} className="check" style={{ margin: 0 }}>
            <input type="checkbox" checked={selected.includes(c)} onChange={() => toggle(c)} /> {LABELS[c]}
          </label>
        ))}
      </div>
      {result.events.length ? (
        <div className="card">
          {result.events.map((e, i) => (
            <div className="list-row" key={i}>
              <div>
                <div className="strong">{e.title}</div>
                {e.detail && <div className="small muted">{e.detail}</div>}
                <div className="small faint">{formatDateTime(e.at)}</div>
              </div>
              <Badge tone={TONES[e.category] || 'gray'}>{LABELS[e.category] || e.category}</Badge>
            </div>
          ))}
        </div>
      ) : <EmptyCard>Nothing to show for these filters.</EmptyCard>}
      {result.nextBefore && <div className="mt-12" style={{ textAlign: 'center' }}><button type="button" className="btn btn-outline" onClick={loadOlder}>Load older activity</button></div>}
    </>
  );
}

export default page(() => fetchPage(ALL), Timeline);
