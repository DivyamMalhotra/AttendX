import { useEffect, useState } from 'react';
import AuthCard from '../components/AuthCard.jsx';
import { api } from '../../public/js/api/client.js';
import { getCollegeCode } from '../../public/js/utils/store.js';

/** Asks for a password reset link by email. */
export default function ForgotPasswordPage() {
  const code = getCollegeCode();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState('');

  useEffect(() => { if (!code) location.replace('index.html'); }, [code]);

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (!email.trim()) return setError('Enter your email address.');
    setBusy(true);
    try {
      const res = await api.post('/api/auth/forgot-password', { collegeCode: code, email: email.trim() });
      setLink(res?.devResetUrl || '');
      setSent(true);   // same answer whether or not the address is registered
    } catch (err) {
      setError(err.status === 429 ? 'Too many requests. Please try again later.' : err.message);
      setBusy(false);
    }
  }

  return (
    <AuthCard logo={false} subtitle="Enter your email and we will send a link to set a new password." error={error} errorId="msgError">
      {sent ? (
        <div className="notice notice-success" id="msgDone" role="status">
          <div>If that account exists, a reset link has been sent to its email address. The link works for 30 minutes.</div>
          {link && <div className="mt-12"><b>E-mail is not set up on this server.</b> Use this link to choose a new password: <a className="btn-link" id="devResetLink" href={link}>Set a new password</a></div>}
        </div>
      ) : (
        <form id="forgotForm" noValidate onSubmit={submit}>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input type="email" id="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} />
          </div>
          <button type="submit" className="btn btn-primary btn-block" id="sendBtn" disabled={busy}>Send reset link</button>
        </form>
      )}
      <div style={{ textAlign: 'center', marginTop: 16 }}><a className="btn-link" href="login.html">&larr; Back to sign in</a></div>
    </AuthCard>
  );
}
