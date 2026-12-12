import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  Ellipsis,
  History,
  House,
  LayoutGrid,
  LoaderCircle,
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
import { AppLogo } from './Artwork'
import Composer, { type ComposerHandle } from './Composer'
import { WorkspaceNav } from './WorkspaceNav'
import { Atmosphere } from './Atmosphere'
import { Welcome, Shortcuts, type Suggestion } from './Home'
import { Trace } from './Trace'
import { icons, actions, sessionName } from './model'
import { request, since, type Mode, type State, type Session, type Command } from './model'
import './App.css'

const Canvas = lazy(() => import('./Canvas'))
const Markdown = lazy(() => import('react-markdown'))
const navigation = {
  Home: House,
  Teams: Users,
  Applications: LayoutGrid,
  Sessions: History,
}
const empty: State = {
  user: '',
  sample: false,
  live: false,
  teams: [],
  sessions: [],
  fixtures: [],
}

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
  const [reveal, setReveal] = useState(false)
  const [collapsed, collapse] = useState(false)
  const [workspaceId, switchWorkspace] = useState('')
  const composer = useRef<ComposerHandle>(null)
  const suggestedApp = useRef('')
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
  const mine = teams.filter((t) => t.role === 'Lead' || t.role === 'Member')
  const current = mine.find((t) => t.id === workspaceId) ?? mine[0]
  const recent = sessions
    .filter((s) => !s.appId || current?.apps.some((a) => a.id === s.appId))
    .filter(
      (s, i, list) =>
        s.running ||
        list.findIndex((other) => other.appId === s.appId && sessionName(other) === sessionName(s)) ===
          i,
    )
    .slice(0, 5)
  const running = !!pending || sessions.some((s) => s.running)
  const chat = page === 'Chat'
  const home = page === 'Home'
  const matches = (s: string) => s.toLowerCase().includes(query.toLowerCase())
  const visible = sessions.filter((s) =>
    matches(sessionName(s) + ' ' + (apps.find((a) => a.id === s.appId)?.name ?? '')),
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
    function shortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        open('Search sessions')
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => tell(''), 3000)
      return () => clearTimeout(timer)
    }
  }, [notice])
  useEffect(() => {
    if (chat && reveal) end.current?.scrollIntoView({ block: 'nearest' })
  }, [chat, reveal, session?.messages.length])
  function open(name = '', target = '') {
    show(name)
    select(target)
    search('')
    report('')
  }
  function go(name: string, s?: Session, scope = '') {
    suggestedApp.current = ''
    setReveal(false)
    const target = s?.appId ?? scope
    const selected = apps.find((a) => a.id === target)
    if (selected) switchWorkspace(selected.team.id)
    destination.current++
    open()
    setPage(name)
    setApp(s?.appId ?? scope)
    setSession(s?.id ?? '')
    setMode(s?.mode ?? 'Agent')
    if (name === 'Home' && home) composer.current?.suggest('')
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
      if (cmd.action === 'createTeam') {
        const created = result.teams.find((t) => t.name === cmd.name)
        if (created) switchWorkspace(created.id)
        open('Team details', created?.id)
      }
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
  function suggest({ mode, app, prompt }: Suggestion) {
    const example = current?.apps.find((a) => a.name === app)
    const selected = apps.find((a) => a.id === appId)
    if (!example || (selected && selected.id !== suggestedApp.current && selected.name !== app)) {
      const generic =
        mode === 'Plan'
          ? 'Plan a maintenance window with validation and rollback steps.'
          : mode === 'Agent'
            ? 'Review open incidents and draft a handoff for the support team.'
            : prompt.includes('requests')
              ? 'Review open requests, their owners and next steps.'
              : 'Check application health and summarize recent incidents.'
      composer.current?.suggest(generic)
    } else {
      if (!selected || selected.id === suggestedApp.current) suggestedApp.current = example.id
      setApp(example.id)
      composer.current?.suggest(prompt)
    }
    setMode(mode)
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
        if (next) {
          go('Chat', next)
          setReveal(true)
        } else go('Sessions')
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
  const status = <p className="status">{data.live ? 'OpenAI connected' : 'Local guidance'}</p>
  return (
    <>
      <div className={`layout ${collapsed ? 'narrow' : ''} ${home ? 'landing' : ''}`}>
        <WorkspaceNav
          {...{ teams, current, user, sessionId, appId, open, go, collapsed, page }}
          sessions={recent}
          notifications={requests.length}
          toggle={() => collapse((value) => !value)}
          switchTeam={(id) => {
            switchWorkspace(id)
            go('Home')
          }}
        />
        {home && <Atmosphere />}
        <main
          key={chat ? sessionId : page}
          className={home ? 'home' : chat ? 'conversation' : 'directory'}
        >
          {home ? (
            <Welcome open={open} />
          ) : (
            <div className="heading">
              <h2>{chat ? (session ? sessionName(session) : 'Session') : page}</h2>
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
              {(session?.messages ?? []).map((m, i) => {
                const answer = (
                  <Suspense fallback={m.text}>
                    <Markdown skipHtml disallowedElements={['img', 'a']} unwrapDisallowed>
                      {m.text}
                    </Markdown>
                  </Suspense>
                )
                return (
                  <article key={i} className={m.role}>
                    {m.role === 'assistant' && <img src="/companion.svg" alt="Optima" />}
                    <div>
                      {m.steps?.length ? (
                        <Trace
                          steps={m.steps}
                          animate={reveal && i === (session?.messages.length ?? 0) - 1}
                        >
                          {answer}
                        </Trace>
                      ) : (
                        answer
                      )}
                    </div>
                  </article>
                )
              })}
              {!session && !pending && <p>Session unavailable. Check your application access.</p>}
              <div ref={end} />
            </section>
          )}
          {(home || chat) && (
            <>
              {(pending || session?.running) && (
                <div className="processing" role="status">
                  <LoaderCircle className="animate-spin" />
                  Optima is working…
                </div>
              )}
              <Composer
                ref={composer}
                key={sessionId}
                teams={teams}
                appId={appId}
                mode={mode}
                setMode={setMode}
                setApp={(id) => {
                  suggestedApp.current = ''
                  setApp(id)
                  const target = apps.find((a) => a.id === id)
                  if (target) switchWorkspace(target.team.id)
                }}
                locked={chat}
                busy={!user || !!pending || !!session?.running || (chat && !session)}
                submit={send}
              />
            </>
          )}
          {home && (
            <Shortcuts
              busy={!user || !!pending}
              suggest={suggest}
              open={(name) =>
                open(name, name === actions[1] && current?.role === 'Lead' ? current.id : '')
              }
            />
          )}
          {!home && !chat && (
            <>
              <p className="directory-help">
                {page === 'Applications'
                  ? 'Start a session with an application, or open its canvas to review context and access.'
                  : page === 'Teams'
                    ? 'Manage your teams and request access to other workspaces.'
                    : 'Continue a conversation or review the steps Optima took.'}
              </p>
              <div className="search">
                <Search />
                {filter}
              </div>
            </>
          )}
          {page === 'Sessions' && (
            <section className="recent">
              <div>
                {!user && !error ? (
                  <LoaderCircle className="animate-spin mx-auto" />
                ) : !visible.length ? (
                  <p className="empty">
                    {query ? 'No matching sessions.' : 'Your conversations will appear here.'}
                  </p>
                ) : (
                  visible.map((s) => {
                    const a = apps.find((a) => a.id === s.appId)
                    const Icon = s.running ? LoaderCircle : icons[s.mode]
                    return (
                      <div className="row" key={s.id}>
                        <button onClick={() => go('Chat', s)}>
                          <span className={'badge ' + s.mode} title={s.mode}>
                            <Icon className={s.running ? 'animate-spin' : ''} />
                          </span>
                          <b title={s.messages[0]?.text.slice(0, 120)}>{sessionName(s)}</b>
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
                          <DropdownMenuTrigger
                            className="icon"
                            aria-label={`Options for ${sessionName(s)}`}
                          >
                            <Ellipsis />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-44">
                            <DropdownMenuItem onClick={() => go('Chat', s)}>
                              Open session
                            </DropdownMenuItem>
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
              </div>
            </section>
          )}
          {page === 'Teams' && (
            <section>
              {teams
                .filter((t) => matches(t.name))
                .map((t) => (
                  <div className="line" key={t.id}>
                    <span className="tile">
                      <Users />
                    </span>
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
                    <span className="tile">
                      <AppLogo name={a.name} />
                    </span>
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
          {!!user && !home && status}
        </main>
      </div>
      <Dialog
        open={!!dialog}
        onOpenChange={(v) => {
          if (!v) open()
        }}
      >
        <DialogContent
          className={
            dialog === 'Application canvas'
              ? 'sm:max-w-2xl'
              : dialog === 'Navigation'
                ? 'drawer'
                : 'sm:max-w-md'
          }
        >
          <DialogTitle>{dialog}</DialogTitle>
          {dialog === 'Navigation' && (
            <div className="mobileNav">
              {nav()}
              <button onClick={() => open('Search sessions')}>
                <Search />
                Search sessions
              </button>
              <button onClick={() => open('My account')}>
                <Users />
                My account
              </button>
              {mine.length > 0 && (
                <label>
                  Team workspace
                  <select
                    value={current?.id}
                    onChange={(e) => {
                      switchWorkspace(e.target.value)
                      go('Home')
                    }}
                  >
                    {mine.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {!!current?.apps.length && <small>My applications</small>}
              {current?.apps.slice(0, 5).map((a) => (
                <button key={a.id} onClick={() => go('Home', undefined, a.id)}>
                  <AppLogo name={a.name} />
                  <span>{a.name}</span>
                </button>
              ))}
              {!!recent.length && <small>Recent sessions</small>}
              {recent.map((s) => (
                <button key={s.id} onClick={() => go('Chat', s)}>
                  <History />
                  <span>{sessionName(s)}</span>
                </button>
              ))}
            </div>
          )}
          {dialog === 'Search sessions' && (
            <>
              <Input
                autoFocus
                placeholder="Search by title, message or app…"
                aria-label="Search sessions"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <div className="matches">
                {sessions
                  .filter(
                    (s) =>
                      matches(sessionName(s) + ' ' + (apps.find((a) => a.id === s.appId)?.name ?? '')) ||
                      s.messages.some((m) => matches(m.text)),
                  )
                  .map((s) => (
                    <button className="line" key={s.id} onClick={() => go('Chat', s)}>
                      <History />
                      <span>
                        {sessionName(s)}
                        <small>
                          {apps.find((a) => a.id === s.appId)?.name ?? 'General'} · {since(s.updated)}
                        </small>
                      </span>
                    </button>
                  ))}
                <p className="empty">No matching sessions.</p>
              </div>
            </>
          )}

          {dialog === 'My account' && (
            <>
              <b>{user}</b>
              {status}
              <Button variant="outline" onClick={() => open('Using Optima')}>
                Using Optima
              </Button>
            </>
          )}
          {dialog === 'Using Optima' && (
            <>
              <p>
                Choose an application to include its runbook. Leave it blank for general guidance. Press
                Enter to send or Shift + Enter for a new line.
              </p>
              <p>
                <b>Ask</b> explains a record, <b>Plan</b> builds checkpoints, and <b>Agent</b> drafts a
                handoff. The sample harness can search fixture incidents, changes, requests and CMDB,
                then show each step.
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
