import {
  BarChart3,
  ChevronLeft,
  LayoutDashboard,
  IdCard,
  MapPin,
  Package,
  Radar,
  Settings,
  Truck,
  type LucideIcon,
} from 'lucide-react'
import { NavLink } from 'react-router'

import type { CompanyRole } from '../types/auth'
import { cn } from '../lib/cn'

type NavItem = {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
  roles?: readonly CompanyRole[]
}

const SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Operations',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/transports', label: 'Transportation', icon: Package },
    ],
  },
  {
    title: 'Fleet & places',
    items: [
      { to: '/vehicles', label: 'Vehicles', icon: Truck },
      { to: '/drivers', label: 'Drivers', icon: IdCard },
      { to: '/locations', label: 'Locations', icon: MapPin },
    ],
  },
  {
    title: 'Tracking & reports',
    items: [
      { to: '/tracking', label: 'Transport Tracking', icon: Radar },
      { to: '/reports', label: 'Reports', icon: BarChart3 },
    ],
  },
  {
    title: 'Administration',
    items: [{ to: '/settings', label: 'Settings', icon: Settings, roles: ['company_admin'] }],
  },
]

export function Sidebar({
  collapsed,
  mobileOpen,
  onToggleCollapsed,
  onNavigate,
  hasRole,
}: {
  collapsed: boolean
  mobileOpen: boolean
  onToggleCollapsed: () => void
  onNavigate: () => void
  hasRole: (...roles: CompanyRole[]) => boolean
}) {
  return (
    <aside
      aria-label="Main navigation"
      className={cn(
        'fixed inset-y-0 left-0 z-50 flex flex-col border-r border-sidebar-border bg-sidebar px-3 transition-[width,transform] duration-200 lg:static lg:translate-x-0',
        collapsed ? 'w-sidebar-collapsed' : 'w-sidebar',
        mobileOpen ? 'translate-x-0' : '-translate-x-full',
      )}
    >
      <div
        className={cn(
          'flex h-16 shrink-0 items-center',
          collapsed ? 'justify-center' : 'justify-between',
        )}
      >
        <NavLink
          to="/"
          onClick={onNavigate}
          className="flex items-center gap-2.5 rounded-lg font-semibold text-fg-heading"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm">
            <Truck size={18} aria-hidden />
          </span>
          {!collapsed && <span className="text-base tracking-tight">Aether</span>}
        </NavLink>

        {!collapsed && (
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label="Collapse sidebar"
            className="hidden size-8 items-center justify-center rounded-lg border border-sidebar-border text-sidebar-fg hover:bg-sidebar-active lg:flex"
          >
            <ChevronLeft size={16} aria-hidden />
          </button>
        )}
      </div>

      <div className="no-scrollbar flex flex-1 flex-col gap-6 overflow-y-auto py-4">
        {SECTIONS.map((section) => {
          const items = section.items.filter((item) => !item.roles || hasRole(...item.roles))
          if (items.length === 0) return null

          return (
            <nav key={section.title} aria-label={section.title}>
              {!collapsed && (
                <h2 className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-fg-subtle uppercase">
                  {section.title}
                </h2>
              )}
              <ul className="flex flex-col gap-1">
                {items.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={onNavigate}
                      title={collapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                          collapsed && 'justify-center',
                          isActive
                            ? 'bg-sidebar-active text-sidebar-fg-active'
                            : 'text-sidebar-fg hover:bg-sidebar-active hover:text-sidebar-fg-active',
                        )
                      }
                    >
                      <item.icon size={20} aria-hidden className="shrink-0" />
                      {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </nav>
          )
        })}
      </div>

      {collapsed && (
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label="Expand sidebar"
          className="mb-4 hidden h-9 items-center justify-center rounded-lg border border-sidebar-border text-sidebar-fg hover:bg-sidebar-active lg:flex"
        >
          <ChevronLeft size={16} aria-hidden className="rotate-180" />
        </button>
      )}
    </aside>
  )
}
