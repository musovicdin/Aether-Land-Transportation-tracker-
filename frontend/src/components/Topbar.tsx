import { ChevronDown, Clock, LogOut, Menu, Moon, Sun } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { useAuth } from '../hooks/useAuth'
import { useTheme } from '../hooks/useTheme'
import { ROLE_LABELS } from '../lib/roles'
import { Avatar } from './Avatar'
import { Button } from './Button'

export function Topbar({ onOpenSidebar }: { onOpenSidebar: () => void }) {
  const { session, logout } = useAuth()
  const { resolved, toggle } = useTheme()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return

    const onPointer = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }

    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  if (!session) return null

  const { user, company, role } = session

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/85 backdrop-blur-md">
      <div className="flex h-16 items-center gap-3 px-4 md:px-8">
        <Button
          variant="secondary"
          size="sm"
          aria-label="Open navigation"
          onClick={onOpenSidebar}
          className="px-2 lg:hidden"
          icon={<Menu size={18} aria-hidden />}
        />

        <p className="min-w-0 truncate text-sm font-semibold text-fg-heading lg:hidden">
          {company.name}
        </p>

        <p
          className="hidden items-center gap-1.5 rounded-full border border-border bg-surface-subtle px-2.5 py-1 text-xs text-fg-muted sm:inline-flex"
          title="Times across the app are shown in the company's time zone"
        >
          <Clock size={13} aria-hidden />
          Company time
          <span className="font-mono text-fg">{company.timezone}</span>
        </p>

        <div className="ml-auto flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={toggle}
            aria-label={resolved === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="px-2"
            icon={
              resolved === 'dark' ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />
            }
          />

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="flex items-center gap-2.5 rounded-xl py-1 pr-2 pl-1 hover:bg-surface-hover"
            >
              <Avatar firstName={user.firstName} lastName={user.lastName} size="sm" />
              <span className="hidden text-left sm:block">
                <span className="block text-sm font-medium text-fg-heading">
                  {user.firstName} {user.lastName}
                </span>
                <span className="block text-xs text-fg-muted">{ROLE_LABELS[role]}</span>
              </span>
              <ChevronDown size={16} aria-hidden className="text-fg-muted" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 z-40 mt-2 w-60 overflow-hidden rounded-xl border border-border bg-surface shadow-lg"
              >
                <div className="border-b border-border px-4 py-3">
                  <p className="truncate text-sm font-medium text-fg-heading">
                    {user.firstName} {user.lastName}
                  </p>
                  <p className="truncate text-xs text-fg-muted">{user.email}</p>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    void logout()
                  }}
                  className="flex w-full items-center gap-2.5 px-4 py-3 text-sm font-medium text-fg hover:bg-surface-hover"
                >
                  <LogOut size={16} aria-hidden />
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
