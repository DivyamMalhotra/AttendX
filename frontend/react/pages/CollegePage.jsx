import { useEffect, useState } from 'react';
import AuthCard from '../components/AuthCard.jsx';
import { api } from '../../public/js/api/client.js';
import { getCollegeCode, setCollegeCode } from '../../public/js/utils/store.js';
import { dashboardFor } from '../routes.js';

/** Step 1 of signing in: choose the college. */
export default function CollegePage() {
  const [code, setCode] = useState(getCollegeCode());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Already signed in? Go straight to the right dashboard.
  useEffect(() => {
    api.get('/api/auth/me').then(data => location.replace(dashboardFor(data.user.role))).catch(() => {});
  }, []);

  async function submit(event) {
    event.preventDefault();
    const value = code.trim().toUpperCase();
    setError('');
    if (!value) return setError('Enter your college code.');
    setBusy(true);
    try {
      await api.get(`/api/auth/college?code=${encodeURIComponent(value)}`);
      setCollegeCode(value);
      location.href = 'login.html';
    } catch (err) {
      setError(err.status === 404 ? 'College code not recognized.' : err.message);
      setBusy(false);
    }
  }

  return (
    <AuthCard subtitle="Enter your college code to continue" error={error} errorId="collegeError">
      <form id="collegeForm" noValidate onSubmit={submit}>
        <div className="field">
          <label htmlFor="collegeCode">College code</label>
          <input type="text" id="collegeCode" placeholder="e.g. GEC24" autoComplete="off" autoCapitalize="characters"
            maxLength={20} style={{ textTransform: 'uppercase' }} value={code} onChange={e => setCode(e.target.value)} />
        </div>
        <button type="submit" className="btn btn-primary btn-block" id="continueBtn" disabled={busy}>Continue</button>
      </form>
      <p className="login-footnote">Your college administrator can tell you the code.</p>
    </AuthCard>
  );
}
