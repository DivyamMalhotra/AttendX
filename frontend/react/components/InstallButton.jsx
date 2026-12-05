import { useEffect, useState } from 'react';
import { onInstallChange, promptInstall } from '../../public/js/services/install.js';

/** "Install app" button. It is shown only while the browser is offering to install the app. */
export default function InstallButton() {
  const [available, setAvailable] = useState(false);
  useEffect(() => onInstallChange(state => setAvailable(state.available)), []);
  return (
    <button type="button" id="installBtn" onClick={promptInstall} aria-label="Install the AttendX app on this device"
      className={`btn btn-outline btn-block install-login ${available ? '' : 'hidden'}`}>
      Install app
    </button>
  );
}
