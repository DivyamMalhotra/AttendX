import { useEffect, useRef, useState } from 'react';
import { toast } from '../../public/js/components/toast.js';

/** True when the signed-in user holds at least one of these permissions (the server checks again). */
export const can = (ctx, ...permissions) => permissions.some(p => (ctx.user.permissions || []).includes(p));

/** Filters that are remembered while the user moves between pages. `store` is a plain object. */
export function useFilters(store) {
  const [filters, setFilters] = useState({ ...store });
  const change = patch => {
    Object.assign(store, { page: 1 }, patch);
    setFilters({ ...store });
  };
  return [filters, change];
}

/** A list that is fetched again whenever `key` changes, or when reload() is called. */
export function useList(first, fetchList, key) {
  const [data, setData] = useState(first);
  const latest = useRef(0);
  const shown = useRef(JSON.stringify(key));

  async function reload() {
    const mine = ++latest.current;       // an older, slower answer must not replace a newer one
    try {
      const next = await fetchList();
      if (mine === latest.current) setData(next);
    } catch (err) { toast(err.message, 'error'); }
  }

  const text = JSON.stringify(key);
  useEffect(() => {
    if (text === shown.current) return undefined;
    shown.current = text;
    const wait = setTimeout(reload, 250);   // lets the user finish typing
    return () => clearTimeout(wait);
  }, [text]);

  return [data, reload];
}

/** Calls `handler` whenever the server pushes a live event of this type (only while the screen is shown). */
export function useLive(ctx, type, handler) {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => {
    let on = true;
    ctx.live.on(type, () => { if (on) latest.current(); });
    return () => { on = false; };
  }, []);
}
