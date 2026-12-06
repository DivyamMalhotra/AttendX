// Opens the app's dialog with content written in React.
import { openModal } from '../shell/Dialog.jsx';

/** The content is an ordinary React element; it lives inside the dialog and is removed with it. */
export const openReactModal = (content, options) => openModal({ ...options, body: content });

/** A dialog with form fields. onConfirm reads the values by each field's name. */
export const openFormModal = (fields, options) => openReactModal(<form>{fields}</form>, options);
