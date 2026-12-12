import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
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
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { AppLogo } from "./Artwork";
import Composer from "./Composer";
import { Trace } from "./Trace";
import { icons } from "./model";
import {
  initials,
  request,
  since,
  type Mode,
  type State,
  type Session,
  type Command,
} from "./model";
import "./App.css";

const Canvas = lazy(() => import("./Canvas"));
const Markdown = lazy(() => import("react-markdown"));
const navigation = {
  Home: House,
  Teams: Users,
  Applications: LayoutGrid,
  Sessions: History,
};
const actions = ["Create a team", "Onboard an app", "Join a team"];
const examples: {
  label: string;
  mode: Mode;
  pattern: RegExp;
  prompt: string;
}[] = [
  {
    label: "Triage INC0012845",
    mode: "Agent",
    pattern: /Salesforce/,
    prompt:
      "Investigate Salesforce login failures in INC0012845 and draft a handoff.",
  },
  {
    label: "Plan CHG003421",
    mode: "Plan",
    pattern: /Workday/,
    prompt: "Plan Workday change CHG003421 so it stays clear of payroll.",
  },
  {
    label: "Review SAP batch jobs",
    mode: "Agent",
    pattern: /SAP/,
    prompt:
      "Review the failed SAP batch jobs and the CMDB entry before a rerun.",
  },
];
const empty: State = {
  user: "",
  sample: false,
  live: false,
  teams: [],
  sessions: [],
  fixtures: [],
};

export default function App() {
  const [data, set] = useState<State>(empty);
  const [page, setPage] = useState("Home");
  const [dialog, show] = useState("");
  const [id, select] = useState("");
  const [query, search] = useState("");
  const [mode, setMode] = useState<Mode>("Agent");
  const [appId, setApp] = useState("");
  const [sessionId, setSession] = useState("");
  const [busy, wait] = useState(false);
  const [pending, submit] = useState("");
  const [error, report] = useState("");
  const [notice, tell] = useState("");
  const [reveal, setReveal] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const sequence = useRef(0);
  const destination = useRef(0);
  const { teams, sessions, user } = data;
  const apps = teams.flatMap((team) =>
    team.apps.map((app) => ({ ...app, team })),
  );
  const leads = teams.filter((t) => t.role === "Lead");
  const requests = leads.flatMap((t) =>
    t.requests.map((r) => ({ ...r, team: t })),
  );
  const team = teams.find((t) => t.id === id);
  const app = apps.find((a) => a.id === id);
  const session = sessions.find((s) => s.id === sessionId);
  const running = !!pending || sessions.some((s) => s.running);
  const chat = page === "Chat";
  const home = page === "Home";
  const matches = (s: string) => s.toLowerCase().includes(query.toLowerCase());
  const visible = sessions.filter(
    (s) =>
      home ||
      matches(s.title + " " + (apps.find((a) => a.id === s.appId)?.name ?? "")),
  );

  async function refresh() {
    const token = ++sequence.current;
    try {
      const result = await request();
      if (token === sequence.current) {
        set(result);
        report("");
      }
    } catch (e) {
      if (token === sequence.current) report((e as Error).message);
    }
  }
  useEffect(() => {
    const initial = setTimeout(refresh, 0);
    const interval = setInterval(
      () => {
        if (!document.hidden) void refresh();
      },
      running ? 3000 : 60000,
    );
    window.addEventListener("focus", refresh);
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, [running]);
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => tell(""), 3000);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  useEffect(() => {
    if (chat) end.current?.scrollIntoView({ block: "nearest" });
  }, [chat, session?.messages.length, pending]);
  function open(name = "", target = "") {
    show(name);
    select(target);
    search("");
    report("");
  }
  function go(name: string, s?: Session, scope = "") {
    setReveal(false);
    destination.current++;
    open();
    setPage(name);
    setApp(s?.appId ?? scope);
    setSession(s?.id ?? "");
    setMode(s?.mode ?? "Agent");
    window.scrollTo(0, 0);
  }
  async function change(cmd: Command, message = "", close = false) {
    if (busy) return false;
    wait(true);
    report("");
    try {
      const result = await request(cmd);
      sequence.current++;
      set(result);
      if (close) open();
      if (message) tell(message);
      if (cmd.action === "delete" && cmd.sessionId === sessionId) go("Home");
      if (cmd.action === "createTeam")
        open("Team details", result.teams.find((t) => t.name === cmd.name)?.id);
      if (cmd.action === "createApp")
        open(
          "Application canvas",
          result.teams.find((t) => t.id === cmd.teamId)?.apps.at(-1)?.id,
        );
      return true;
    } catch (e) {
      report((e as Error).message);
      return false;
    } finally {
      wait(false);
    }
  }
  async function send(
    prompt: string,
    overrides?: { appId: string; mode: Mode },
  ) {
    const token = destination.current;
    if (pending) return false;
    if (overrides) {
      setApp(overrides.appId);
      setMode(overrides.mode);
    }
    submit(prompt);
    report("");
    try {
      const result = await request({
        action: "send",
        mode: overrides?.mode ?? mode,
        appId: overrides?.appId ?? appId,
        prompt,
        sessionId: overrides ? undefined : sessionId || undefined,
      });
      sequence.current++;
      set(result);
      if (destination.current === token) {
        const next = result.sessions.find((s) =>
          sessionId
            ? s.id === sessionId
            : !sessions.some((old) => old.id === s.id),
        );
        if (next) {
          go("Chat", next);
          setReveal(true);
        } else go("Sessions");
      } else tell("Session updated");
      return true;
    } catch (e) {
      report((e as Error).message);
      return false;
    } finally {
      submit("");
    }
  }
  function nav() {
    return Object.entries(navigation).map(([name, Icon]) => (
      <button
        key={name}
        className={(chat ? "Sessions" : page) === name ? "active" : ""}
        onClick={() => go(name)}
      >
        <Icon />
        {name}
      </button>
    ));
  }
  function requestRows() {
    return requests.map((r) => (
      <div className="line" key={r.team.id + r.id}>
        <span className="grow">
          {r.name}
          <small>{r.team.name}</small>
        </span>
        {["approve", "deny"].map((action) => (
          <Button
            key={action}
            variant={action === "approve" ? "default" : "outline"}
            disabled={busy}
            onClick={() =>
              void change(
                { action, teamId: r.team.id, memberId: r.id },
                action === "approve" ? "Member approved" : "Request declined",
              )
            }
          >
            {action === "approve" ? "Approve" : "Decline"}
          </Button>
        ))}
      </div>
    ));
  }
  const filter = (
    <Input
      className="filter"
      placeholder={`Search ${dialog === "Join a team" ? "teams" : page.toLowerCase()}...`}
      aria-label="Search"
      value={query}
      onChange={(e) => search(e.target.value)}
    />
  );
  const create = (name: string) => (
    <Button onClick={() => open(name)}>
      <Plus />
      {name}
    </Button>
  );
  const status = (
    <p className="status">
      {data.sample ? "Sample workspace · " : ""}
      Sample harness
      {data.live
        ? " · OpenAI is calling the sample catalog"
        : " · export OPENAI_API_KEY and restart to use your key locally"}
    </p>
  );
  return (
    <>
      <header>
        <button
          className="icon hamburger"
          aria-label="Navigation"
          onClick={() => open("Navigation")}
        >
          <Menu />
        </button>
        <button className="wordmark" onClick={() => go("Home")}>
          <img src="/pfizer.svg" alt="Pfizer" />
          <span>Optima</span>
        </button>
        <nav>{nav()}</nav>
        <button
          className="mascot"
          onClick={() => go("Home")}
          title="New session"
        >
          <img src="/pilot.svg" alt="Optima home" />
        </button>
        <div className="utilities">
          <button
            className={
              "history " + (page === "Sessions" || chat ? "active" : "")
            }
            onClick={() => go("Sessions")}
          >
            <History />
            Sessions
          </button>
          <button
            className="icon help"
            title="Help"
            onClick={() => open("Using Optima")}
          >
            <CircleHelp />
          </button>
          <button
            className="icon alert"
            title="Notifications"
            onClick={() => open("Notifications")}
          >
            <Bell />
            {!!requests.length && <i />}
          </button>
          <button
            className="avatar"
            title="My account"
            onClick={() => open("My account")}
          >
            {initials(user || "…")}
          </button>
        </div>
      </header>
      <main className={home ? "home" : ""}>
        {home ? (
          <div className="desk-intro">
            <p>Application support</p>
            <h1>Pick up a ticket or ask Optima</h1>
            <div className="quiet-actions">
              {actions.map((action) => (
                <button key={action} onClick={() => open(action)}>
                  {action}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="heading">
            <h2>{chat ? (session?.title ?? "Session") : page}</h2>
            {page === "Teams" ? (
              <>
                <Button variant="outline" onClick={() => open(actions[2])}>
                  Join a team
                </Button>
                {create(actions[0])}
              </>
            ) : page === "Applications" ? (
              create(actions[1])
            ) : (
              <Button onClick={() => go("Home")}>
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
                  <Markdown
                    skipHtml
                    disallowedElements={["img", "a"]}
                    unwrapDisallowed
                  >
                    {m.text}
                  </Markdown>
                </Suspense>
              );
              return (
                <article key={i} className={m.role}>
                  {m.role === "assistant" && <img src="/pilot.svg" alt="" />}
                  <div>
                    {m.steps?.length ? (
                      <Trace
                        steps={m.steps}
                        animate={
                          reveal && i === (session?.messages.length ?? 0) - 1
                        }
                      >
                        {answer}
                      </Trace>
                    ) : (
                      answer
                    )}
                  </div>
                </article>
              );
            })}
            {!session && !pending && (
              <p>Session unavailable. Check your application access.</p>
            )}
            <div ref={end} />
          </section>
        )}
        {(home || chat) && (
          <>
            {(pending || session?.running) && (
              <Trace
                animate
                steps={[
                  {
                    kind: "thought",
                    title: "Optima is working",
                    detail: "Checking the sample catalog for this application",
                  },
                  {
                    kind: "search",
                    title: "Looking through sample records",
                    detail: "Incidents, changes, requests and CMDB",
                  },
                ]}
              />
            )}
            <Composer
              key={sessionId}
              teams={teams}
              appId={appId}
              mode={mode}
              setMode={setMode}
              setApp={setApp}
              locked={chat}
              busy={
                !user || !!pending || !!session?.running || (chat && !session)
              }
              submit={send}
            />
          </>
        )}
        {home && (
          <div className="prompts">
            {examples.map((example) => (
              <button
                key={example.label}
                disabled={!user || !!pending}
                onClick={() =>
                  void send(example.prompt, {
                    mode: example.mode,
                    appId:
                      apps.find((item) => example.pattern.test(item.name))
                        ?.id ?? "",
                  })
                }
              >
                {example.label}
              </button>
            ))}
          </div>
        )}
        {home && !!data.fixtures.length && (
          <section className="catalog">
            <h2>Sample records</h2>
            {data.fixtures.map((row) => (
              <button
                key={row.number}
                disabled={!user || !!pending}
                onClick={() =>
                  void send(`Look up ${row.number}. ${row.summary}`, {
                    mode: row.kind === "Change" ? "Plan" : "Agent",
                    appId: apps.find((item) => item.name.startsWith(row.app.split(" ")[0]))?.id ?? "",
                  })
                }
              >
                <b>{row.number}</b>
                <span>{row.kind}</span>
                <small>{row.summary}</small>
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
        {(home || page === "Sessions") && (
          <section className={home ? "split" : "recent"}>
            <div className="recent">
              {home && (
                <div className="heading">
                  <h2>Recent sessions</h2>
                  <button onClick={() => go("Sessions")}>
                    View all <ArrowRight />
                  </button>
                </div>
              )}
              {!user && !error ? (
                <LoaderCircle className="animate-spin mx-auto" />
              ) : !visible.length ? (
                <p className="empty">
                  {query
                    ? "No matching sessions."
                    : "Your conversations will appear here."}
                </p>
              ) : (
                visible.slice(0, home ? 3 : 100).map((s) => {
                  const a = apps.find((a) => a.id === s.appId);
                  const Icon = s.running ? LoaderCircle : icons[s.mode];
                  return (
                    <div className="row" key={s.id}>
                      <button onClick={() => go("Chat", s)}>
                        <span className={"badge " + s.mode} title={s.mode}>
                          <Icon className={s.running ? "animate-spin" : ""} />
                        </span>
                        <b>{s.title}</b>
                        <span className="scope">
                          {a ? (
                            <>
                              <AppLogo name={a.name} />
                              {a.name}
                            </>
                          ) : (
                            "General"
                          )}
                        </span>
                        <time>{s.running ? "Running" : since(s.updated)}</time>
                      </button>
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          className="icon"
                          aria-label={`Options for ${s.title}`}
                        >
                          <Ellipsis />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuItem onClick={() => go("Chat", s)}>
                            Open session
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant="destructive"
                            onClick={() => open("Delete session", s.id)}
                          >
                            <Trash2 />
                            Delete session
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  );
                })
              )}
            </div>
            {home && (
              <aside className="harness-card">
                <h2>Sample harness</h2>
                <p>
                  Open a saved example or run a prompt. Optima shows each sample
                  lookup before the answer.
                </p>
                {sessions[0]?.messages.find((message) => message.steps)
                  ?.steps && (
                  <Trace
                    steps={
                      sessions[0].messages.find((message) => message.steps)!
                        .steps!
                    }
                  />
                )}
                {sessions[0] && (
                  <button onClick={() => go("Chat", sessions[0])}>
                    Open example <ArrowRight />
                  </button>
                )}
              </aside>
            )}
          </section>
        )}
        {page === "Teams" && (
          <section>
            {teams
              .filter((t) => matches(t.name))
              .map((t) => (
                <div className="line" key={t.id}>
                  <Users />
                  <b className="grow">{t.name}</b>
                  {t.role === "Join" || t.role === "Pending" ? (
                    <Button
                      disabled={busy || t.role === "Pending"}
                      onClick={() =>
                        void change(
                          { action: "join", teamId: t.id },
                          "Request sent",
                        )
                      }
                    >
                      {t.role === "Join" ? "Request to join" : "Pending"}
                    </Button>
                  ) : (
                    <button onClick={() => open("Team details", t.id)}>
                      {t.role} <ChevronRight />
                    </button>
                  )}
                </div>
              ))}
            {!teams.some((t) => matches(t.name)) && (
              <p className="empty">No teams found.</p>
            )}
          </section>
        )}
        {page === "Applications" && (
          <section>
            {apps
              .filter((a) => matches(a.name + " " + a.team.name))
              .map((a) => (
                <div className="line" key={a.id}>
                  <AppLogo name={a.name} />
                  <b className="grow">
                    {a.name}
                    <small>
                      {a.team.name} · {a.type}
                    </small>
                  </b>
                  <Button
                    variant="outline"
                    onClick={() => open("Application canvas", a.id)}
                  >
                    Canvas
                  </Button>
                  <Button onClick={() => go("Home", undefined, a.id)}>
                    Start session
                  </Button>
                </div>
              ))}
            {!apps.some((a) => matches(a.name + " " + a.team.name)) && (
              <p className="empty">
                No applications found. Ask a lead for access or onboard an app.
              </p>
            )}
          </section>
        )}
        {!!user && status}
      </main>
      <Dialog
        open={!!dialog}
        onOpenChange={(v) => {
          if (!v) open();
        }}
      >
        <DialogContent
          className={
            dialog === "Application canvas" ? "sm:max-w-2xl" : "sm:max-w-md"
          }
        >
          <DialogTitle>{dialog}</DialogTitle>
          {dialog === "Navigation" && <div className="mobileNav">{nav()}</div>}
          {dialog === "My account" && (
            <>
              <b>{user}</b>
              {status}
              <Button variant="outline" onClick={() => open("Using Optima")}>
                Using Optima
              </Button>
            </>
          )}
          {dialog === "Using Optima" && (
            <>
              <p>
                Choose an application to include its runbook. Leave it blank for
                general guidance. Press Enter to send or Shift + Enter for a new
                line.
              </p>
              <p>
                <b>Ask</b> explains a record, <b>Plan</b> builds checkpoints,
                and <b>Agent</b> drafts a handoff. The sample harness can search
                fixture incidents, changes, requests and CMDB, then show each
                step.
              </p>
              <p>
                Only share approved data. Never include secrets. Manage
                membership in Teams and context.md in Applications → Canvas.
              </p>
              {status}
            </>
          )}
          {dialog === "Notifications" &&
            (requests.length ? (
              requestRows()
            ) : (
              <p>No pending join requests.</p>
            ))}
          {dialog === "Delete session" && (
            <>
              <p>Permanently remove this conversation from your workspace?</p>
              <Button
                disabled={busy}
                variant="destructive"
                onClick={() =>
                  void change(
                    { action: "delete", sessionId: id },
                    "Session deleted",
                    true,
                  )
                }
              >
                Delete session
              </Button>
            </>
          )}
          {dialog === actions[0] && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void change(
                  {
                    action: "createTeam",
                    name: new FormData(e.currentTarget)
                      .get("name")!
                      .toString()
                      .trim(),
                  },
                  "Team created",
                );
              }}
            >
              <label>
                Team name
                <Input
                  required
                  maxLength={100}
                  name="name"
                  placeholder="e.g. Clinical Operations"
                />
              </label>
              <p>
                You’ll be the first lead. Other users can request to join by
                team name.
              </p>
              <Button type="submit" disabled={busy}>
                Create team
              </Button>
            </form>
          )}
          {dialog === actions[1] &&
            (leads.length ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void change(
                    {
                      action: "createApp",
                      teamId: String(f.get("team")),
                      type: String(f.get("type")),
                      name: String(f.get("name")),
                    },
                    "Application onboarded",
                  );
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
                  <Input
                    name="name"
                    required
                    maxLength={100}
                    placeholder="e.g. ServiceNow"
                  />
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
                .filter(
                  (t) =>
                    matches(t.name) && ["Join", "Pending"].includes(t.role),
                )
                .map((t) => (
                  <div className="line" key={t.id}>
                    <b className="grow">{t.name}</b>
                    <Button
                      disabled={busy || t.role === "Pending"}
                      onClick={() =>
                        void change(
                          { action: "join", teamId: t.id },
                          "Request sent",
                        )
                      }
                    >
                      {t.role === "Pending" ? "Pending" : "Request to join"}
                    </Button>
                  </div>
                ))}
              {!teams.some(
                (t) => matches(t.name) && ["Join", "Pending"].includes(t.role),
              ) && <p>No other teams found.</p>}
            </>
          )}
          {dialog === "Team details" && team && (
            <>
              <b>{team.name}</b>
              <small>
                {team.apps.length} accessible applications ·{" "}
                {team.members.length} members
              </small>
              {team.members.map((m) => (
                <div className="line" key={m.id}>
                  <span className="grow">
                    {m.name}
                    <small>{m.role}</small>
                  </span>
                  {team.role === "Lead" && m.role === "Member" && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        if (
                          confirm(
                            `Give ${m.name} lead access to every app in this team?`,
                          )
                        )
                          void change(
                            { action: "promote", memberId: m.id, teamId: id },
                            "Lead added",
                          );
                      }}
                    >
                      Make lead
                    </Button>
                  )}
                </div>
              ))}
              {team.requests.length > 0 && (
                <Button variant="outline" onClick={() => open("Notifications")}>
                  Review join requests ({team.requests.length})
                </Button>
              )}
              {team.apps.map((a) => (
                <button
                  className="line"
                  key={a.id}
                  onClick={() => open("Application canvas", a.id)}
                >
                  <AppLogo name={a.name} />
                  {a.name}
                  <ChevronRight className="ml-auto" />
                </button>
              ))}
              {team.role === "Lead" && (
                <Button onClick={() => open(actions[1], team.id)}>
                  Onboard an app
                </Button>
              )}
            </>
          )}
          {dialog === "Application canvas" && app && (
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
        <button className="toast" onClick={() => tell("")}>
          <Check />
          {notice}
          <X />
        </button>
      )}
    </>
  );
}
