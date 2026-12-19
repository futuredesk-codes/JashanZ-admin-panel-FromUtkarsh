import { useNavigate, useLocation } from 'react-router-dom'
import { useAdminAuth } from '../../context/AdminAuthContext'
import { usePermissions } from '../../context/PermissionsContext'
import { useReportCounts } from '../../utils/reportCounts'

const NAV_GROUPS = [
  {
    items: [
      { id: 'dashboard', pageId: 'dashboard', label: 'Dashboard', path: '/admin/dashboard', icon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/>
          <rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>
        </svg>
      )},
    ],
  },
  {
    label: 'MANAGEMENT',
    items: [
      { id: 'businesses', pageId: 'businesses', label: 'Businesses', path: '/admin/businesses', icon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>
        </svg>
      )},
      { id: 'customers', pageId: 'customers', label: 'Customers', path: '/admin/customers', icon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/>
          <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/>
        </svg>
      )},
      { id: 'creators', pageId: 'creators', label: 'Creators', path: '/admin/creators', icon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>
        </svg>
      )},
      { id: 'categories', pageId: 'categories', label: 'Categories', path: '/admin/categories', icon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/>
          <line x1="8" y1="18" x2="21" y2="18"/><circle cx="3" cy="6" r="1" fill="currentColor"/>
          <circle cx="3" cy="12" r="1" fill="currentColor"/><circle cx="3" cy="18" r="1" fill="currentColor"/>
        </svg>
      )},
      { id: 'coupons', pageId: 'coupons', label: 'Coupons', path: '/admin/coupons', icon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>
        </svg>
      )},
      { id: 'circles', pageId: 'circles', label: 'Event Circles', path: '/admin/circles', icon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>
        </svg>
      )},
      { id: 'content-moderation', pageId: 'contentModeration', label: 'Content Moderation', path: '/admin/content-moderation', icon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
        </svg>
      )},
      { id: 'feed-health', pageId: 'contentModeration', label: 'Feed Health', path: '/admin/feed-health', icon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
        </svg>
      )},
      { id: 'reported-users', pageId: 'contentModeration', label: 'Reported Users', path: '/admin/reported-users', icon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>
        </svg>
      )},
    ],
  },
  {
    label: 'TEAM',
    items: [
      { id: 'support-users', pageId: 'staff', label: 'Support Users', path: '/admin/support-users', icon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>
        </svg>
      )},
      { id: 'finance-users', pageId: 'staff', label: 'Finance Users', path: '/admin/finance-users', icon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/>
        </svg>
      )},
      { id: 'admanager-users', pageId: 'adManagerAccess', label: 'AdManager Users', path: '/admin/admanager-users', icon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 00-2-2H10a2 2 0 00-2 2v16"/>
        </svg>
      )},
    ],
  },
  {
    label: 'ANALYTICS',
    items: [
      { id: 'reports', pageId: 'reports', label: 'Reports', path: '/admin/reports', icon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/>
          <line x1="6" y1="20" x2="6" y2="14"/>
        </svg>
      )},
      { id: 'audit', pageId: 'auditLogs', label: 'Audit Logs', path: '/admin/audit', icon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/>
          <polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/>
          <line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>
        </svg>
      )},
      { id: 'security', pageId: 'security', label: 'Security', path: '/admin/security', icon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
        </svg>
      )},
      { id: 'settings', pageId: 'settings', label: 'Settings', path: '/admin/settings', icon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="3"/>
          <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/>
        </svg>
      )},
      { id: 'policies', pageId: 'policies', label: 'Policies', path: '/admin/policies', icon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/>
          <polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/>
          <line x1="16" y1="17" x2="8" y2="17"/>
        </svg>
      )},
    ],
  },
]

function NavContent({ groups, activeId, badges, onNavigate, onLogout }) {
  return (
    <div className="flex-1 flex flex-col min-h-0">
      <nav className="flex-1 px-3.5 py-2 overflow-y-auto no-scrollbar">
        {groups.map((group, gi) => (
          group.items.length === 0 ? null :
          <div key={gi} className={group.label && gi > 0 ? 'mt-4' : ''}>
            {group.label && (
              <p className="jz-nav-label">{group.label}</p>
            )}
            {group.items.map(({ id, label, path, icon: Icon }) => {
              const isActive = activeId === id
              return (
                <button
                  key={id}
                  onClick={() => onNavigate(path)}
                  className={`jz-nav-item ${isActive ? 'active' : ''}`}
                >
                  <span className="shrink-0"><Icon /></span>
                  <span className="truncate">{label}</span>
                  {badges[id] > 0 && (
                    <span className="ml-auto shrink-0 min-w-5 h-5 px-1.5 rounded-full bg-danger text-white text-[11px] font-bold flex items-center justify-center" title={`${badges[id]} waiting for review`}>
                      {badges[id] > 99 ? '99+' : badges[id]}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        ))}
      </nav>

      <div className="jz-sidebar-divider px-3.5 py-4 border-t">
        <button
          onClick={onLogout}
          className="jz-nav-item logout"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/>
          </svg>
          Logout
        </button>
      </div>
    </div>
  )
}

export default function AdminSidebar({ open, onClose }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { logout } = useAdminAuth()
  const { can } = usePermissions()
  const reportCounts = useReportCounts(can('contentModeration', 'READ'))
  const badges = { 'content-moderation': reportCounts.total }

  const visibleGroups = NAV_GROUPS.map(group => ({
    ...group,
    items: group.items.filter(item => can(item.pageId, 'READ')),
  }))
  const allItems = visibleGroups.flatMap(g => g.items)
  const activeId = allItems.find(item => pathname.startsWith(item.path))?.id ?? ''

  function handleNavigate(path) {
    navigate(path)
    onClose()
  }

  function handleLogout() {
    logout()
    navigate('/admin/login')
    onClose()
  }

  return (
    <>
      {/* ── Desktop sidebar ── */}
      <aside className="hidden lg:flex fixed left-0 top-0 h-screen w-[250px] jz-sidebar flex-col z-40">
        {/* Logo */}
        <div className="px-5 pt-6 pb-5 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="jz-brand-mark">
              <svg width="16" height="16" viewBox="0 0 99 90" fill="white">
                <path d="M63 0H76L63.271 15.5L79 22L99 67L88.5 63L57.933 22L2.5 89.5H0L63 0Z"/>
              </svg>
            </div>
            <div>
              <p className="jz-sidebar-brand font-bold text-base leading-none" style={{ fontFamily: "Space Grotesk, sans-serif" }}>Jashanz</p>
              <p className="text-[10.5px] mt-1 tracking-[.08em] uppercase" style={{ color: "var(--ink-faint)" }}>Admin Portal</p>
            </div>
          </div>
        </div>
        <NavContent groups={visibleGroups} activeId={activeId} badges={badges} onNavigate={handleNavigate} onLogout={handleLogout} />
      </aside>

      {/* ── Mobile bottom drawer ── */}
      {/* Backdrop */}
      <div
        className={`lg:hidden fixed inset-0 bg-black/50 z-40 transition-opacity duration-300 ${open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose}
      />

      {/* Drawer */}
      <div
        className={`lg:hidden fixed bottom-0 left-0 right-0 z-50 jz-sidebar rounded-t-3xl transition-transform duration-300 ease-out ${open ? 'translate-y-0' : 'translate-y-full'}`}
        style={{ maxHeight: '82vh' }}
      >
        {/* Pull handle */}
        <div className="flex justify-center pt-3 pb-1 shrink-0">
          <div className="jz-sidebar-pull w-10 h-1 rounded-full" />
        </div>

        {/* Logo row in drawer */}
        <div className="jz-sidebar-divider flex items-center justify-between px-5 py-3 border-b shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 bg-brand rounded-lg flex items-center justify-center shrink-0">
              <svg width="13" height="13" viewBox="0 0 99 90" fill="white">
                <path d="M63 0H76L63.271 15.5L79 22L99 67L88.5 63L57.933 22L2.5 89.5H0L63 0Z"/>
              </svg>
            </div>
            <div>
              <p className="jz-sidebar-brand font-black text-sm leading-none">Jashanz</p>
              <p className="jz-sidebar-sub text-[10px] uppercase tracking-wider">Admin Portal</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="jz-sidebar-close w-8 h-8 rounded-full flex items-center justify-center transition-colors"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        <div className="overflow-y-auto no-scrollbar" style={{ maxHeight: 'calc(82vh - 80px)' }}>
          <NavContent groups={visibleGroups} activeId={activeId} badges={badges} onNavigate={handleNavigate} onLogout={handleLogout} />
        </div>
      </div>
    </>
  )
}
