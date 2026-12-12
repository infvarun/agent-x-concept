import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  Check,
  ChevronRight,
  CircleHelp,
  Ellipsis,
  History,
  House,
  LayoutGrid,
  LoaderCircle,
  Menu,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu'
import { AppLogo, Illustration, Waves } from './Artwork'
import Composer from './Composer'
import { icons } from './model'
import { initials, request, since, type Mode, type State, type Session, type Command } from './model'
import './App.css'

const Canvas = lazy(() => import('./Canvas'))
const Markdown = lazy(() => import('react-markdown'))
const navigation = { Home: House, Teams: Users, Applications: LayoutGrid, Sessions: History }
const actions = ['Create a team', 'Onboard an app', 'Join a team']
const empty: State = { user: '', sample: false, live: false, teams: [], sessions: [] }

export default function App() {
  const [data, set] = useState<State>(empty)
  const [page, setPage] = useState('Home')
  const [dialog, show] = useState('')
  const [id, select] = useState('')
  const [query, search] = useState('')
  const [mode, setMode] = useState<Mode>('Agent')
  const [appId, setApp] = useState('')
  const [sessionId, setSession] = useState('')
  const [busy, wait] = useState(false)
  const [pending, submit] = useState('')
  const [error, report] = useState('')
  const [notice, tell] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const sequence = useRef(0)
  const destination = useRef(0)
  const { teams, sessions, user } = data
  const apps = teams.flatMap((team) => team.apps.map((app) => ({ ...app, team })))
  const leads = teams.filter((t) => t.role === 'Lead')
  const requests = leads.flatMap((t) => t.requests.map((r) => ({ ...r, team: t })))
  const team = teams.find((t) => t.id === id)
  const app = apps.find((a) => a.id === id)
  const session = sessions.find((s) => s.id === sessionId)
  const running = !!pending || sessions.some((s) => s.running)
  const chat = page === 'Chat'
  const home = page === 'Home'
  const matches = (s: string) => s.toLowerCase().includes(query.toLowerCase())
  const visible = sessions.filter(
    (s) => home || matches(s.title + ' ' + (apps.find((a) => a.id === s.appId)?.name ?? '')),
  )

  async function refresh() {
    const token = ++sequence.current
    try {
      const result = await request()
      if (token === sequence.current) {
        set(result)
        report('')
      }
    } catch (e) {
      if (token === sequence.current) report((e as Error).message)
    }
  }
  useEffect(() => {
    const initial = setTimeout(refresh, 0)
    const interval = setInterval(
      () => {
        if (!document.hidden) void refresh()
      },
      running ? 3000 : 60000,
    )
    window.addEventListener('focus', refresh)
    return () => {
      clearTimeout(initial)
      clearInterval(interval)
      window.removeEventListener('focus', refresh)
    }
  }, [running])
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => tell(''), 3000)
      return () => clearTimeout(timer)
    }
  }, [notice])
  useEffect(() => {
    if (chat) end.current?.scrollIntoView({ block: 'nearest' })
  }, [chat, session?.messages.length, pending])
  function open(name = '', target = '') {
    show(name)
    select(target)
    search('')
    report('')
  }
  function go(name: string, s?: Session, scope = '') {
    destination.current++
    open()
    setPage(name)
    setApp(s?.appId ?? scope)
    setSession(s?.id ?? '')
    setMode(s?.mode ?? 'Agent')
    window.scrollTo(0, 0)
  }
  async function change(cmd: Command, message = '', close = false) {
    if (busy) return false
    wait(true)
    report('')
    try {
      const result = await request(cmd)
      sequence.current++
      set(result)
      if (close) open()
      if (message) tell(message)
      if (cmd.action === 'delete' && cmd.sessionId === sessionId) go('Home')
      if (cmd.action === 'createTeam')
        open('Team details', result.teams.find((t) => t.name === cmd.name)?.id)
      if (cmd.action === 'createApp')
        open('Application canvas', result.teams.find((t) => t.id === cmd.teamId)?.apps.at(-1)?.id)
      return true
    } catch (e) {
      report((e as Error).message)
      return false
    } finally {
      wait(false)
    }
  }
  async function send(prompt: string) {
    const token = destination.current
    if (pending) return false
    submit(prompt)
    report('')
    try {
      const result = await request({
        action: 'send',
        mode,
        appId,
        prompt,
        sessionId: sessionId || undefined,
      })
      sequence.current++
      set(result)
      if (destination.current === token) {
        const next = result.sessions.find((s) =>
          sessionId ? s.id === sessionId : !sessions.some((old) => old.id === s.id),
        )
        if (next) go('Chat', next)
        else go('Sessions')
      } else tell('Session updated')
      return true
    } catch (e) {
      report((e as Error).message)
      return false
    } finally {
      submit('')
    }
  }
  function nav() {
    return Object.entries(navigation).map(([name, Icon]) => (
      <button
        key={name}
        className={(chat ? 'Sessions' : page) === name ? 'active' : ''}
        onClick={() => go(name)}
      >
        <Icon />
        {name}
      </button>
    ))
  }
  function requestRows() {
    return requests.map((r) => (
      <div className="line" key={r.team.id + r.id}>
        <span className="grow">
          {r.name}
          <small>{r.team.name}</small>
        </span>
        {['approve', 'deny'].map((action) => (
          <Button
            key={action}
            variant={action === 'approve' ? 'default' : 'outline'}
            disabled={busy}
            onClick={() =>
              void change(
                { action, teamId: r.team.id, memberId: r.id },
                action === 'approve' ? 'Member approved' : 'Request declined',
              )
            }
          >
            {action === 'approve' ? 'Approve' : 'Decline'}
          </Button>
        ))}
      </div>
    ))
  }
  const filter = (
    <Input
      className="filter"
      placeholder={`Search ${dialog === 'Join a team' ? 'teams' : page.toLowerCase()}...`}
      aria-label="Search"
      value={query}
      onChange={(e) => search(e.target.value)}
    />
  )
  const create = (name: string) => (
    <Button onClick={() => open(name)}>
      <Plus />
      {name}
    </Button>
  )
  const status = (
    <p className="status">
      {data.sample ? 'Sample workspace · ' : ''}
      {data.live
        ? 'OpenAI enabled · Only send approved data'
        : 'Offline guidance · No live systems connected'}
    </p>
  )
  return (
    <>
      <header>
        <button className="icon hamburger" aria-label="Navigation" onClick={() => open('Navigation')}>
          <Menu />
        </button>
        <button className="wordmark" onClick={() => go('Home')}>
          <img src="/pfizer.svg" alt="Pfizer" />
          <span>OpsPilot</span>
        </button>
        <nav>{nav()}</nav>
        <button className="mascot" onClick={() => go('Home')} title="New session">
          <img src="/pilot.svg" alt="OpsPilot home" />
        </button>
        <div className="utilities">
          <button
            className={'history ' + (page === 'Sessions' || chat ? 'active' : '')}
            onClick={() => go('Sessions')}
          >
            <History />
            Sessions
          </button>
          <button className="icon help" title="Help" onClick={() => open('Using OpsPilot')}>
            <CircleHelp />
          </button>
          <button className="icon alert" title="Notifications" onClick={() => open('Notifications')}>
            <Bell />
            {!!requests.length && <i />}
          </button>
          <button className="avatar" title="My account" onClick={() => open('My account')}>
            {initials(user || '…')}
          </button>
        </div>
      </header>
      {home && <Waves />}
      <main className={home ? 'home' : ''}>
        {home ? (
          <h1>
            <svg aria-hidden viewBox="0 0 52 51">
              <defs>
                <linearGradient id="star" x2="1" y2="1">
                  <stop stopColor="#50c9ff" />
                  <stop offset="1" stopColor="#053ee8" />
                </linearGradient>
              </defs>
              <path
                fill="url(#star)"
                d="M21 8Q24 25 41 28Q24 31 21 49Q18 31 1 28Q18 25 21 8M40 0Q42 9 51 11Q42 13 40 22Q38 13 29 11Q38 9 40 0"
              />
            </svg>
            How can I help today?
          </h1>
        ) : (
          <div className="heading">
            <h2>{chat ? (session?.title ?? 'Session') : page}</h2>
            {page === 'Teams' ? (
              <>
                <Button variant="outline" onClick={() => open(actions[2])}>
                  Join a team
                </Button>
                {create(actions[0])}
              </>
            ) : page === 'Applications' ? (
              create(actions[1])
            ) : (
              <Button onClick={() => go('Home')}>
                <Plus />
                New session
              </Button>
            )}
          </div>
        )}
        {!dialog && error && (
          <p role="alert">
            {error} <button onClick={refresh}>Retry connection</button>
          </p>
        )}
        {chat && (
          <section className="thread">
            {session?.messages.map((m, i) => (
              <article key={i} className={m.role}>
                {m.role === 'assistant' && <img src="/pilot.svg" alt="OpsPilot" />}
                <div>
                  <Suspense fallback={m.text}>
                    <Markdown skipHtml disallowedElements={['img', 'a']} unwrapDisallowed>
                      {m.text}
                    </Markdown>
                  </Suspense>
                </div>
              </article>
            ))}
            {!session && !pending && <p>Session unavailable. Check your application access.</p>}
            <div ref={end} />
          </section>
        )}
        {(home || chat) && (
          <>
            {(pending || session?.running) && (
              <div className="thinking">
                <LoaderCircle className="animate-spin" size={17} />
                Working on your request… You can return from Sessions.
              </div>
            )}
            <Composer
              key={sessionId}
              teams={teams}
              appId={appId}
              mode={mode}
              setMode={setMode}
              setApp={setApp}
              locked={chat}
              busy={!user || !!pending || !!session?.running || (chat && !session)}
              submit={send}
            />
          </>
        )}
        {home && (
          <section className="quick">
            {actions.map((action, i) => (
              <button key={action} onClick={() => open(action)}>
                <span>{action}</span>
                <ArrowUpRight />
                <Illustration index={i} />
              </button>
            ))}
          </section>
        )}
        {!home && !chat && (
          <div className="search">
            <Search />
            {filter}
          </div>
        )}
        {(home || page === 'Sessions') && (
          <section className="recent">
            {home && (
              <div className="heading">
                <h2>Recent sessions</h2>
                <button onClick={() => go('Sessions')}>
                  View all <ArrowRight />
                </button>
              </div>
            )}
            {!user && !error ? (
              <LoaderCircle className="animate-spin mx-auto" />
            ) : !visible.length ? (
              <p className="empty">
                {query ? 'No matching sessions.' : 'Your conversations will appear here.'}
              </p>
            ) : (
              visible.slice(0, home ? 3 : 100).map((s) => {
                const a = apps.find((a) => a.id === s.appId)
                const Icon = s.running ? LoaderCircle : icons[s.mode]
                return (
                  <div className="row" key={s.id}>
                    <button onClick={() => go('Chat', s)}>
                      <span className={'badge ' + s.mode} title={s.mode}>
                        <Icon className={s.running ? 'animate-spin' : ''} />
                      </span>
                      <b>{s.title}</b>
                      <span className="scope">
                        {a ? (
                          <>
                            <AppLogo name={a.name} />
                            {a.name}
                          </>
                        ) : (
                          'General'
                        )}
                      </span>
                      <time>{s.running ? 'Running' : since(s.updated)}</time>
                    </button>
                    <DropdownMenu>
                      <DropdownMenuTrigger className="icon" aria-label={`Options for ${s.title}`}>
                        <Ellipsis />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-44">
                        <DropdownMenuItem onClick={() => go('Chat', s)}>Open session</DropdownMenuItem>
                        <DropdownMenuItem
                          variant="destructive"
                          onClick={() => open('Delete session', s.id)}
                        >
                          <Trash2 />
                          Delete session
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                )
              })
            )}
          </section>
        )}
        {page === 'Teams' && (
          <section>
            {teams
              .filter((t) => matches(t.name))
              .map((t) => (
                <div className="line" key={t.id}>
                  <Users />
                  <b className="grow">{t.name}</b>
                  {t.role === 'Join' || t.role === 'Pending' ? (
                    <Button
                      disabled={busy || t.role === 'Pending'}
                      onClick={() => void change({ action: 'join', teamId: t.id }, 'Request sent')}
                    >
                      {t.role === 'Join' ? 'Request to join' : 'Pending'}
                    </Button>
                  ) : (
                    <button onClick={() => open('Team details', t.id)}>
                      {t.role} <ChevronRight />
                    </button>
                  )}
                </div>
              ))}
            {!teams.some((t) => matches(t.name)) && <p className="empty">No teams found.</p>}
          </section>
        )}
        {page === 'Applications' && (
          <section>
            {apps
              .filter((a) => matches(a.name + ' ' + a.team.name))
              .map((a) => (
                <div className="line" key={a.id}>
                  <AppLogo name={a.name} />
                  <b className="grow">
                    {a.name}
                    <small>
                      {a.team.name} · {a.type}
                    </small>
                  </b>
                  <Button variant="outline" onClick={() => open('Application canvas', a.id)}>
                    Canvas
                  </Button>
                  <Button onClick={() => go('Home', undefined, a.id)}>Start session</Button>
                </div>
              ))}
            {!apps.some((a) => matches(a.name + ' ' + a.team.name)) && (
              <p className="empty">No applications found. Ask a lead for access or onboard an app.</p>
            )}
          </section>
        )}
        {!!user && status}
      </main>
      <Dialog
        open={!!dialog}
        onOpenChange={(v) => {
          if (!v) open()
        }}
      >
        <DialogContent className={dialog === 'Application canvas' ? 'sm:max-w-2xl' : 'sm:max-w-md'}>
          <DialogTitle>{dialog}</DialogTitle>
          {dialog === 'Navigation' && <div className="mobileNav">{nav()}</div>}
          {dialog === 'My account' && (
            <>
              <b>{user}</b>
              {status}
              <Button variant="outline" onClick={() => open('Using OpsPilot')}>
                Using OpsPilot
              </Button>
            </>
          )}
          {dialog === 'Using OpsPilot' && (
            <>
              <p>
                Choose an application to include its runbook. Leave it blank for general guidance. Press
                Enter to send or Shift + Enter for a new line.
              </p>
              <p>
                <b>Ask</b> for an explanation, use <b>Plan</b> for a checklist, or choose <b>Agent</b> to
                work through a task with available tools.
              </p>
              <p>
                Only share approved data. Never include secrets. Manage membership in Teams and
                context.md in Applications → Canvas.
              </p>
              {status}
            </>
          )}
          {dialog === 'Notifications' &&
            (requests.length ? requestRows() : <p>No pending join requests.</p>)}
          {dialog === 'Delete session' && (
            <>
              <p>Permanently remove this conversation from your workspace?</p>
              <Button
                disabled={busy}
                variant="destructive"
                onClick={() => void change({ action: 'delete', sessionId: id }, 'Session deleted', true)}
              >
                Delete session
              </Button>
            </>
          )}
          {dialog === actions[0] && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void change(
                  {
                    action: 'createTeam',
                    name: new FormData(e.currentTarget).get('name')!.toString().trim(),
                  },
                  'Team created',
                )
              }}
            >
              <label>
                Team name
                <Input required maxLength={100} name="name" placeholder="e.g. Clinical Operations" />
              </label>
              <p>You’ll be the first lead. Other users can request to join by team name.</p>
              <Button type="submit" disabled={busy}>
                Create team
              </Button>
            </form>
          )}
          {dialog === actions[1] &&
            (leads.length ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const f = new FormData(e.currentTarget)
                  void change(
                    {
                      action: 'createApp',
                      teamId: String(f.get('team')),
                      type: String(f.get('type')),
                      name: String(f.get('name')),
                    },
                    'Application onboarded',
                  )
                }}
              >
                <label>
                  Team
                  <select name="team" defaultValue={id}>
                    {leads.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Application name
                  <Input name="name" required maxLength={100} placeholder="e.g. ServiceNow" />
                </label>
                <label>
                  Application type
                  <select name="type">
                    <option>Custom</option>
                    <option>SaaS</option>
                    <option>COTS</option>
                  </select>
                </label>
                <Button type="submit" disabled={busy}>
                  Continue to canvas <ArrowRight />
                </Button>
              </form>
            ) : (
              <>
                <p>Only team leads can onboard applications.</p>
                {create(actions[0])}
              </>
            ))}
          {dialog === actions[2] && (
            <>
              {filter}
              {teams
                .filter((t) => matches(t.name) && ['Join', 'Pending'].includes(t.role))
                .map((t) => (
                  <div className="line" key={t.id}>
                    <b className="grow">{t.name}</b>
                    <Button
                      disabled={busy || t.role === 'Pending'}
                      onClick={() => void change({ action: 'join', teamId: t.id }, 'Request sent')}
                    >
                      {t.role === 'Pending' ? 'Pending' : 'Request to join'}
                    </Button>
                  </div>
                ))}
              {!teams.some((t) => matches(t.name) && ['Join', 'Pending'].includes(t.role)) && (
                <p>No other teams found.</p>
              )}
            </>
          )}
          {dialog === 'Team details' && team && (
            <>
              <b>{team.name}</b>
              <small>
                {team.apps.length} accessible applications · {team.members.length} members
              </small>
              {team.members.map((m) => (
                <div className="line" key={m.id}>
                  <span className="grow">
                    {m.name}
                    <small>{m.role}</small>
                  </span>
                  {team.role === 'Lead' && m.role === 'Member' && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        if (confirm(`Give ${m.name} lead access to every app in this team?`))
                          void change({ action: 'promote', memberId: m.id, teamId: id }, 'Lead added')
                      }}
                    >
                      Make lead
                    </Button>
                  )}
                </div>
              ))}
              {team.requests.length > 0 && (
                <Button variant="outline" onClick={() => open('Notifications')}>
                  Review join requests ({team.requests.length})
                </Button>
              )}
              {team.apps.map((a) => (
                <button className="line" key={a.id} onClick={() => open('Application canvas', a.id)}>
                  <AppLogo name={a.name} />
                  {a.name}
                  <ChevronRight className="ml-auto" />
                </button>
              ))}
              {team.role === 'Lead' && (
                <Button onClick={() => open(actions[1], team.id)}>Onboard an app</Button>
              )}
            </>
          )}
          {dialog === 'Application canvas' && app && (
            <Suspense fallback="Opening canvas…">
              <Canvas change={change} team={app.team} app={app} busy={busy} />
            </Suspense>
          )}
          {error && <p role="alert">{error}</p>}
          {notice && (
            <p className="success" role="status">
              <Check />
              {notice}
            </p>
          )}
        </DialogContent>
      </Dialog>
      {!dialog && notice && (
        <button className="toast" onClick={() => tell('')}>
          <Check />
          {notice}
          <X />
        </button>
      )}
    </>
  )
}
