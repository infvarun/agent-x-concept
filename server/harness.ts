export type Step = {
  kind: "thought" | "search" | "read" | "edit" | "browser" | "ticket";
  title: string;
  detail: string;
};

type RecordRow = {
  number: string;
  summary: string;
  state: string;
  owner: string;
};
type Book = {
  name: string;
  incidents: RecordRow[];
  changes: RecordRow[];
  requests: RecordRow[];
  ci: string;
};

const books: Book[] = [
  {
    name: "Salesforce CRM",
    incidents: [
      {
        number: "INC0012845",
        summary: "Login failures in the Americas after the 09:40 release",
        state: "In Progress",
        owner: "Identity Operations",
      },
      {
        number: "INC0012790",
        summary: "Opportunity export times out above 5,000 rows",
        state: "On Hold",
        owner: "CRM Support",
      },
    ],
    changes: [
      {
        number: "CHG003418",
        summary: "Salesforce release 2026.12, deployed 09:40 ET",
        state: "Implemented",
        owner: "CRM Release",
      },
    ],
    requests: [
      {
        number: "RITM004412",
        summary: "Add two sales managers to the forecast dashboard",
        state: "Open",
        owner: "CRM Support",
      },
    ],
    ci: "Salesforce CRM · Production · Operational · CRM Support",
  },
  {
    name: "Workday",
    incidents: [
      {
        number: "INC0012902",
        summary: "Time-off approvals delayed for one region",
        state: "In Progress",
        owner: "HR Systems",
      },
    ],
    changes: [
      {
        number: "CHG003421",
        summary: "Integration window Friday 22:00–23:00 ET, outside payroll",
        state: "Scheduled",
        owner: "HR Systems",
      },
    ],
    requests: [
      {
        number: "RITM004388",
        summary: "Read-only report access for a new HR analyst",
        state: "Pending approval",
        owner: "HR Systems",
      },
    ],
    ci: "Workday Production · Operational · HR Systems",
  },
  {
    name: "SAP S/4HANA",
    incidents: [
      {
        number: "INC0013010",
        summary: "Overnight finance feed stopped after 1,240 of 3,000 records",
        state: "In Progress",
        owner: "SAP Basis",
      },
      {
        number: "INC0012888",
        summary: "Goods-receipt batch posted a partial file",
        state: "Open",
        owner: "SAP Basis",
      },
    ],
    changes: [
      {
        number: "CHG003455",
        summary: "Batch calendar update awaiting business approval",
        state: "Assess",
        owner: "Finance Systems",
      },
    ],
    requests: [
      {
        number: "RITM004501",
        summary: "Restart approval for the finance interface",
        state: "Open",
        owner: "SAP Basis",
      },
    ],
    ci: "SAP S/4HANA Finance · Production · Degraded · SAP Basis",
  },
];

function bookFor(appName: string) {
  return (
    books.find((book) =>
      appName.toLowerCase().includes(book.name.split(" ")[0].toLowerCase()),
    ) ?? {
      name: appName || "General support",
      incidents: books[0].incidents,
      changes: books[1].changes,
      requests: books[2].requests,
      ci: "No configuration item selected",
    }
  );
}

function line(row: RecordRow) {
  return `${row.number} · ${row.state} · ${row.owner} — ${row.summary}`;
}

export function demonstrate(input: {
  appName: string;
  prompt: string;
  context: string;
  mode: "Ask" | "Agent" | "Plan";
  browser: boolean;
}) {
  const book = bookFor(input.appName);
  const ask = `${input.prompt} ${input.mode}`;
  const steps: Step[] = [
    {
      kind: "thought",
      title:
        input.mode === "Plan" ? "Planning the change" : "Reviewing the request",
      detail: input.prompt.replace(/\s+/g, " ").slice(0, 160),
    },
  ];
  if (input.context)
    steps.push({
      kind: "read",
      title: "Read context.md",
      detail: input.context.replace(/\s+/g, " ").slice(0, 180),
    });
  const evidence: string[] = [];
  if (/inc|incident|login|fail|triage|job|batch/i.test(ask)) {
    steps.push({
      kind: "search",
      title: "Searched sample incidents",
      detail: book.incidents.map((row) => row.number).join(", "),
    });
    evidence.push(book.incidents.map((row) => `- ${line(row)}`).join("\n"));
  }
  if (
    /chg|change|maintenance|window|plan/i.test(ask) ||
    input.mode === "Plan"
  ) {
    steps.push({
      kind: "ticket",
      title: "Checked sample changes",
      detail: book.changes
        .map((row) => `${row.number} · ${row.state}`)
        .join(", "),
    });
    evidence.push(book.changes.map((row) => `- ${line(row)}`).join("\n"));
  }
  if (/\breq|request|access/i.test(ask)) {
    steps.push({
      kind: "search",
      title: "Searched sample requests",
      detail: book.requests.map((row) => row.number).join(", "),
    });
    evidence.push(book.requests.map((row) => `- ${line(row)}`).join("\n"));
  }
  if (/cmdb|batch|job|sap|health|ci\b/i.test(ask) || input.browser) {
    steps.push({ kind: "read", title: "Read sample CMDB", detail: book.ci });
    evidence.push(`- ${book.ci}`);
  }
  if (input.browser && input.mode === "Agent")
    steps.push({
      kind: "browser",
      title: "Checked sample health",
      detail: "HTTP 200 from the fixture endpoint. No page content was stored.",
    });
  if (input.mode === "Agent")
    steps.push({
      kind: "edit",
      title: "Drafted sandbox/handoff.md",
      detail:
        "Sample draft only. Nothing was written to ServiceNow or the application.",
    });
  if (!evidence.length)
    evidence.push(`- ${line(book.incidents[0])}`, `- ${book.ci}`);
  const text = [
    `Offline guidance${input.appName ? ` for ${input.appName}` : ""}. Sample harness only — no live record was opened or changed.`,
    "",
    evidence.join("\n\n"),
    "",
    input.mode === "Plan"
      ? "Proposed checkpoints: confirm the window, run the precheck, validate with the business owner, then keep 15 minutes for rollback."
      : input.mode === "Agent"
        ? "The handoff draft names the owner, impact and the next check. Get approval before any production change."
        : "Start with the open sample record, confirm impact with its owner, and compare the timeline with the latest change.",
  ].join("\n");
  return {
    steps: steps.slice(0, 8).map((step) => ({
      kind: step.kind,
      title: step.title.slice(0, 80),
      detail: step.detail.slice(0, 240),
    })),
    text,
    evidence: evidence.join("\n").slice(0, 4000),
  };
}

export function fixtures() {
  return books.flatMap((book) =>
    (
      [
        ["Incident", book.incidents],
        ["Change", book.changes],
        ["Request", book.requests],
      ] as const
    ).flatMap(([kind, rows]) => rows.map((row) => ({ app: book.name, kind, ...row }))),
  );
}

export function lookupFixture(appName: string, context: string, name: string, query: string) {
  const book = bookFor(appName);
  const needle = query.toLowerCase().slice(0, 120);
  const pick = (rows: RecordRow[]) =>
    rows.filter((row) => !needle || `${row.number} ${row.summary} ${row.state} ${row.owner}`.toLowerCase().includes(needle));
  if (name === "search_incidents" || name === "search_changes" || name === "search_requests") {
    const rows = pick(name === "search_incidents" ? book.incidents : name === "search_changes" ? book.changes : book.requests);
    const label = name === "search_incidents" ? "incidents" : name === "search_changes" ? "changes" : "requests";
    return {
      step: {
        kind: name === "search_changes" ? "ticket" : "search",
        title: `Searched sample ${label}`,
        detail: rows.map((row) => row.number).join(", ") || `No matching sample ${label}`,
      } satisfies Step,
      output: rows.map(line).join("\n") || `No sample ${label} matched.`,
    };
  }
  if (name === "read_cmdb")
    return { step: { kind: "read", title: "Read sample CMDB", detail: book.ci } satisfies Step, output: book.ci };
  if (name === "read_context")
    return {
      step: { kind: "read", title: "Read context.md", detail: (context || "No runbook saved").slice(0, 180) } satisfies Step,
      output: context || "No runbook saved.",
    };
  if (name === "draft_handoff")
    return {
      step: {
        kind: "edit",
        title: "Drafted sandbox/handoff.md",
        detail: "Sample draft only. Nothing was written to ServiceNow.",
      } satisfies Step,
      output: "Include the draft in the answer. No file or ticket was changed.",
    };
  return {
    step: { kind: "thought", title: "Skipped an unknown tool", detail: "Only the sample catalog tools are available." } satisfies Step,
    output: "Unknown tool.",
  };
}
