import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { classNames } from '@/shared/utils/classNames'
import { Link, NavLink, type NavLinkRenderProps, useLocation, useNavigate } from 'react-router-dom'
import {
  FileText,
  Users,
  Settings,
  HelpCircle,
  ChevronDown,
  Menu,
  Store,
  User,
  LogOut,
  X,
  Trophy,
  Medal,
  Camera,
  Compass,
} from 'lucide-react'
import { useMessageAlerts } from '@/features/messaging/hooks/useMessageAlerts'
import { useNotifications } from '@/features/notifications/hooks/useNotifications'
import { useAuthSession } from '@/shared/context/useAuthSession'
import logo from '@/assets/logo.svg'
import { useUserRole } from '@/shared/context/useUserRole'
import { roleLabel } from '@/shared/lib/role/roleStorage'
import { IntentFab } from '@/shared/ui/fab/IntentFab'
import { manageModal } from '@/shared/ui/modal/modalFocus'

const DashboardIcon = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M14.1667 11.6667V16.6667M11.6667 14.1667H16.6667M5 8.33333H6.66667C7.58714 8.33333 8.33333 7.58714 8.33333 6.66667V5C8.33333 4.07952 7.58714 3.33333 6.66667 3.33333H5C4.07952 3.33333 3.33333 4.07952 3.33333 5V6.66667C3.33333 7.58714 4.07952 8.33333 5 8.33333ZM13.3333 8.33333H15C15.9205 8.33333 16.6667 7.58714 16.6667 6.66667V5C16.6667 4.07952 15.9205 3.33333 15 3.33333H13.3333C12.4129 3.33333 11.6667 4.07952 11.6667 5V6.66667C11.6667 7.58714 12.4129 8.33333 13.3333 8.33333ZM5 16.6667H6.66667C7.58714 16.6667 8.33333 15.9205 8.33333 15V13.3333C8.33333 12.4129 7.58714 11.6667 6.66667 11.6667H5C4.07952 11.6667 3.33333 12.4129 3.33333 13.3333V15C3.33333 15.9205 4.07952 16.6667 5 16.6667Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

const MessageIcon = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 17 17" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M10.1667 11V12.6667C10.1667 12.8877 10.0789 13.0996 9.92259 13.2559C9.76631 13.4122 9.55435 13.5 9.33333 13.5H3.5L1 16V7.66667C1 7.44565 1.0878 7.23369 1.24408 7.07741C1.40036 6.92113 1.61232 6.83333 1.83333 6.83333H3.5M16 10.1667L13.5 7.66667H7.66667C7.44565 7.66667 7.23369 7.57887 7.07741 7.42259C6.92113 7.26631 6.83333 7.05435 6.83333 6.83333V1.83333C6.83333 1.61232 6.92113 1.40036 7.07741 1.24408C7.23369 1.0878 7.44565 1 7.66667 1H15.1667C15.3877 1 15.5996 1.0878 15.7559 1.24408C15.9122 1.40036 16 1.61232 16 1.83333V10.1667Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

const BellIcon = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size + 4} viewBox="0 0 18 22" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M9.01383 0.768566C5.62189 0.768566 2.86529 3.52516 2.86529 6.9171V9.87864C2.86529 10.5037 2.59886 11.4568 2.28118 11.9896L1.10271 13.9469C0.375137 15.1561 0.877267 16.4986 2.20945 16.9495C6.62615 18.4251 11.3913 18.4251 15.808 16.9495C17.0479 16.5396 17.591 15.0742 16.9147 13.9469L15.7362 11.9896C15.4288 11.4568 15.1624 10.5037 15.1624 9.87864V6.9171C15.1624 3.53541 12.3955 0.768566 9.01383 0.768566Z" stroke="currentColor" strokeWidth="1.53713" strokeMiterlimit="10" strokeLinecap="round" />
    <path d="M12.0881 17.3184C12.0881 19.0092 10.7047 20.3926 9.01384 20.3926C8.17354 20.3926 7.39473 20.0442 6.84136 19.4908C6.28799 18.9375 5.93958 18.1587 5.93958 17.3184" stroke="currentColor" strokeWidth="1.53713" strokeMiterlimit="10" />
  </svg>
)

interface AppShellProps {
  readonly children: ReactNode
}

function navLinkClassName({ isActive }: NavLinkRenderProps): string {
  return classNames(
    'group flex min-h-11 items-center gap-3 rounded-tc-md px-3 py-3 text-sm leading-5 font-medium transition [&>svg]:shrink-0',
    isActive
      ? 'bg-tc-brand-hover text-white'
      : 'text-tc-brand-onDeep hover:bg-tc-brand-hover/60 hover:text-white',
  )
}

export function AppShell({ children }: AppShellProps) {
  const { user } = useAuthSession()
  return <AccountShell key={user?.id ?? 'anonymous'}>{children}</AccountShell>
}

function AccountShell({ children }: AppShellProps) {
  const { unreadCount, isLoading } = useNotifications()
  const { unreadMessagesCount } = useMessageAlerts()
  const { user, logout } = useAuthSession()
  const { role, setRole } = useUserRole()
  const location = useLocation()
  const navigate = useNavigate()
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false)
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const profileMenuRef = useRef<HTMLDivElement | null>(null)
  const profileMenuTriggerRef = useRef<HTMLButtonElement>(null)
  const mobileSidebarOverlayRef = useRef<HTMLDivElement>(null)
  const mobileSidebarRef = useRef<HTMLDivElement>(null)
  const mainContentRef = useRef<HTMLElement>(null)

  function onRoleChange(nextRole: 'spotter' | 'collector' | 'donor') {
    if (role === nextRole) {
      setIsMobileSidebarOpen(false)
      return
    }

    setRole(nextRole)
    if (nextRole === 'spotter') {
      navigate('/map')
    } else {
      navigate('/dashboard')
    }
  }

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (!profileMenuRef.current) {
        return
      }

      if (!profileMenuRef.current.contains(event.target as Node)) {
        setIsProfileMenuOpen(false)
      }
    }

    document.addEventListener('mousedown', handleOutsideClick)

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
    }
  }, [])

  useLayoutEffect(() => {
    const overlay = mobileSidebarOverlayRef.current
    const dialog = mobileSidebarRef.current
    if (!isMobileSidebarOpen || !overlay || !dialog) return
    const desktop = window.matchMedia('(min-width: 768px)')
    const close = () => setIsMobileSidebarOpen(false)
    if (desktop.matches) {
      close()
      return
    }
    const releaseModal = manageModal({ overlay, dialog, close })
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) close()
    }
    desktop.addEventListener('change', closeOnDesktop)
    return () => {
      desktop.removeEventListener('change', closeOnDesktop)
      releaseModal()
    }
  }, [isMobileSidebarOpen])

  const initials = `${user?.firstName?.[0] ?? 'P'}${user?.lastName?.[0] ?? ''}`.toUpperCase()
  const isPartnerUser = (user?.roles ?? []).some(
    (userRole) => userRole.toLowerCase() === 'partner',
  )
  const isPartnerArea =
    isPartnerUser &&
    location.pathname.startsWith('/partner')
  const isFoundItemsPostRoute = location.pathname === '/found-items/post'
  const showIntentFab = !isFoundItemsPostRoute && !isPartnerArea
  const profileShopAction = isPartnerUser
    ? isPartnerArea
      ? { label: 'Back to Marketplace', path: '/dashboard' }
      : { label: 'Go to Shop', path: '/partner' }
    : { label: 'Become a partner', path: '/partner/onboard' }
  const onSidebarNavigate = () => {
    if (isMobileSidebarOpen) {
      setIsMobileSidebarOpen(false)
    }
  }

  const sidebarNavigation = isPartnerArea ? (
    <nav className="flex flex-1 flex-col gap-0 overflow-visible">
      <div className="flex flex-col gap-1">
        <NavLink className={navLinkClassName} to="/partner" end onClick={onSidebarNavigate}>
          <DashboardIcon />
          <span>Dashboard</span>
        </NavLink>
        <NavLink className={navLinkClassName} to="/partner/items" onClick={onSidebarNavigate}>
          <FileText size={20} />
          <span>Items</span>
        </NavLink>
      </div>

      <div className="mx-0 my-4 h-px shrink-0 bg-tc-brand-deepLine" />

      <div className="flex flex-col gap-1">
        <NavLink className={navLinkClassName} to="/partner/notifications" onClick={onSidebarNavigate}>
          {({ isActive }) => (
            <>
              <div className="relative flex items-center justify-center">
                <BellIcon />
                {!isLoading && unreadCount > 0 && (
                  <span
                    className={classNames(
                      'absolute -right-1.5 top-0 inline-block h-2 w-2 rounded-full border-[1.5px] bg-tc-shell-notify',
                      isActive ? 'border-tc-brand-hover' : 'border-tc-brand-deep',
                    )}
                  />
                )}
              </div>
              <span>Notifications</span>
            </>
          )}
        </NavLink>
        <NavLink className={navLinkClassName} to="/partner/settings" onClick={onSidebarNavigate}>
          <Settings size={20} />
          <span>Settings</span>
        </NavLink>
        <NavLink className={navLinkClassName} to="/partner/support" onClick={onSidebarNavigate}>
          <HelpCircle size={20} />
          <span>Support & FAQs</span>
        </NavLink>
      </div>

      <div className="mt-auto pt-4">
        <button
          type="button"
          className="inline-flex min-h-[52px] w-full items-center justify-center rounded-tc-md border border-tc-brand-deepLine bg-tc-brand-hover px-4 text-sm font-semibold text-white transition hover:border-tc-brand-mint"
          onClick={() => {
            onSidebarNavigate()
            navigate('/partner')
          }}
        >
          Partner Console
        </button>
      </div>
    </nav>
  ) : (
    <nav className="flex flex-1 flex-col gap-0 overflow-visible">
      <div className="flex flex-col gap-1">
        <NavLink className={navLinkClassName} to="/dashboard" onClick={onSidebarNavigate}>
          <DashboardIcon />
          <span>Dashboard</span>
        </NavLink>
        <NavLink className={navLinkClassName} to="/map" onClick={onSidebarNavigate}>
          <Compass size={20} />
          <span>Nearby</span>
        </NavLink>
        <NavLink className={navLinkClassName} to="/community-board" onClick={onSidebarNavigate}>
          <Medal size={20} />
          <span>Leaderboard</span>
        </NavLink>
        {role !== 'spotter' ? (
          <NavLink className={navLinkClassName} to="/impact" onClick={onSidebarNavigate}>
            <Trophy size={20} />
            <span>My Impact</span>
          </NavLink>
        ) : null}
      </div>

      <div className="mx-0 my-4 h-px shrink-0 bg-tc-brand-deepLine" />

      <div className="flex flex-col gap-1">
        {role === 'spotter' ? (
          <>
            <NavLink className={navLinkClassName} to="/found-items/post" onClick={onSidebarNavigate}>
              <Camera size={20} />
              <span>Spot an item</span>
            </NavLink>
            <NavLink className={navLinkClassName} to="/found-items/my-posts" onClick={onSidebarNavigate}>
              <FileText size={20} />
              <span>My Spots</span>
            </NavLink>
            <NavLink className={navLinkClassName} to="/impact" onClick={onSidebarNavigate}>
              <Trophy size={20} />
              <span>My Impact</span>
            </NavLink>
          </>
        ) : role === 'collector' ? (
          <>
            <NavLink className={navLinkClassName} to="/browse" onClick={onSidebarNavigate}>
              <FileText size={20} />
              <span>Browse Items</span>
            </NavLink>
            <NavLink className={navLinkClassName} to="/collected" onClick={onSidebarNavigate}>
              <Users size={20} />
              <span>My Selected Items</span>
            </NavLink>
          </>
        ) : (
          <>
            <NavLink className={navLinkClassName} to="/listings" onClick={onSidebarNavigate}>
              <FileText size={20} />
              <span>My Listed Items</span>
            </NavLink>
            <NavLink className={navLinkClassName} to="/shops" onClick={onSidebarNavigate}>
              <Users size={20} />
              <span>Partner Shops</span>
            </NavLink>
          </>
        )}
        {role !== 'spotter' ? (
          <NavLink className={navLinkClassName} to="/messages" onClick={onSidebarNavigate}>
            {({ isActive }) => (
              <>
                <div className="relative flex items-center justify-center">
                  <MessageIcon />
                  {unreadMessagesCount > 0 && (
                    <span
                      className={classNames(
                        'absolute -right-1.5 top-0 inline-flex h-4 min-w-4 items-center justify-center rounded-full border-[1.5px] px-1 text-[0.55rem] font-semibold leading-none',
                        isActive
                          ? 'border-tc-brand-hover bg-tc-brand-mint text-tc-brand-onMint'
                          : 'border-tc-brand-deep bg-tc-brand-mint text-tc-brand-onMint',
                      )}
                    >
                      {unreadMessagesCount > 99 ? '99+' : unreadMessagesCount}
                    </span>
                  )}
                </div>
                <span>Messages</span>
              </>
            )}
          </NavLink>
        ) : null}
      </div>

      <div className="mx-0 my-4 h-px shrink-0 bg-tc-brand-deepLine" />

      <div className="flex flex-col gap-1">
        <NavLink className={navLinkClassName} to="/notifications" onClick={onSidebarNavigate}>
          {({ isActive }) => (
            <>
              <div className="relative flex items-center justify-center">
                <BellIcon />
                {!isLoading && unreadCount > 0 && (
                  <span
                    className={classNames(
                      'absolute -right-1.5 top-0 inline-block h-2 w-2 rounded-full border-[1.5px] bg-tc-shell-notify',
                      isActive ? 'border-tc-brand-hover' : 'border-tc-brand-deep',
                    )}
                  />
                )}
              </div>
              <span>Notifications</span>
            </>
          )}
        </NavLink>
        <NavLink className={navLinkClassName} to="/settings" onClick={onSidebarNavigate}>
          <Settings size={20} />
          <span>Settings</span>
        </NavLink>
        <NavLink className={navLinkClassName} to="/support" onClick={onSidebarNavigate}>
          <HelpCircle size={20} />
          <span>Support & FAQs</span>
        </NavLink>
      </div>

      <div className="mt-auto flex justify-center pt-4">
        <div role="group" aria-label="Dashboard mode" className="grid min-h-[52px] w-full grid-cols-3 items-center gap-1 rounded-tc-md bg-tc-brand-hover p-1">
          <button
            type="button"
            aria-pressed={role === 'spotter'}
            className={classNames(
              'min-h-11 min-w-0 rounded-tc-sm px-1 text-[13px] leading-4 transition',
              role === 'spotter'
                ? 'bg-tc-brand-mint font-semibold text-tc-brand-onMint'
                : 'bg-transparent font-medium text-tc-brand-onDeep hover:text-white',
            )}
            onClick={() => {
              onRoleChange('spotter')
              onSidebarNavigate()
            }}
          >
            Spotter
          </button>
          <button
            type="button"
            aria-pressed={role === 'collector'}
            className={classNames(
              'min-h-11 min-w-0 rounded-tc-sm px-1 text-[13px] leading-4 transition',
              role === 'collector'
                ? 'bg-tc-brand-mint font-semibold text-tc-brand-onMint'
                : 'bg-transparent font-medium text-tc-brand-onDeep hover:text-white',
            )}
            onClick={() => {
              onRoleChange('collector')
              onSidebarNavigate()
            }}
          >
            Collector
          </button>
          <button
            type="button"
            aria-pressed={role === 'donor'}
            className={classNames(
              'min-h-11 min-w-0 rounded-tc-sm px-1 text-[13px] leading-4 transition',
              role === 'donor'
                ? 'bg-tc-brand-mint font-semibold text-tc-brand-onMint'
                : 'bg-transparent font-medium text-tc-brand-onDeep hover:text-white',
            )}
            onClick={() => {
              onRoleChange('donor')
              onSidebarNavigate()
            }}
          >
            Donor
          </button>
        </div>
      </div>
    </nav>
  )

  return (
    <div
      className={classNames(
        'flex min-h-screen bg-tc-brand-haze text-tc-brand-ink max-md:flex-col',
        isFoundItemsPostRoute ? 'max-md:p-0' : 'max-md:p-2',
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[120] focus:rounded-tc-md focus:bg-white focus:px-4 focus:py-3 focus:font-semibold focus:text-tc-brand-ink"
        onClick={(event) => {
          if (!mainContentRef.current) return
          event.preventDefault()
          mainContentRef.current.focus()
        }}
      >
        Skip to main content
      </a>
      <aside className="sticky top-4 z-10 my-4 ml-4 mr-0 flex h-[calc(100vh-2rem)] w-[264px] shrink-0 flex-col overflow-y-auto rounded-tc-xl bg-tc-brand-deep px-4 pb-4 pt-6 max-[1024px]:w-[220px] max-[1024px]:px-3 max-md:hidden">
        <div className="px-2 pb-6">
          <Link className="flex items-center gap-2.5 no-underline" to="/">
            <div className="flex items-center justify-center">
              <img src={logo} alt="TruCycle Logo" width="34" height="34" />
            </div>
            <span className="text-lg font-semibold tracking-[-0.02em] text-white">TruCycle</span>
          </Link>
        </div>

        {sidebarNavigation}
      </aside>

      {isMobileSidebarOpen ? createPortal(
        <div
          ref={mobileSidebarOverlayRef}
          className="fixed inset-0 bg-tc-brand-ink/55 md:hidden"
          onClick={(event) => {
            if (event.target === event.currentTarget) setIsMobileSidebarOpen(false)
          }}
        >
          <div ref={mobileSidebarRef} id="mobile-sidebar" role="dialog" aria-modal="true" aria-label="Sidebar menu" tabIndex={-1} className="flex h-full w-[min(85vw,320px)] flex-col overflow-y-auto overscroll-contain rounded-r-tc-xl bg-tc-brand-deep px-4 pb-4 pt-5 shadow-tc-dialog">
            <div className="flex items-center justify-between pb-5 pl-2">
              <button
                type="button"
                className="order-last inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-tc-brand-hover text-white transition hover:bg-tc-brand-deepLine"
                onClick={() => setIsMobileSidebarOpen(false)}
                aria-label="Close sidebar"
              >
                <X size={20} />
              </button>
              <Link
                className="flex items-center gap-2.5 no-underline"
                to="/"
                onClick={() => setIsMobileSidebarOpen(false)}
              >
                <img src={logo} alt="TruCycle Logo" width="34" height="34" />
                <span className="text-lg font-semibold tracking-[-0.02em] text-white">TruCycle</span>
              </Link>
            </div>
            {sidebarNavigation}
          </div>
        </div>,
        document.body,
      ) : null}

      <div
        className={classNames(
          'flex h-screen min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden bg-transparent max-md:flex-none',
          isFoundItemsPostRoute ? 'max-md:h-[100dvh] max-md:rounded-none' : 'max-md:h-[calc(100dvh-1rem)] max-md:rounded-tc-lg',
        )}
      >
        <header
          className={classNames(
            'sticky top-0 z-[100] flex h-[72px] w-full shrink-0 items-center justify-end border-b border-tc-brand-line bg-white px-8 shadow-none max-md:justify-between max-md:px-4',
            isFoundItemsPostRoute && 'max-md:hidden',
          )}
        >
          <div className="hidden items-center gap-2 max-md:flex">
            <button
              type="button"
              className="inline-flex h-11 w-11 items-center justify-center rounded-tc-md border border-tc-brand-control bg-white text-tc-brand-deep transition hover:bg-tc-brand-soft"
              onClick={(event) => {
                event.currentTarget.focus()
                setIsProfileMenuOpen(false)
                setIsMobileSidebarOpen(true)
              }}
              aria-label="Open sidebar menu"
              aria-haspopup="dialog"
              aria-expanded={isMobileSidebarOpen}
              aria-controls={isMobileSidebarOpen ? 'mobile-sidebar' : undefined}
            >
              <Menu size={20} />
            </button>
            <span className="text-sm font-semibold text-tc-brand-ink">
              Menu{isPartnerArea ? null : <span className="font-normal"> · {roleLabel(role)}</span>}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/notifications" aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'} className="relative flex h-11 w-11 items-center justify-center rounded-tc-md text-tc-brand-deep transition hover:bg-tc-brand-soft">
              <BellIcon />
              {!isLoading && unreadCount > 0 && (
                <span className="absolute right-[9px] top-[8px] inline-block h-2.5 w-2.5 rounded-full border-2 border-white bg-tc-shell-notify" />
              )}
            </Link>
            <div className="mx-1 h-6 w-px bg-tc-brand-line" />
            <div
              className="relative"
              ref={profileMenuRef}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setIsProfileMenuOpen(false)
              }}
              onKeyDown={(event) => {
                if (isProfileMenuOpen && event.key === 'Escape') {
                  event.stopPropagation()
                  setIsProfileMenuOpen(false)
                  profileMenuTriggerRef.current?.focus()
                }
              }}
            >
              <button
                ref={profileMenuTriggerRef}
                type="button"
                className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2.5 rounded-full py-1 pl-1.5 pr-2 text-tc-brand-ink transition hover:bg-tc-brand-soft"
                onClick={() => setIsProfileMenuOpen((current) => !current)}
                aria-expanded={isProfileMenuOpen}
                aria-controls={isProfileMenuOpen ? 'profile-actions' : undefined}
                aria-label="Open profile menu"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-tc-brand-deep text-[13px] font-semibold text-white shadow-tc-halo">
                  {initials}
                </span>
                <ChevronDown size={16} className="text-tc-brand-muted" />
              </button>

              {isProfileMenuOpen ? (
                <div
                  id="profile-actions"
                  className="absolute right-0 top-[calc(100%+0.5rem)] z-[110] min-w-[220px] rounded-tc-lg border border-tc-brand-line bg-white p-2 shadow-tc-raised"
                >
                  <button
                    type="button"
                    className="flex min-h-11 w-full items-center gap-3 rounded-tc-md px-3.5 py-3 text-left text-sm font-medium text-tc-brand-ink transition hover:bg-tc-brand-soft"
                    onClick={() => {
                      setIsProfileMenuOpen(false)
                      navigate(profileShopAction.path)
                    }}
                  >
                    <Store size={20} />
                    {profileShopAction.label}
                  </button>
                  <button
                    type="button"
                    className="flex min-h-11 w-full items-center gap-3 rounded-tc-md px-3.5 py-3 text-left text-sm font-medium text-tc-brand-ink transition hover:bg-tc-brand-soft"
                    onClick={() => {
                      setIsProfileMenuOpen(false)
                      navigate(isPartnerUser ? '/partner/settings' : '/settings')
                    }}
                  >
                    <User size={20} />
                    Profile
                  </button>
                  <button
                    type="button"
                    className="flex min-h-11 w-full items-center gap-3 rounded-tc-md px-3.5 py-3 text-left text-sm font-medium text-tc-brand-danger transition hover:bg-tc-brand-dangerSoft"
                    onClick={() => {
                      setIsProfileMenuOpen(false)
                      // Keep the chosen role; it is restored on the next sign-in.
                      void logout()
                      navigate('/login')
                    }}
                  >
                    <LogOut size={20} />
                    Log out
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>
        <main
          ref={mainContentRef}
          id="main-content"
          tabIndex={-1}
          className={classNames(
            'min-h-0 flex-1 overflow-y-auto px-8 pb-8 pt-6 lg:pt-8 max-md:px-4 max-md:pb-6',
            // The wider right gutter keeps content clear of the floating action buttons, so pages without them use the normal gutter.
            showIntentFab && 'lg:pr-24',
            isFoundItemsPostRoute && 'max-md:px-0 max-md:pb-0 max-md:pt-0',
          )}
        >
          {children}
        </main>
        {showIntentFab && <IntentFab />}
      </div>
    </div>
  )
}
