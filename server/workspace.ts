import { randomUUID } from "node:crypto";
import { answer, live, type Message, type Task } from "./assistant.js";
import { demonstrate, fixtures } from "./harness.js";
import { transaction, type Query } from "./database.js";
import {
  changeDirectory,
  Problem,
  required,
  samples,
  visibleTeams,
  type Command,
  type Viewer,
  type Team,
} from "./directory.js";

type Session = {
  id: string;
  title: string;
  appId: string;
  mode: Task["mode"];
  updated: number;
  messages: Message[];
  runId: string | null;
};

function titleFrom(prompt: string) {
  const clean = prompt.replace(/\s+/g, " ").trim();
  if (clean.length <= 52) return clean;
  const cut = clean.slice(0, 52);
  const space = cut.lastIndexOf(" ");
  return `${(space > 20 ? cut.slice(0, space) : cut).trimEnd()}...`;
}

async function save(query: Query, viewer: Viewer, s: Session) {
  await query(
    `insert into ops_sessions (scope, owner_id, id, title, app_id, mode, updated, messages, run_id)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
    on conflict(scope, owner_id, id) do update set
      mode=excluded.mode,updated=excluded.updated,messages=excluded.messages,run_id=excluded.run_id`,
    [
      viewer.scope,
      viewer.id,
      s.id,
      s.title,
      s.appId,
      s.mode,
      s.updated,
      JSON.stringify(s.messages),
      s.runId,
    ],
  );
}

async function seed(query: Query, viewer: Viewer, team: Team) {
  const examples = [
    [
      "Investigate login failures · INC0012845",
      "Ask",
      "Salesforce login failures started after the morning release. How should we triage INC0012845?",
      "First confirm which regions are affected and whether existing sessions still work. Compare the first reported failure with the release timeline and vendor status. Ask Identity Operations to review the sign-in incident before proposing a rollback.",
    ],
    [
      "Plan maintenance window for CHG003421",
      "Plan",
      "Draft a Workday maintenance plan for CHG003421 that avoids payroll processing.",
      "Confirm payroll cutoffs and integration schedules with HR systems support. Reserve a 60-minute window: 15 minutes for prechecks, 20 for the change, 10 for validation and 15 for rollback. Notify stakeholders when integrations resume.",
    ],
    [
      "Review failed batch jobs",
      "Agent",
      "Two overnight SAP jobs failed after an incomplete file transfer. Prepare a handoff for SAP Basis.",
      "The overnight feed is incomplete. Confirm the expected file count with the upstream owner and check for partially posted records. Ask SAP Basis to validate restart points before rerunning either job. Reconcile totals before releasing dependent jobs.",
    ],
  ] as const;
  for (const [index, [title, mode, prompt, text]] of examples.entries()) {
    await save(query, viewer, {
      id: randomUUID(),
      title,
      mode,
      appId: team.apps[index].id,
      updated: Date.now() - [23, 185, 1490][index] * 60000,
      runId: null,
      messages: [
        { role: "user", text: prompt },
        {
          role: "assistant",
          text,
          steps: demonstrate({
            appName: team.apps[index].name,
            prompt,
            context: team.apps[index].context,
            mode,
            browser: team.apps[index].browser,
          }).steps,
        },
      ],
    });
  }
}

// Lock only during a read/modify/write cycle. Never hold a connection during inference.
async function withDirectory<T>(
  viewer: Viewer,
  work: (query: Query, teams: Team[]) => Promise<T>,
) {
  return transaction(async (query) => {
    const created = await query(
      "insert into ops_directories(scope) values($1) on conflict do nothing returning scope",
      [viewer.scope],
    );
    const [{ teams }] = await query<{ teams: Team[] }>(
      "select teams from ops_directories where scope=$1 for update",
      [viewer.scope],
    );
    if (viewer.sample && created.length) {
      teams.push(...samples(viewer));
      await seed(query, viewer, teams[0]);
      await query("update ops_directories set teams=$2 where scope=$1", [
        viewer.scope,
        JSON.stringify(teams),
      ]);
    }
    return work(query, teams);
  });
}

async function list(query: Query, viewer: Viewer) {
  const sessions = await query<Session>(
    `select id, title, app_id as "appId", mode, updated::float8 as updated, messages, run_id as "runId"
    from ops_sessions where scope=$1 and owner_id=$2 order by updated desc, id`,
    [viewer.scope, viewer.id],
  );
  for (const session of sessions) {
    if (session.runId && Date.now() - session.updated > 660_000) {
      session.runId = null;
      session.messages.push({
        role: "assistant",
        text: "The request timed out. Please try again.",
      });
      await save(query, viewer, session);
    }
  }
  return sessions;
}

function state(viewer: Viewer, directory: Team[], sessions: Session[]) {
  const teams = visibleTeams(directory, viewer.id);
  const available = new Set(
    teams.flatMap((team) => team.apps.map((app) => app.id)),
  );
  return {
    user: viewer.name,
    teams,
    sample: viewer.sample,
    live: live(),
    fixtures: fixtures(),
    sessions: sessions
      .filter((s) => !s.appId || available.has(s.appId))
      .map(({ runId, ...session }) => ({
        ...session,
        running: Boolean(runId),
      })),
  };
}

async function begin(
  query: Query,
  viewer: Viewer,
  directory: Team[],
  sessions: Session[],
  cmd: Command,
) {
  const prompt = required(cmd.prompt);
  const current = sessions.find((s) => s.id === cmd.sessionId);
  if (cmd.sessionId && !current) throw new Problem("Session not found.", 404);
  if (current?.runId)
    throw new Problem("This session is already running.", 409);
  if (current && cmd.appId !== undefined && current.appId !== cmd.appId)
    throw new Problem("Start a new session to change apps.", 409);
  if (!current && sessions.length >= 100)
    throw new Problem("Delete a session to start another.", 409);
  if (current && current.messages.length >= 100)
    throw new Problem("Start a new session to continue.", 409);
  if (sessions.filter((s) => s.runId).length >= 3)
    throw new Problem("Wait for a running session to finish.", 429);
  const appId = current?.appId ?? cmd.appId ?? "";
  const team = visibleTeams(directory, viewer.id).find((t) =>
    appId ? t.apps.some((a) => a.id === appId) : t.id === cmd.teamId,
  );
  const app = team?.apps.find((a) => a.id === appId);
  if (
    (appId && !app) ||
    (cmd.teamId &&
      (team?.id !== cmd.teamId || !["Lead", "Member"].includes(team.role)))
  )
    throw new Problem("Access denied.", 403);
  const mode = cmd.mode ?? current?.mode ?? "Ask";
  const sessionId = current?.id ?? randomUUID();
  const history = current?.messages ?? [];
  const runId = randomUUID();
  await save(query, viewer, {
    id: sessionId,
    title: current?.title ?? titleFrom(prompt),
    appId,
    mode,
    updated: Date.now(),
    messages: [...history, { role: "user", text: prompt }],
    runId,
  });
  const task: Task = {
    teamId: team?.id ?? "",
    appId,
    sessionId,
    userId: viewer.id,
    context: app?.context ?? "",
    history: history.slice(-16),
    prompt,
    mode,
    browser: app?.browser ?? false,
  };
  return { task, runId, appName: app?.name ?? "" };
}

export async function workspace(viewer: Viewer, cmd?: Command) {
  const result = await withDirectory(viewer, async (query, teams) => {
    if (cmd?.action === "delete") {
      const removed = await query(
        "delete from ops_sessions where scope=$1 and owner_id=$2 and id=$3 returning id",
        [viewer.scope, viewer.id, required(cmd.sessionId)],
      );
      if (!removed.length) throw new Problem("Session not found.", 404);
    } else if (cmd && cmd.action !== "send") {
      changeDirectory(teams, viewer, cmd);
      await query("update ops_directories set teams=$2 where scope=$1", [
        viewer.scope,
        JSON.stringify(teams),
      ]);
    }
    const sessions = await list(query, viewer);
    if (cmd?.action === "send")
      return begin(query, viewer, teams, sessions, cmd);
    return state(viewer, teams, sessions);
  });
  if (!("task" in result)) return result;
  const { task, runId, appName } = result;
  const reply = await answer(task, appName).catch(() => ({
    text: "The assistant could not finish this request. Check the provider or worker configuration before retrying.",
  }));
  return withDirectory(viewer, async (query, teams) => {
    // A deleted or expired request must not be resurrected by a late reply.
    await query(
      `update ops_sessions set messages=messages || $5::jsonb, run_id=null, updated=$6
      where scope=$1 and owner_id=$2 and id=$3 and run_id=$4`,
      [
        viewer.scope,
        viewer.id,
        task.sessionId,
        runId,
        JSON.stringify([
          {
            role: "assistant",
            text: reply.text,
            ...(reply.steps?.length ? { steps: reply.steps } : {}),
          },
        ]),
        Date.now(),
      ],
    );
    return state(viewer, teams, await list(query, viewer));
  });
}
