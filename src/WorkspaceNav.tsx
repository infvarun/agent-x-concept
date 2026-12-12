import {
  Bell,
  Check,
  ChevronDown,
  ChevronsUpDown,
  CircleHelp,
  History,
  Layers,
  LayoutGrid,
  LoaderCircle,
  Menu,
  MessageSquare,
  PanelLeft,
  Plus,
  Search,
  Users,
  ArrowRight,
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu'
import { AppLogo } from './Artwork'
import { initials, type Session, type Team } from './model'

type Props = {
  page: string
  teams: Team[]
  current?: Team
  user: string
  sessions: Session[]
  sessionId: string
  appId: string
  notifications: number
  collapsed: boolean
  toggle: () => void
  open: (name: string, target?: string) => void
  go: (page: string, session?: Session, appId?: string) => void
  switchTeam: (id: string) => void
}

function shortTitle(s: Session) {
  const first = s.messages[0]?.text ?? ''
  if (first.startsWith('Investigate Salesforce login failures')) return 'Salesforce login failures'
  if (first.startsWith('Plan Workday change')) return 'Workday maintenance plan'
  if (first.startsWith('Review the failed SAP batch')) return 'Failed SAP batch jobs'
  return s.title
}

export function WorkspaceNav({
  page,
  current,
  teams,
  user,
  sessions,
  sessionId,
  appId,
  open,
  go,
  collapsed,
  toggle,
  switchTeam,
  notifications,
}: Props) {
  const recent = sessions
    .filter(
      (s, i) =>
        s.running ||
        sessions.findIndex((other) => shortTitle(other) === shortTitle(s) && s.appId === other.appId) ===
          i,
    )
    .slice(0, 5)
  const mine = teams.filter((t) => t.role === 'Lead' || t.role === 'Member')
  return (
    <>
      <aside className="rail" aria-label="Workspace sidebar" inert={collapsed}>
        <div className="rail-top">
          <button className="logo" onClick={() => go('Home')}>
            <img src="/optima.svg" alt="" />
            Optima
          </button>
          <button className="icon" title="Collapse sidebar" onClick={toggle}>
            <PanelLeft />
          </button>
        </div>
        <nav aria-label="Workspace">
          <button className="new-session" onClick={() => go('Home')}>
            <Plus />
            New session
          </button>
          <button onClick={() => open('Search sessions')}>
            <Search />
            Search<kbd>{navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'} K</kbd>
          </button>
          <button
            className={page === 'Applications' ? 'selected' : ''}
            onClick={() => go('Applications')}
          >
            <LayoutGrid />
            Applications
          </button>
          <button className={page === 'Teams' ? 'selected' : ''} onClick={() => go('Teams')}>
            <Users />
            Teams
          </button>
        </nav>
        <div className="rail-scroll">
          {current && (
            <section>
              <div className="rail-label">
                My applications
                {current.role === 'Lead' && (
                  <button title="Onboard an app" onClick={() => open('Onboard an app', current.id)}>
                    <Plus />
                  </button>
                )}
              </div>
              {current.apps.slice(0, 5).map((app) => (
                <button
                  key={app.id}
                  title={`Start a session with ${app.name}`}
                  className={appId === app.id ? 'selected' : ''}
                  onClick={() => go('Home', undefined, app.id)}
                >
                  <AppLogo name={app.name} />
                  <span>{app.name}</span>
                </button>
              ))}
              {!current.apps.length && <small>No applications assigned</small>}
              {current.apps.length > 5 && (
                <button onClick={() => go('Applications')}>View all applications</button>
              )}
            </section>
          )}
          <section>
            <div className="rail-label">
              Recent sessions
              <button title="All sessions" onClick={() => go('Sessions')}>
                <History />
              </button>
            </div>
            {recent.map((s) => (
              <button
                key={s.id}
                title={s.messages[0]?.text.slice(0, 120)}
                className={s.id === sessionId ? 'selected' : ''}
                onClick={() => go('Chat', s)}
              >
                {s.running ? <LoaderCircle className="animate-spin" /> : <MessageSquare />}
                <span>{shortTitle(s)}</span>
              </button>
            ))}
            {!recent.length && <small>Your sessions will appear here.</small>}
            {!!sessions.length && (
              <button className="more-sessions" onClick={() => go('Sessions')}>
                View all <ArrowRight />
              </button>
            )}
          </section>
        </div>
        <button className="profile" onClick={() => open('My account')}>
          <span className="avatar">{initials(user || '…')}</span>
          <span>
            {user || 'Loading…'}
            <small>{current ? `Team ${current.role.toLowerCase()}` : 'My account'}</small>
          </span>
          <ChevronsUpDown />
        </button>
      </aside>
      <header className="bar">
        {collapsed && (
          <button className="icon expand" title="Expand sidebar" onClick={toggle}>
            <PanelLeft />
          </button>
        )}
        <button className="icon mobile-menu" aria-label="Navigation" onClick={() => open('Navigation')}>
          <Menu />
        </button>
        <button className="mobile-logo logo" onClick={() => go('Home')}>
          <img src="/optima.svg" alt="" />
          Optima
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger className="workspace-picker">
            <Layers />
            <span>{current?.name || 'Workspace'}</span>
            <ChevronDown />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-60">
            <small className="p-2">Team workspace</small>
            {mine.map((t) => (
              <DropdownMenuItem key={t.id} onClick={() => switchTeam(t.id)}>
                {t.name}
                {t.id === current?.id && <Check className="ml-auto" />}
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem onClick={() => go('Teams')}>
              <Users />
              Manage teams
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => open('Join a team')}>
              <Plus />
              Join a team
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="utilities">
          <button className="icon" title="Help" onClick={() => open('Using Optima')}>
            <CircleHelp />
          </button>
          <button className="icon alert" title="Notifications" onClick={() => open('Notifications')}>
            <Bell />
            {notifications > 0 && <i />}
          </button>
          <img className="pfizer" src="/pfizer.svg" alt="Pfizer" />
        </div>
      </header>
    </>
  )
}
