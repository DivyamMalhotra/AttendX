/** The centred card used by every sign-in page: logo, subtitle, error box, then the page's own content. */
export default function AuthCard({ subtitle, error, errorId, logo = true, children }) {
  return (
    <div className="login-wrap">
      <aside className="auth-art" aria-hidden="true">
        <div className="art-inner">
          <BigLogo />
          <div className="art-name">AttendX</div>
          <p className="art-line">Attendance, academics and campus life in one place.</p>
          <ul className="art-points">
            <li>Mark attendance with a QR scan</li>
            <li>Fees, receipts and results online</li>
            <li>Timetable and notices on every device</li>
          </ul>
        </div>
      </aside>
      <main className="login-card">
        <div className="login-brand">
          {logo && <Logo />}
          <span className="name">AttendX</span>
        </div>
        <div className="login-sub" id="collegeSub">{subtitle}</div>
        <div className={`login-error ${error ? 'show' : ''}`} id={errorId} role="alert">{error}</div>
        {children}
      </main>
    </div>
  );
}

/** The AttendX mark, large: four tiles that settle into place one after another, then drift gently. */
function BigLogo() {
  return (
    <div className="big-logo">
      <span className="tile t1" /><span className="tile t2" /><span className="tile t3" /><span className="tile t4" />
    </div>
  );
}

function Logo() {
  return (
    <span className="brand-mark">
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3" y="3" width="8" height="8" rx="2" fill="#fff" />
        <rect x="13" y="3" width="8" height="8" rx="2" fill="#fff" opacity=".7" />
        <rect x="3" y="13" width="8" height="8" rx="2" fill="#fff" opacity=".7" />
        <rect x="13" y="13" width="8" height="8" rx="2" fill="#fff" opacity=".45" />
      </svg>
    </span>
  );
}
