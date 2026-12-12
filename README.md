# Optima

A Vite/React application support workspace. Teams own applications; leads approve requests, promote other leads and grant access per application. Chat sessions belong to one person and cannot change application mid-conversation.

## Quick start

Use Node 22.12+ and npm. From this directory:

```sh
npm ci
npm run dev
```

Open the loopback address printed by Vite. With no configuration this runs as a **single simulated user**, with sample support sessions and persistent local PGlite storage. Keep the development server on loopback; it is not a multi-user authentication boundary.

The OpenAI key saved for the hosted app does not reach a local dev server. To use your key locally, set it in that terminal and restart. Do not commit it or paste it into chat:

```sh
read -rsp 'OpenAI API key: ' OPENAI_API_KEY; export OPENAI_API_KEY
npm run dev
```

Home lists sample incidents, changes, and requests. Open one. Optima asks OpenAI to look through that fixture catalog, shows each tool step, and then writes the answer. Without the variable, the same records still produce offline guidance.

1. Create a team, or request membership and have a lead approve it via Notifications.
2. Onboard a custom, SaaS or COTS application. Select canvas nodes to edit shared `context.md`, enable a browser check or give members access. Node positions are temporary; configuration is saved in the database.
3. On Home, try **Triage INC0012845**, **Plan CHG003421**, or **Review SAP batch jobs**. Optima shows each sample lookup, then the answer. You can also select another application and choose Ask, Plan or Agent. A text attachment becomes part of the saved prompt. Never include secrets or unapproved information.
4. Return to Sessions to resume a conversation. Pending runs are stored before inference, not placed on a durable job queue. A server restart or hosting timeout can interrupt them.

## Local integrations

Follow [Python worker setup](worker/README.md) for Docker Postgres with pgvector, the Microsoft Copilot SDK with OpenAI BYOK, per-session retrieval, Playwright and read-only ServiceNow lookups. Run the workspace migration **before** initializing vector memory. Use a trusted secret manager for operator credentials. ServiceNow tokens are stored in a separate encrypted, app-bound vault. The model has no general-purpose browser, shell or filesystem access.

## Hosted differences

The [TypeScript API](server/README.md) uses signed Cursor person identities and managed PostgreSQL on private/team hosting. Use team visibility for collaboration. This is not Pfizer SSO. No example records are seeded there. With an `OPENAI_API_KEY` from App Secrets, the hosted API calls OpenAI Responses directly. Without one it provides offline guidance. Python, pgvector retrieval, ServiceNow and browser checks require the local runtime. No Azure or Bedrock credentials are used.

Before enterprise use, validate identity, data retention and third-party processing policies, access controls, audit requirements and runtime isolation with your organization. Chat records, attachments and shared runbooks are application data, not vault entries.

## Verification

```sh
npm run lint
npm run build
node --import tsx --test server/workspace.test.ts
```

The build applies migrations if `DATABASE_URL` is configured. The API tests use in-memory storage. See the worker guide for Python checks. Pfizer, Salesforce and SAP marks are from Wikimedia Commons and belong to their respective owners.
