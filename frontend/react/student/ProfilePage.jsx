import { useState } from 'react';
import { page } from '../lib/page.jsx';
import { studentApi, authApi } from '../../public/js/api/endpoints.js';
import { PageHeader } from '../components/ui.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import { toast } from '../../public/js/components/toast.js';

function PhoneForm({ initial }) {
  const [phone, setPhone] = useState(initial || '');
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    setError('');
    try { await studentApi.updateProfile({ phone: phone.trim() }); toast('Profile updated.', 'success'); }
    catch (err) { toast(err.message, 'error'); setError(err.details?.[0]?.message || ''); }
  }
  return (
    <form id="profileForm" className="mt-16" noValidate onSubmit={submit}>
      <div className={`field ${error ? 'invalid' : ''}`}>
        <label htmlFor="phone">Phone number</label>
        <input id="phone" name="phone" type="tel" maxLength={20} autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} />
        {error && <div className="field-error">{error}</div>}
      </div>
      <button type="submit" className="btn btn-primary">Save phone number</button>
    </form>
  );
}

const EMPTY = { currentPassword: '', newPassword: '', repeat: '' };

function PasswordForm() {
  const [values, setValues] = useState(EMPTY);
  const [error, setError] = useState('');
  const bind = name => ({ name, value: values[name], onChange: e => setValues({ ...values, [name]: e.target.value }) });

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (!values.currentPassword || !values.newPassword || !values.repeat) return setError('Please fill in all required fields.');
    if (values.newPassword !== values.repeat) return setError('The new passwords do not match.');
    try {
      await authApi.changePassword({ currentPassword: values.currentPassword, newPassword: values.newPassword });
      setValues(EMPTY);
      toast('Password updated. Other devices have been signed out.', 'success');
    } catch (err) { setError(err.message); }
  }

  return (
    <form id="pwForm" noValidate onSubmit={submit}>
      <div className="field"><label htmlFor="cur">Current password</label><PasswordInput id="cur" autoComplete="current-password" {...bind('currentPassword')} /></div>
      <div className="field">
        <label htmlFor="new">New password</label><PasswordInput id="new" autoComplete="new-password" {...bind('newPassword')} />
        <div className="field-hint">At least 8 characters, with letters and a number.</div>
      </div>
      <div className="field"><label htmlFor="rep">Repeat new password</label><PasswordInput id="rep" autoComplete="new-password" {...bind('repeat')} /></div>
      {error && <div className="field-error" id="pwError" role="alert">{error}</div>}
      <button type="submit" className="btn btn-primary">Update password</button>
    </form>
  );
}

function Profile({ data: p }) {
  const course = [p.section?.course, p.section?.specialization].filter(Boolean).join(' — ');
  return (
    <>
      <PageHeader title="Profile" subtitle="Your details as recorded by the college" />
      <div className="grid-2">
        <div className="card card-pad">
          <h3 className="card-section-label">Student details</h3>
          <dl className="kv">
            <dt>Name</dt><dd>{p.name}</dd><dt>Email</dt><dd>{p.email}</dd><dt>Roll number</dt><dd>{p.rollNo}</dd>
            <dt>Course</dt><dd>{course || '—'}</dd>
            <dt>Section</dt><dd>{p.section ? `${p.section.name} · ${p.section.sem}` : '—'}</dd>
            <dt>Mentor</dt><dd>{p.mentor || 'Not assigned'}</dd>
          </dl>
          <p className="small faint mt-16">Your name, roll number and section are managed by the college office.</p>
          <PhoneForm initial={p.phone} />
        </div>
        <div className="card card-pad">
          <h3 className="card-section-label">Change password</h3>
          <PasswordForm />
        </div>
      </div>
    </>
  );
}

export default page(() => studentApi.profile(), Profile);
