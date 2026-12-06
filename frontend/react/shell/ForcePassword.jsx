// Shown when an administrator has issued a temporary password; it cannot be dismissed.
import { openModal } from './Dialog.jsx';
import { toast } from './Toast.jsx';
import { authApi } from '../../public/js/api/endpoints.js';
import { readForm, requireFields } from '../../public/js/components/forms.js';

export function forceNewPassword() {
  return new Promise(resolve => {
    const modal = openModal({
      title: 'Choose a new password', confirmText: 'Update password', dismissable: false,
      body: (
        <>
          <p className="muted small" style={{ marginTop: 0 }}>Your account uses a temporary password. Set your own password to continue.</p>
          <form>
            <div className="field"><label htmlFor="cp0">Current (temporary) password</label><input id="cp0" name="currentPassword" type="password" autoComplete="current-password" required /></div>
            <div className="field"><label htmlFor="cp1">New password</label><input id="cp1" name="newPassword" type="password" autoComplete="new-password" required />
              <div className="field-hint">At least 8 characters, with letters and a number.</div></div>
            <div className="field"><label htmlFor="cp2">Repeat new password</label><input id="cp2" name="repeat" type="password" autoComplete="new-password" required /></div>
          </form>
        </>
      ),
      onConfirm: async el => {
        const v = readForm(el);
        const missing = requireFields(el, ['currentPassword', 'newPassword', 'repeat']);
        if (missing) { modal.showError(missing); return false; }
        if (v.newPassword !== v.repeat) { modal.showError('The new passwords do not match.'); return false; }
        await authApi.changePassword({ currentPassword: v.currentPassword, newPassword: v.newPassword });
        toast('Password updated.', 'success');
        resolve();
      }
    });
  });
}
