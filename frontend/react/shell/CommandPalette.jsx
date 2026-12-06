// Command search (Ctrl/Cmd + K). It offers exactly what this person can do:
//  - every page of the menu they were given (so permissions are respected automatically),
//  - sign out,
//  - a live search of students and subjects where their role may search them, with the same calls the pages use.
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { Icon } from '../components/ui.jsx';
import { adminApi, facultyApi } from '../../public/js/api/endpoints.js';

export const SEARCH_HANDOFF = { students: 'attendx.q.students' };

const norm = s => String(s || '').toLowerCase();
function score(cmd, q) {
  if (!q) return 1;
  const label = norm(cmd.label);
  const hay = `${label} ${norm(cmd.group)} ${norm(cmd.hint)}`;
  if (label.startsWith(q)) return 4;
  if (label.includes(q)) return 3;
  return q.split(/\s+/).every(w => hay.includes(w)) ? 2 : 0;
}

function Palette({ user, local, searchStudents, searchSubjects, navigate, close }) {
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const [remote, setRemote] = useState([]);
  const input = useRef(null);
  const latest = useRef(0);
  const subjectCache = useRef(null);
  const q = norm(text.trim());

  const found = local.map(c => ({ c, s: score(c, q) })).filter(x => x.s).sort((a, b) => b.s - a.s).map(x => x.c).slice(0, q ? 8 : 12);
  const items = [...found, ...remote];
  const at = Math.min(active, Math.max(0, items.length - 1));
  const choose = c => { if (c) { close(); c.run(); } };

  useEffect(() => { input.current?.focus(); }, []);

  // students and subjects are looked up after a short pause in typing
  useEffect(() => {
    const mine = ++latest.current;
    if (q.length < 2) { setRemote([]); return undefined; }
    const timer = setTimeout(async () => {
      const out = [];
      try {
        if (searchStudents) {
          const { rows } = await adminApi.students({ q: text.trim(), limit: 5 });
          rows.forEach(s => out.push({
            id: `stu:${s.id}`, group: 'Students', label: s.name, hint: `${s.rollNo}${s.section ? ` · ${s.section.name}` : ''}`, icon: 'user',
            run: () => { try { sessionStorage.setItem(SEARCH_HANDOFF.students, s.rollNo); } catch (e) { /* the page just opens unfiltered */ } navigate('students'); }
          }));
        }
        if (searchSubjects) {
          if (!subjectCache.current) {
            if (user.role === 'teacher') subjectCache.current = (await facultyApi.subjects()).map(s => ({ id: s.id, name: s.name, where: `${s.section.name} · ${s.section.sem}`, route: `summary/${s.id}` }));
            else subjectCache.current = (await adminApi.sections()).flatMap(s => (s.subjects || []).map(x => ({ id: x._id, name: x.name, where: `${s.name} · ${s.sem}`, route: 'sections' })));
          }
          subjectCache.current.filter(s => norm(s.name).includes(q)).slice(0, 4)
            .forEach(s => out.push({ id: `sub:${s.id}`, group: 'Subjects', label: s.name, hint: s.where, icon: 'classes', run: () => navigate(s.route) }));
        }
      } catch (err) { /* a failed lookup only hides the extra results; pages still work */ }
      if (mine === latest.current) setRemote(out);
    }, 220);
    return () => clearTimeout(timer);
  }, [text]);

  function onKeyDown(e) {
    const n = Math.max(1, items.length);
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((at + 1) % n); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((at - 1 + n) % n); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(items[at]); }
    else if (e.key === 'Tab') { e.preventDefault(); input.current.focus(); }
  }

  const groups = [];
  items.forEach((c, i) => {
    let g = groups.find(x => x.name === c.group);
    if (!g) { g = { name: c.group, rows: [] }; groups.push(g); }
    g.rows.push({ c, i });
  });

  return (
    <div className="cmd-overlay" onMouseDown={e => { if (e.target === e.currentTarget) close(); }} onKeyDown={onKeyDown}>
      <div className="cmd" role="dialog" aria-modal="true" aria-label="Command search">
        <div className="cmd-field">
          <Icon name="search" />
          <input id="cmdInput" ref={input} type="text" role="combobox" aria-expanded="true" aria-controls="cmdList" aria-autocomplete="list" autoComplete="off" spellCheck="false"
            aria-activedescendant={items.length ? `cmd-${at}` : ''} value={text} onChange={e => { setText(e.target.value); setActive(0); }}
            placeholder={`Search pages${searchStudents ? ', students' : ''}${searchSubjects ? ' and subjects' : ''}…`} />
          <kbd>Esc</kbd>
        </div>
        <div className="cmd-list" id="cmdList" role="listbox" aria-label="Results">
          {groups.length ? groups.map(g => (
            <div role="group" aria-label={g.name} key={g.name}>
              <div className="cmd-group">{g.name}</div>
              {g.rows.map(({ c, i }) => (
                <div key={c.id} className={`cmd-item ${i === at ? 'active' : ''}`} role="option" id={`cmd-${i}`} aria-selected={i === at}
                  onClick={() => choose(c)} onMouseMove={() => { if (i !== at) setActive(i); }}>
                  <Icon name={c.icon || 'search'} /><span className="cmd-label">{c.label}</span>{c.hint && <span className="cmd-hint">{c.hint}</span>}
                </div>
              ))}
            </div>
          )) : <div className="cmd-empty">No match for “{text}”.</div>}
        </div>
        <div className="cmd-foot"><span><kbd>↑</kbd><kbd>↓</kbd> to move</span><span><kbd>Enter</kbd> to open</span></div>
      </div>
    </div>
  );
}

export function createCommandPalette({ user, nav, navigate, onSignOut }) {
  const can = p => (user.permissions || []).includes(p);
  const local = [
    ...nav.flatMap(g => g.items.map(i => ({ id: `go:${i.key}`, group: 'Go to', label: i.label, hint: g.section, icon: i.icon, run: () => navigate(i.route) }))),
    { id: 'act:signout', group: 'Account', label: 'Sign out', hint: 'End this session', icon: 'signout', run: onSignOut }
  ];
  const searchStudents = can('students.view') || can('students.manage') || user.role === 'admin';
  const searchSubjects = user.role === 'teacher' || searchStudents || can('roster.manage');

  let host = null;
  let root = null;
  let previous = null;

  function close() {
    if (!host) return;
    const h = host; const r = root;
    host = null; root = null;
    h.remove(); setTimeout(() => r.unmount());
    document.body.classList.remove('no-scroll');
    if (previous && previous.focus) previous.focus();
  }
  function open() {
    if (host) return;
    previous = document.activeElement;
    host = document.createElement('div');
    document.body.appendChild(host);
    document.body.classList.add('no-scroll');
    root = createRoot(host);
    flushSync(() => root.render(<Palette user={user} local={local} searchStudents={searchStudents} searchSubjects={searchSubjects} navigate={navigate} close={close} />));
  }

  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (host) close(); else open(); }
    else if (e.key === '/' && !host && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && !document.activeElement.isContentEditable) { e.preventDefault(); open(); }
  });
  return { open, close };
}
