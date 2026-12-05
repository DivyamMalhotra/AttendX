/** The centred card used by every sign-in page: logo, subtitle, error box, then the page's own content. */
export default function AuthCard({ subtitle, error, errorId, logo = true, children }) {
  return (
    <div className="login-wrap">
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
