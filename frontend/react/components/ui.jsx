// Small building blocks used on many screens.
import { cap, formatPct } from '../../public/js/utils/format.js';
import { icons } from '../../public/js/components/icons.js';
import { STATUS_TONES } from '../../public/js/components/kit.js';

/** An icon from the app's shared icon set (developer-written SVG, never user text). */
export const Icon = ({ name }) => <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: String(icons[name]) }} />;

export const Badge = ({ tone, title, children }) => (
  <span className={`badge badge-${tone}`} title={title}>{typeof children === 'string' ? cap(children) : children}</span>
);

const STATUS = {
  paid: ['green', 'Paid'], partial: ['amber', 'Partial'], unpaid: ['red', 'Unpaid'],
  success: ['green', 'Successful'], failed: ['red', 'Failed'], pending: ['amber', 'Pending'],
  created: ['gray', 'Not completed'], cancelled: ['gray', 'Cancelled'],
  approved: ['green', 'Approved'], rejected: ['red', 'Rejected'],
  good: ['green', 'Good'], borderline: ['amber', 'Borderline'], shortage: ['red', 'Shortage'], no_data: ['gray', 'No classes yet'],
  requested: ['amber', 'Requested'], processing: ['amber', 'Processing'], completed: ['green', 'Completed'], open: ['blue', 'Open'],
  issued: ['blue', 'Issued'], returned: ['green', 'Returned'], lost: ['red', 'Lost'], withdrawn: ['gray', 'Withdrawn']
};

export function StatusBadge({ status, label }) {
  const [tone, text] = STATUS[status] || ['gray', status];
  return <Badge tone={tone}>{String(label || text)}</Badge>;
}

/** A coloured label for any record status (class, exam, request...). */
export const StatusPill = ({ status }) => <Badge tone={STATUS_TONES[status] || 'gray'}>{String(status)}</Badge>;

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="page-header-row">
      <div><h1>{title}</h1>{subtitle && <div className="sub">{subtitle}</div>}</div>
      {actions && <div className="flex gap-8 wrap">{actions}</div>}
    </div>
  );
}

export function Notice({ tone, title, children }) {
  return (
    <div className={`notice notice-${tone}`} role={tone === 'danger' ? 'alert' : 'note'}>
      <div>{title && <div className="notice-title">{title}</div>}{children}</div>
    </div>
  );
}

export const Empty = ({ children }) => <div className="empty-state">{children}</div>;
export const EmptyCard = ({ children }) => <div className="card"><Empty>{children}</Empty></div>;

export const Stat = ({ label, value, hint, tone }) => (
  <div className="stat-card">
    <div className="stat-label">{label}</div>
    <div className={`stat-value ${tone ? `text-${tone}` : ''}`}>{value}</div>
    {hint && <div className="stat-hint">{hint}</div>}
  </div>
);

/** columns: [{ label, cls, render(row) }]. On phones each row becomes a card. */
export function DataTable({ columns, rows, empty = 'Nothing to show yet.' }) {
  return (
    <div className="table-wrap">
      <table>
        <thead><tr>{columns.map((c, i) => <th key={i} className={c.cls}>{c.label}</th>)}</tr></thead>
        <tbody>
          {rows.length ? rows.map((row, i) => (
            <tr key={row.id || row._id || i}>{columns.map((c, j) => <td key={j} className={c.cls} data-label={c.label}>{c.render(row)}</td>)}</tr>
          )) : <tr><td colSpan={columns.length}><Empty>{empty}</Empty></td></tr>}
        </tbody>
      </table>
    </div>
  );
}

/** Attendance bar with a tick at the required percentage. */
export function ProgressBar({ percentage, threshold }) {
  if (percentage === null || percentage === undefined) return <span className="faint small">No classes yet</span>;
  const tone = percentage < threshold ? 'red' : percentage < threshold + 5 ? 'amber' : 'green';
  return (
    <div className="progress-wrap">
      <div className="progress-track wide" role="img" aria-label={`Attendance ${formatPct(percentage)}, required ${threshold}%`}>
        <div className={`progress-fill ${tone}`} style={{ width: `${Math.min(100, percentage)}%` }} />
        <div className="mark" style={{ left: `${threshold}%` }} />
      </div>
      <span className="progress-pct">{formatPct(percentage)}</span>
    </div>
  );
}
