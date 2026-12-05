// Connects a React screen to the app's router.
// Every screen is two things: load() fetches the data, View draws it.
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';

const mounted = new Map();   // container element -> React root

export function page(load, View) {
  return async function render(args) {
    const data = await load(args);          // the router shows a loading placeholder meanwhile
    mounted.forEach((root, element) => {    // free the screens that are no longer on the page
      if (element.isConnected) return;
      root.unmount();
      mounted.delete(element);
    });
    const root = createRoot(args.view);
    mounted.set(args.view, root);
    flushSync(() => root.render(<View {...args} data={data} />));
  };
}
