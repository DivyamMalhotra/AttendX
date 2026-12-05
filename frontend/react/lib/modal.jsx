// Opens the app's dialog with form fields written in React. The dialog reads the values by each field's name.
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { openModal } from '../../public/js/components/modal.js';
import { html } from '../../public/js/utils/dom.js';

export function openFormModal(fields, options) {
  openModal({
    ...options,
    body: html`<form></form>`,
    onOpen(dialog) {
      const form = dialog.querySelector('form');
      flushSync(() => createRoot(form).render(fields));
      form.querySelector('input, select, textarea')?.focus();
    }
  });
}
