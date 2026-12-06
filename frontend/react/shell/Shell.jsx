// The frame of every signed-in page: header with workspace tabs, search, bell and profile, the row of pages beneath it,
// the phone bottom bar and its "More" sheet. The page itself is drawn into <main id="mainContent"> by the router.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { Icon } from '../components/ui.jsx';
import { initials } from '../../public/js/utils/format.js';

const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const SHORTCUT = IS_MAC ? '⌘K' : 'Ctrl K';
const count = n => (n > 99 ? '99+' : n || '');

/** The two things that change after the first draw: which page is open, and the numbers on badges. */
function createStore() {
  let state = { active: null, counts: {} };
  const listeners = new Set();
  return {
    get: () => state,
    set(patch) { state = { ...state, ...patch }; listeners.forEach(l => l()); },
    subscribe(l) { listeners.add(l); return () => listeners.delete(l); }
  };
}

function Shell({ user, nav, store, bellRoute, onSignOut, onOpenCommand }) {
  const { active, counts } = useSyncExternalStore(store.subscribe, store.get);
  const [menu, setMenu] = useState(null);       // 'switch' | 'profile' | null
  const [sheet, setSheet] = useState(false);
  const menuRef = useRef(null);

  // each group of the menu is one workspace (a tab)
  const workspaces = nav.map((g, i) => ({ id: `w${i}`, name: g.section || 'Workspace', items: g.items }));
  const current = workspaces.find(w => w.items.some(i => i.key === active)) || workspaces[0];
  const first = w => w.items[0].route;
  const iconOf = w => w.items[0].icon || 'grid';
  const bell = (counts.notifications || 0) + (counts.announcements || 0);

  useEffect(() => {
    const item = current.items.find(i => i.key === active);
    if (item) document.title = `${item.label} — AttendX`;
  }, [active]);

  useEffect(() => {
    const onClick = e => { if (!e.target.closest('.menu, .switch-btn, .profile-btn')) setMenu(null); };
    const onKey = e => { if (e.key === 'Escape') { setMenu(null); setSheet(false); } };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); };
  }, []);
  useEffect(() => { if (menu) menuRef.current?.querySelector('.menu:not(.hidden) .menu-item')?.focus(); }, [menu]);
  useEffect(() => { document.body.classList.toggle('no-scroll', sheet); }, [sheet]);

  const toggle = name => e => { e.stopPropagation(); setMenu(menu === name ? null : name); };
  const openSearch = () => { setMenu(null); if (onOpenCommand) onOpenCommand(); };
  const on = w => (w.id === current.id ? 'active' : '');
  const here = w => (w.id === current.id ? { 'aria-current': 'page' } : {});

  return (
    <>
      <a className="skip-link" href="#mainContent">Skip to content</a>
      <header className={`hdr ${current.items.length > 1 ? 'has-sub' : ''}`} id="hdr">
        <div className="hdr-in" ref={menuRef}>
          <a className="wordmark" href={`#${first(workspaces[0])}`} aria-label="AttendX home"><span className="brand-mark"><Icon name="logo" /></span><span className="wm-text">AttendX</span></a>
          <div className="switcher" id="switcher">
            <button type="button" className="switch-btn" id="switchBtn" aria-haspopup="menu" aria-expanded={menu === 'switch'} onClick={toggle('switch')}>
              <span className="switch-label" id="switchLabel">{current.name}</span><Icon name="chevron" />
            </button>
            <div className={`menu ${menu === 'switch' ? '' : 'hidden'}`} id="switchMenu" role="menu" aria-label="Workspaces">
              <div className="menu-head"><div className="strong">{user.collegeName}</div><div className="small muted">Switch workspace</div></div>
              {workspaces.map(w => (
                <a key={w.id} className={`menu-item ${on(w)}`} role="menuitem" href={`#${first(w)}`} onClick={() => setMenu(null)}>
                  <Icon name={iconOf(w)} /><span>{w.name}</span><span className="menu-sub">{w.items.length}</span>
                </a>
              ))}
            </div>
          </div>
          <nav className="ws-tabs" aria-label="Workspaces">
            {workspaces.map(w => <a key={w.id} className={`ws-tab ${on(w)}`} href={`#${first(w)}`} {...here(w)}>{w.name}<span className="tab-dot hidden" /></a>)}
          </nav>
          <div className="hdr-actions">
            <button type="button" className="cmd-trigger" id="cmdBtn" aria-label="Open command search" aria-keyshortcuts="Control+K Meta+K" onClick={openSearch}>
              <Icon name="search" /><span className="cmd-text">Search or jump to…</span><kbd>{SHORTCUT}</kbd>
            </button>
            {user.role === 'student' && (
              <button type="button" className="install-btn hidden" id="installBtn" title="Install AttendX on this device" aria-label="Install the AttendX app"><Icon name="download" /><span>Install app</span></button>
            )}
            {bellRoute && <a className="icon-btn bell" href={`#${bellRoute}`} aria-label="Notifications"><Icon name="bell" /><span className={`bell-count ${bell ? '' : 'hidden'}`} id="bellCount">{count(bell)}</span></a>}
            <div className="profile">
              <button type="button" className="profile-btn" id="profileBtn" aria-haspopup="menu" aria-expanded={menu === 'profile'} aria-label="Account menu" onClick={toggle('profile')}>
                <span className="avatar" aria-hidden="true">{initials(user.name)}</span>
                <span className="profile-text"><span className="profile-name">{user.name}</span><span className="profile-role">{user.title}</span></span>
              </button>
              <div className={`menu ${menu === 'profile' ? '' : 'hidden'}`} id="profileMenu" role="menu">
                <div className="menu-head"><div className="strong">{user.name}</div><div className="small muted">{user.email}</div><div className="small muted">{user.title} · {user.collegeName}</div></div>
                <button type="button" className="menu-item" role="menuitem" id="cmdItem" onClick={openSearch}><Icon name="search" /><span>Command search</span><kbd>{SHORTCUT}</kbd></button>
                <button type="button" className="menu-item" role="menuitem" id="signOutBtn" onClick={onSignOut}><Icon name="signout" /><span>Sign out</span></button>
              </div>
            </div>
          </div>
        </div>
        <nav className="subnav" id="subnav" aria-label="Section">
          {current.items.length > 1 && (
            <div className="subnav-in">
              {current.items.map(i => (
                <a key={i.key} className={`sub-link ${i.key === active ? 'active' : ''}`} href={`#${i.route}`} data-nav={i.key} {...(i.key === active ? { 'aria-current': 'page' } : {})}>
                  {i.label}<span className={`nav-count ${counts[i.key] ? '' : 'hidden'}`} data-badge={i.key}>{count(counts[i.key])}</span>
                </a>
              ))}
            </div>
          )}
        </nav>
      </header>
      <main className="main" id="mainContent" tabIndex={-1} />
      <nav className="bottom-nav" id="bottomNav" aria-label="Workspaces">
        {workspaces.slice(0, 4).map(w => <a key={w.id} className={`bn-item ${on(w)}`} href={`#${first(w)}`} {...here(w)}><Icon name={iconOf(w)} /><span>{w.name}</span></a>)}
        {workspaces.length > 4 && (
          <button type="button" className={`bn-item ${workspaces.indexOf(current) >= 4 ? 'active' : ''}`} id="bnMore" aria-haspopup="dialog" onClick={() => setSheet(true)}><Icon name="menu" /><span>More</span></button>
        )}
      </nav>
      <div className={`sheet-scrim ${sheet ? '' : 'hidden'}`} id="sheetScrim" onClick={() => setSheet(false)} />
      <div className={`sheet ${sheet ? '' : 'hidden'}`} id="moreSheet" role="dialog" aria-modal="true" aria-label="More workspaces">
        <div className="sheet-grip" aria-hidden="true" />
        {workspaces.slice(4).map(w => (
          <div className="sheet-group" key={w.id}>
            <div className="nav-section-label">{w.name}</div>
            {w.items.map(i => <a key={i.key} className="sheet-link" href={`#${i.route}`} onClick={() => setSheet(false)}><Icon name={i.icon} /><span>{i.label}</span></a>)}
          </div>
        ))}
      </div>
    </>
  );
}

/**
 * Draws the frame into `root` and returns how the rest of the app talks to it:
 *  outlet (where pages go), setActive(menuKey) and setBadge(menuKey, number).
 */
export function renderShell(root, options) {
  const store = createStore();
  flushSync(() => createRoot(root).render(<Shell {...options} store={store} />));
  return {
    outlet: root.querySelector('#mainContent'),
    setActive: key => store.set({ active: key }),
    setBadge: (key, number) => store.set({ counts: { ...store.get().counts, [key]: number } })
  };
}
