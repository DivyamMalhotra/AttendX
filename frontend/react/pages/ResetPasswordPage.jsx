import { useState } from 'react';
import AuthCard from '../components/AuthCard.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import { api } from '../../public/js/api/client.js';

// The token travels in the URL fragment, which browsers never send to servers.
// Read it once and remove it from the address bar so it does not stay in history.
const token = new URLSearchParams(location.hash.slice(1)).get('token');
if (location.pathname.endsWith('reset-password.html')) history.replaceState(null, '', location.pathname);

/** Sets a new password using the link from the email. */
export default function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState(token ? '' : 'This reset link is incomplete. Request a new one from the sign-in page.');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (password !== repeat) return setError('The two passwords do not match.');
    setBusy(true);
    try {
      await api.post('/api/auth/reset-password', { token, newPassword: password });
      location.replace('login.html?reset=1');
    } catch (err) {
      setError(err.code === 'INVALID_RESET_TOKEN' ? 'This link is invalid or has expired. Request a new one.' : err.message);
      setBusy(false);
    }
  }

  return (
    <AuthCard logo={false} subtitle="Choose a new password" error={error} errorId="msgError">
      {token && (
        <form id="resetForm" noValidate onSubmit={submit}>
          <div className="field">
            <label htmlFor="pw1">New password</label>
            <PasswordInput id="pw1" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
            <div className="field-hint">At least 8 characters, with letters and a number.</div>
          </div>
          <div className="field">
            <label htmlFor="pw2">Repeat new password</label>
            <PasswordInput id="pw2" autoComplete="new-password" value={repeat} onChange={e => setRepeat(e.target.value)} />
          </div>
          <button type="submit" className="btn btn-primary btn-block" id="saveBtn" disabled={busy}>Update password</button>
        </form>
      )}
      <div style={{ textAlign: 'center', marginTop: 16 }}><a className="btn-link" href="login.html">&larr; Back to sign in</a></div>
    </AuthCard>
  );
}
