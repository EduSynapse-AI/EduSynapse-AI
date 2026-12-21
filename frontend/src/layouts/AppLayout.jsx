import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import ChatWidget from '../components/ChatWidget.jsx';
import { canAccess, portalLabel, roleLabel } from '../utils/permissions.js';

const NAV = [
  { group: 'Overview', to: '/dashboard', label: 'Dashboard', icon: '📊' },
  { group: 'Overview', to: '/reports', label: 'Branch Reports', icon: '📈' },
  { group: 'Management', to: '/branches', label: 'Branches', icon: '🏢' },
  { group: 'Management', to: '/students', label: 'Students', icon: '🎓' },
  { group: 'Management', to: '/faculty', label: 'Faculty', icon: '👩‍🏫' },
  { group: 'Management', to: '/courses', label: 'Courses', icon: '📚' },
  { group: 'Management', to: '/admissions', label: 'Admissions', icon: '📥' },
  { group: 'Management', to: '/resources', label: 'Resources', icon: '🧰' },
  { group: 'Management', to: '/expenses', label: 'Expenses', icon: '💳' },
  { group: 'Academics', to: '/attendance', label: 'Attendance', icon: '🗓️' },
  { group: 'Academics', to: '/assessments', label: 'Assessments', icon: '📝' },
  { group: 'Academics', to: '/alerts', label: 'Academic Alerts', icon: '⚠️' },
  { group: 'Academics', to: '/notifications', label: 'Parent Notifications', icon: '✉️' },
  { group: 'Intelligence', to: '/forecasts', label: 'Forecasts', icon: '🔮' },
  { group: 'Intelligence', to: '/simulations', label: 'Digital Twin', icon: '🧪' },
  { group: 'Intelligence', to: '/ai-center', label: 'AI Center', icon: '🤖' },
  { group: 'Administration', to: '/users', label: 'User Accounts', icon: '👤' },
];

/** Bell for administrators: number of high-priority AI recommendations waiting for a decision. */
function AlertBell({ role }) {
  const nav = useNavigate();
  const loc = useLocation();
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (role !== 'ADMIN') return undefined;
    let live = true;
    api.get('/ai/overview').then((o) => live && setCount(o.highPriorityPending || 0)).catch(() => {});
    return () => { live = false; };
  }, [role, loc.pathname]);
  if (role !== 'ADMIN') return null;
  return (
    <button onClick={() => nav('/ai-center')} className="relative rounded-xl p-2 text-lg hover:bg-navy-raised" aria-label={`${count} high-priority AI recommendations waiting`} title="High-priority AI recommendations waiting for review">
      🔔{count > 0 && <span className="absolute -right-0.5 -top-0.5 min-w-[1.1rem] rounded-full bg-rose-500 px-1 text-center text-[10px] font-bold leading-[1.1rem] text-white">{count}</span>}
    </button>
  );
}

export default function AppLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => { setOpen(false); setMenu(false); }, [loc.pathname]);
  useEffect(() => {
    const h = (e) => menuRef.current && !menuRef.current.contains(e.target) && setMenu(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const items = NAV.filter((n) => canAccess(user.role, n.to));
  const current = items.find((n) => loc.pathname.startsWith(n.to));
  const initials = user.name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 py-5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet to-cyan font-bold shadow-glow">E</div>
        <div><p className="font-semibold leading-tight">EduSynapse <span className="text-cyan">AI</span></p><p className="text-[11px] text-ink-muted">{portalLabel(user.role)}</p></div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-3" aria-label="Main">
        {items.map((n, i) => (
          <div key={n.to}>
            {(i === 0 || items[i - 1].group !== n.group) && <p className="px-3 pb-1 pt-4 text-[10px] font-semibold uppercase tracking-wider text-ink-muted/70">{n.group}</p>}
            <NavLink to={n.to} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-violet/20 text-white ring-1 ring-violet/40' : 'text-ink-muted hover:bg-navy-raised hover:text-ink'}`}>
              <span className="w-5 text-center">{n.icon}</span>{n.label}
            </NavLink>
          </div>
        ))}
      </nav>
    </div>
  );

  return (
    <div className="flex h-full bg-navy">
      <aside className="hidden w-64 shrink-0 border-r border-navy-line bg-navy-surface lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden"><div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <aside className="absolute left-0 top-0 h-full w-64 border-r border-navy-line bg-navy-surface shadow-2xl">{sidebar}</aside></div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-navy-line bg-navy-surface/80 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button className="rounded-lg p-2 text-ink-muted hover:bg-navy-raised lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">☰</button>
            <p className="text-sm text-ink-muted">{current?.label || 'EduSynapse AI'}</p>
          </div>
          <div className="flex items-center gap-2"><AlertBell role={user.role} />
          <div className="relative" ref={menuRef}>
            <button onClick={() => setMenu(!menu)} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-navy-raised" aria-haspopup="menu" aria-expanded={menu}>
              <div className="hidden text-right sm:block"><p className="text-sm font-medium leading-tight">{user.name}</p><p className="text-xs text-ink-muted">{roleLabel(user.role)}</p></div>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-violet to-cyan text-sm font-semibold">{initials}</span>
            </button>
            {menu && (
              <div role="menu" className="card absolute right-0 z-30 mt-2 w-64 p-2 shadow-2xl">
                <div className="border-b border-navy-line px-3 py-2"><p className="text-sm font-medium">{user.name}</p><p className="break-all text-xs text-ink-muted">{user.email}</p>
                  <p className="mt-1 text-xs text-cyan">{roleLabel(user.role)}{user.branchName ? ` · ${user.branchName}` : ''}</p></div>
                <button role="menuitem" onClick={() => { logout(); nav('/login', { replace: true }); }} className="mt-1 w-full rounded-lg px-3 py-2 text-left text-sm text-rose-300 hover:bg-rose-500/10">Sign out</button>
              </div>
            )}
          </div>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6"><div className="mx-auto max-w-7xl"><Outlet /></div></main>
      </div>
      <ChatWidget />
    </div>
  );
}
