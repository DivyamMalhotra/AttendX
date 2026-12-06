// The app's dialog window, written in React. Every screen opens dialogs through openModal() or confirmDialog().
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { ApiError } from '../../public/js/api/client.js';
import { applyFieldErrors, clearFieldErrors } from '../../public/js/components/forms.js';

const FooterSlot = createContext(null);
const ShowError = createContext(() => {});

/** Lets content inside a dialog show a message in the dialog's own error line. */
export const useDialogError = () => useContext(ShowError);

/** Buttons for a dialog that draws its own footer (used by the payment dialog). */
export function DialogFooter({ children }) {
  const slot = useContext(FooterSlot);
  return slot ? createPortal(children, slot) : null;
}

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** The body can be a React element, a function that returns one, or markup built by the older html`` helper, or a ready DOM node. */
function Body({ body, close }) {
  const holder = useRef(null);
  useLayoutEffect(() => { if (body instanceof Node && holder.current) holder.current.replaceChildren(body); }, []);
  if (typeof body === 'function') return body({ close });   // content that needs to close the dialog itself
  if (body instanceof Node) return <div ref={holder} style={{ display: 'contents' }} />;
  if (body && typeof body === 'object' && typeof body.s === 'string') return <div style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: body.s }} />;
  return body ?? null;
}

function Dialog({ spec, handle, close }) {
  const { title, body, confirmText = 'Save', cancelText = 'Cancel', onConfirm, wide = false, footer = true, dismissable = true, onOpen } = spec;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [slot, setSlot] = useState(null);
  const box = useRef(null);
  const overlay = useRef(null);

  useLayoutEffect(() => {
    handle.el = box.current;
    handle.setError = setError;
    const items = () => [...box.current.querySelectorAll(FOCUSABLE)].filter(e => !e.disabled && !e.hidden);
    (items().find(e => e.matches('input, select, textarea')) || items()[0])?.focus();
    function onKey(e) {
      if (e.key === 'Escape' && dismissable) close();
      if (e.key === 'Tab') {   // keep the Tab key inside the dialog
        const list = items();
        if (!list.length) return;
        const first = list[0]; const last = list[list.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
    document.addEventListener('keydown', onKey);
    if (onOpen) onOpen(box.current, { close, showError: setError });
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  async function confirm() {
    setError('');
    clearFieldErrors(box.current);
    setBusy(true);
    try {
      const result = await onConfirm(box.current, { showError: setError, close });
      if (result !== false) close();
    } catch (err) {
      if (err instanceof ApiError) { setError(err.message); applyFieldErrors(box.current, err.details); }
      else { setError('Something went wrong. Please try again.'); console.error(err); }
    } finally { setBusy(false); }
  }

  return (
    <div className="modal-overlay" ref={overlay} onMouseDown={e => { if (e.target === overlay.current && dismissable) close(); }}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby="modalTitle" ref={box}
        onSubmit={e => { e.preventDefault(); if (onConfirm && !busy) confirm(); }}>
        <div className="modal-header">
          <h3 id="modalTitle">{title}</h3>
          {dismissable && <button type="button" className="modal-close" data-close aria-label="Close dialog" onClick={close}>&times;</button>}
        </div>
        <div className="modal-body">
          <ShowError.Provider value={setError}><FooterSlot.Provider value={slot}><Body body={body} close={close} /></FooterSlot.Provider></ShowError.Provider>
          <div className="field-error modal-error" role="alert" hidden={!error}>{error}</div>
        </div>
        {footer === 'custom' && <div className="modal-footer" ref={setSlot} />}
        {footer === true && (
          <div className="modal-footer">
            {dismissable && <button type="button" className="btn btn-ghost" data-close onClick={close}>{cancelText}</button>}
            {onConfirm && <button type="button" className="btn btn-primary" data-confirm disabled={busy} onClick={confirm}>{busy ? <span className="spinner" /> : confirmText}</button>}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Opens a dialog.
 *  onConfirm(dialogElement, { showError, close }) may be async; return false (or throw) to keep the dialog open.
 *  A server error thrown inside is shown in the dialog and placed next to the matching form fields.
 *  footer: true (Cancel + confirm buttons), false (none) or 'custom' (the content draws it with <DialogFooter>).
 */
export function openModal(spec) {
  const previouslyFocused = document.activeElement;
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  const handle = { el: null, setError: () => {} };
  let closed = false;

  function close() {
    if (closed) return;
    closed = true;
    host.remove();                          // the window disappears at once
    setTimeout(() => root.unmount());       // React is told right after, never in the middle of its own update
    if (previouslyFocused && previouslyFocused.focus) previouslyFocused.focus();
    if (spec.onClose) spec.onClose();
  }

  flushSync(() => root.render(<Dialog spec={spec} handle={handle} close={close} />));
  return { close, el: handle.el, showError: message => handle.setError(message) };
}

/** Promise based confirmation prompt. Resolves true when confirmed. */
export function confirmDialog({ title = 'Please confirm', message, confirmText = 'Confirm', danger = false }) {
  return new Promise(resolve => {
    let settled = false;
    const done = value => { if (!settled) { settled = true; resolve(value); } };
    const modal = openModal({ title, body: <p style={{ margin: 0 }}>{message}</p>, confirmText, onConfirm: () => { done(true); }, onClose: () => done(false) });
    if (danger) modal.el.querySelector('[data-confirm]').classList.replace('btn-primary', 'btn-danger-soft');
  });
}
