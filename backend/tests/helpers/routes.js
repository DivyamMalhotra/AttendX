/** Every route the Express app registers, discovered from the router (so new routes are covered automatically). */
function listRoutes(app) {
  const out = [];
  const clean = src => src.replace(/^\^/, '').replace(/\\\/\?\(\?=\\\/\|\$\)/g, '').replace(/\(\?:\\\/\(\[\^\/\]\+\?\)\)/g, '/:p').replace(/\\\//g, '/').replace(/\$$/, '');
  const walk = (stack, prefix) => {
    for (const l of stack) {
      if (l.route) for (const m of Object.keys(l.route.methods)) out.push({ method: m.toUpperCase(), path: (prefix + l.route.path).replace(/\/+/g, '/') });
      else if (l.name === 'router' && l.handle.stack) walk(l.handle.stack, prefix + (l.regexp.fast_slash ? '' : clean(l.regexp.source)));
    }
  };
  walk(app._router.stack, '');
  return out.filter(r => r.path.startsWith('/api/'));
}

module.exports = { listRoutes };
