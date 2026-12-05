import { useState } from 'react';

/** A password box with a Show / Hide button. */
export default function PasswordInput(props) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="pw-wrap">
      <input {...props} data-pw-toggle="1" type={visible ? 'text' : 'password'} />
      <button type="button" className="pw-toggle" aria-pressed={visible}
        aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>
        {visible ? 'Hide' : 'Show'}
      </button>
    </span>
  );
}
