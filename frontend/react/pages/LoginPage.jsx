import { useEffect, useState } from 'react';
import AuthCard from '../components/AuthCard.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import InstallButton from '../components/InstallButton.jsx';
import { api, setCsrfToken } from '../../public/js/api/client.js';
import { getCollegeCode, clearCollegeCode } from '../../public/js/utils/store.js';
import { dashboardFor } from '../routes.js';

const query = new URLSearchParams(location.search);

/** Step 2 of signing in: email and password. */
export default function LoginPage() {
  const code = getCollegeCode();
  const [collegeName, setCollegeName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(query.has('expired') ? 'Your session ended. Please sign in again.' : '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!code) return location.replace('index.html');
    api.get('/api/auth/me').then(data => location.replace(dashboardFor(data.user.role))).catch(() => {});
    api.get(`/api/auth/college?code=${encodeURIComponent(code)}`)
      .then(college => setCollegeName(college.name))
      .catch(() => { clearCollegeCode(); location.replace('index.html'); });
  }, [code]);

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (!email.trim() || !password) return setError('Enter your email and password.');
    setBusy(true);
    try {
      const data = await api.post('/api/auth/login', { collegeCode: code, email: email.trim(), password });
      setCsrfToken(data.csrfToken);
      location.replace(dashboardFor(data.user.role));
    } catch (err) {
      setError(err.status === 401 ? 'Invalid email or password.' : err.message);
      setBusy(false);
    }
  }

  function changeCollege() {
    clearCollegeCode();
    location.href = 'index.html';
  }

  return (
    <AuthCard subtitle={collegeName ? `Sign in to ${collegeName}` : 'Sign in to manage attendance'} error={error} errorId="loginError">
      {query.has('reset') && (
        <div className="notice notice-success" id="resetDone" role="status">
          <div>Your password was updated. Sign in with the new password.</div>
        </div>
      )}
      <form id="loginForm" noValidate onSubmit={submit}>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input type="email" id="email" placeholder="you@college.edu" autoComplete="username"
            value={email} onChange={e => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <PasswordInput id="password" placeholder="••••••••" autoComplete="current-password"
            value={password} onChange={e => setPassword(e.target.value)} />
        </div>
        <button type="submit" className="btn btn-primary btn-block" id="signInBtn" disabled={busy}>
          {busy ? <span className="spinner" /> : 'Sign in'}
        </button>
      </form>
      <InstallButton />
      <div style={{ textAlign: 'center', marginTop: 16 }}>
        <a className="btn-link" href="forgot-password.html">Forgot your password?</a><br />
        <button type="button" id="changeCollegeBtn" className="btn-link" style={{ marginTop: 8 }} onClick={changeCollege}>
          &larr; Not your college? Change it
        </button>
      </div>
    </AuthCard>
  );
}
