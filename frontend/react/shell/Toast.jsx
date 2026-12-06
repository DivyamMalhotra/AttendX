// Short messages at the bottom of the screen.
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

let root = null;
let messages = [];
let counter = 0;

function paint() {
  if (!root) {
    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  }
  flushSync(() => root.render(
    <div className="toast-region" role="status" aria-live="polite">
      {messages.map(m => <div key={m.id} className={`toast ${m.kind}`}>{m.text}</div>)}
    </div>
  ));
}

/** Shows a short message. kind: 'info' | 'success' | 'error'. */
export function toast(text, kind = 'info') {
  counter += 1;
  const id = counter;
  messages = [...messages, { id, text, kind }];
  paint();
  setTimeout(() => { messages = messages.filter(m => m.id !== id); paint(); }, kind === 'error' ? 5000 : 2800);
}
