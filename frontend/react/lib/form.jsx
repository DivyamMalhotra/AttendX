// A dialog form described by a list of fields, so each screen only says WHAT it asks for.
import { openFormModal } from './modal.jsx';
import { readForm, requireFields } from '../../public/js/components/forms.js';
import { ApiError } from '../../public/js/api/client.js';

function Field({ f }) {
  const id = `fld-${f.name}`;
  const hint = f.hint && <div className="field-hint">{f.hint}</div>;
  if (f.type === 'checkbox') {
    return <><label className="check"><input type="checkbox" name={f.name} defaultChecked={Boolean(f.value)} /> {f.label}</label>{hint}</>;
  }
  const common = { id, name: f.name };
  let control;
  if (f.type === 'textarea') {
    control = <textarea {...common} rows={f.rows || 3} maxLength={f.max || 2000} placeholder={f.placeholder} defaultValue={f.value ?? ''} />;
  } else if (f.type === 'select') {
    control = <select {...common} defaultValue={f.value ?? undefined}>{(f.options || []).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
  } else if (f.type === 'file') {
    control = <input {...common} type="file" accept={f.accept} />;
  } else {
    control = <input {...common} type={f.type || 'text'} placeholder={f.placeholder} min={f.min} max={f.max} step={f.step}
      maxLength={f.maxlength || 200} autoComplete={f.type === 'password' ? 'new-password' : 'off'} defaultValue={f.value ?? ''} />;
  }
  return (
    <div className="field">
      {f.label && <label htmlFor={id}>{f.label}{!f.required && <span className="faint"> (optional)</span>}</label>}
      {control}
      {hint}
    </div>
  );
}

/** Two neighbouring fields marked `half` share one row. */
function Fields({ fields }) {
  const rows = [];
  for (let i = 0; i < fields.length; i += 1) {
    const f = fields[i];
    if (f.half && fields[i + 1]?.half) {
      rows.push(<div className="field-row" key={f.name}><Field f={f} /><Field f={fields[i + 1]} /></div>);
      i += 1;
    } else rows.push(<Field f={f} key={f.name} />);
  }
  return rows;
}

/** onSubmit(values) may throw: the message is shown inside the dialog, which stays open. */
export function openForm({ title, fields, submit = 'Save', intro, wide = false, onSubmit }) {
  const required = fields.filter(f => f.required && f.type !== 'checkbox').map(f => f.name);
  openFormModal(
    <>
      {intro && <p className="muted small" style={{ marginTop: 0 }}>{intro}</p>}
      <Fields fields={fields} />
    </>,
    {
      title, confirmText: submit, wide,
      async onConfirm(dialog, { showError }) {
        const missing = requireFields(dialog, required);
        if (missing) { showError(missing); return false; }
        try {
          return await onSubmit(readForm(dialog));
        } catch (err) {
          if (err instanceof ApiError) throw err;     // the dialog marks the wrong fields itself
          showError(err.message);
          return false;
        }
      }
    });
}
