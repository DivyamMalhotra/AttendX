// Opens the app's dialog with content written in React.
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { openModal } from '../../public/js/components/modal.js';
import { html } from '../../public/js/utils/dom.js';

/** Draws a React element inside the dialog and removes it properly when the dialog closes. */
export function openReactModal(content, options) {
  return openModal({
    ...options,
    body: html`<div data-react></div>`,
    onOpen(dialog) {
      const root = createRoot(dialog.querySelector('[data-react]'));
      flushSync(() => root.render(content));
      dialog.querySelector('input, select, textarea')?.focus();
      const watch = new MutationObserver(() => {
        if (document.body.contains(dialog)) return;
        watch.disconnect();
        root.unmount();       // stops timers started by the content
      });
      watch.observe(document.body, { childList: true });
    }
  });
}

/** A dialog with form fields. onConfirm reads the values by each field's name. */
export const openFormModal = (fields, options) => openReactModal(<form>{fields}</form>, options);
