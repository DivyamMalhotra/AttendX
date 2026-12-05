import { useState } from 'react';
import { page } from '../lib/page.jsx';
import { openForm } from '../lib/form.jsx';
import { adminApi } from '../../public/js/api/endpoints.js';
import { PageHeader, Empty, Icon } from '../components/ui.jsx';
import { readForm, applyFieldErrors, clearFieldErrors } from '../../public/js/components/forms.js';
import { toast } from '../../public/js/components/toast.js';
import { formatDate } from '../../public/js/utils/format.js';

function SettingsForm({ settings }) {
  const [error, setError] = useState('');

  async function save(event) {
    event.preventDefault();
    const form = event.target;
    setError('');
    clearFieldErrors(form);
    const v = readForm(form);
    try {
      await adminApi.updateSettings({ ...v, attendanceThreshold: Number(v.attendanceThreshold), attendanceEditWindowDays: Number(v.attendanceEditWindowDays) });
      toast('Settings saved.', 'success');
    } catch (err) {
      setError(err.message);
      applyFieldErrors(form, err.details);
    }
  }

  const check = (name, label) => <label className="check"><input type="checkbox" name={name} defaultChecked={settings[name]} /> {label}</label>;

  return (
    <form className="card card-pad" id="settingsForm" noValidate onSubmit={save}>
      <h3 className="card-section-label">Attendance &amp; duty leave</h3>
      <div className="field">
        <label htmlFor="thr">Required attendance (%)</label>
        <input id="thr" name="attendanceThreshold" type="number" min="1" max="100" step="1" defaultValue={settings.attendanceThreshold} />
        <div className="field-hint">Students below this in any subject get an alert. Exactly at the threshold is not a shortage.</div>
      </div>
      <div className="field">
        <label htmlFor="pol">Approved duty leave counts as…</label>
        <select id="pol" name="dutyLeavePolicy" defaultValue={settings.dutyLeavePolicy}>
          <option value="exclude">Excluded — missed classes on duty leave days are removed from the total</option>
          <option value="count_present">Present — missed classes on duty leave days count as attended</option>
        </select>
      </div>
      {check('allowResubmitAfterRejection', 'Students may re-apply for the same dates after a rejection')}
      <div className="field">
        <label htmlFor="win">Faculty correction window (days)</label>
        <input id="win" name="attendanceEditWindowDays" type="number" min="0" max="365" defaultValue={settings.attendanceEditWindowDays} />
        <div className="field-hint">Faculty can mark or correct attendance up to this many days back. Administrators have no limit.</div>
      </div>
      <h3 className="card-section-label mt-24">Fees</h3>
      {check('allowPartialPayments', 'Allow part payments of a semester fee')}
      {error && <div className="field-error" id="settingsError" role="alert">{error}</div>}
      <button type="submit" className="btn btn-primary">Save settings</button>
      <p className="small muted mt-16">Changing the threshold or duty leave policy re-checks every student immediately.</p>
    </form>
  );
}

function newSession(refresh) {
  openForm({
    title: 'New academic session', submit: 'Create',
    fields: [
      { name: 'name', label: 'Name', required: true, placeholder: '2026-27', maxlength: 30 },
      { name: 'startDate', type: 'date', label: 'Starts', required: true, half: true },
      { name: 'endDate', type: 'date', label: 'Ends', required: true, half: true },
      { name: 'isCurrent', type: 'checkbox', label: 'Make this the current session', value: true }
    ],
    async onSubmit(v) { await adminApi.createAcademicSession(v); toast('Session created.', 'success'); refresh(); }
  });
}

function Settings({ data, refresh }) {
  const [{ settings, college }, sessions] = data;

  async function makeCurrent(id) {
    try { await adminApi.setCurrentSession(id); toast('Current session updated.', 'success'); refresh(); } catch (err) { toast(err.message, 'error'); }
  }

  return (
    <>
      <PageHeader title="Settings" subtitle={`${college.name} · code ${college.code}`} />
      <div className="grid-2">
        <SettingsForm settings={settings} />
        <div className="card">
          <div className="card-title">
            <span>Academic sessions</span>
            <button type="button" className="btn btn-outline btn-sm" id="newSession" onClick={() => newSession(refresh)}><Icon name="plus" /> New session</button>
          </div>
          {sessions.length ? sessions.map(s => (
            <div className="list-row" key={s._id}>
              <div>
                <div className="strong">{s.name} {s.isCurrent && <span className="badge badge-blue">Current</span>}</div>
                <div className="small muted">{formatDate(s.startDate)} – {formatDate(s.endDate)}</div>
              </div>
              {!s.isCurrent && <button type="button" className="btn btn-outline btn-sm" onClick={() => makeCurrent(s._id)}>Make current</button>}
            </div>
          )) : <Empty>No academic sessions yet. Create one to start assigning fees.</Empty>}
        </div>
      </div>
    </>
  );
}

export default page(() => Promise.all([adminApi.settings(), adminApi.academicSessions()]), Settings);
