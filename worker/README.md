# Local OpsPilot worker

Run from the project root with Python 3.12, Node, Docker Compose and the Node dependencies installed. Use a trusted, single-user local deployment. The Node API authorizes each turn and supplies the IDs and history over stdin; never expose this subprocess to direct network requests.

```sh
python3 -m venv worker/.venv
. worker/.venv/bin/activate
# Upgrading a v1 environment? First run: pip uninstall github-copilot-sdk
pip install -r worker/requirements.txt
python -m copilot download-runtime
python -m playwright install chromium --only-shell
export OPS_PYTHON="$PWD/worker/.venv/bin/python"
export POSTGRES_PASSWORD="$(openssl rand -hex 32)"
export DATABASE_URL="postgres://postgres:${POSTGRES_PASSWORD}@127.0.0.1:5436/postgres"
docker compose up -d --wait db
node scripts/migrate.mjs
docker compose exec -T db psql -U postgres -v ON_ERROR_STOP=1 < worker/init.sql
read -rsp 'OpenAI API key: ' OPENAI_API_KEY; export OPENAI_API_KEY
npm run dev
```

Compose **requires** `POSTGRES_PASSWORD` (no fallback). Generate it only once, save it securely and reuse it for the volume; URL-encode any special characters in `DATABASE_URL`. Use the same exported environment for Node and Python. Run Node migrations **before** `worker/init.sql`: memory references `ops_sessions` and cascades on session deletion. The worker can also initialize memory on first lookup after migration. Without the database or embeddings, answers use recent history only.

`python -m worker` reads one JSON task and emits `{"text":"..."}`. Microsoft Copilot SDK v2 (`microsoft-copilot-sdk`) uses the `copilot` import namespace; never install both SDK packages in one environment. The worker explicitly spawns the pinned runtime over stdio instead of using in-process hosting. Each turn has an isolated temporary home, no model tools and no GitHub login. OpenAI receives the prompt, history, relevant scoped memory and evidence via BYOK (`OPENAI_MODEL` defaults to `gpt-4.1-mini`), plus prompt text for `text-embedding-3-small`. API billing applies. Do not put credentials in prompts or app context.

## Optional deployment mapping

Create `~/.config/ops-worker/apps.json` outside the checkout (or set `OPS_CONFIG_DIR`). Restrict directory permissions to the operator. Use actual team and app IDs:

```json
{"team-id":{"app-id":{"health":"https://example.org/health","servicenow":{"instance":"example.service-now.com","ci":"0123456789abcdef0123456789abcdef"}}}}
```

Both entries are optional. Browser access checks only the configured endpoint when enabled, without following redirects or executing page content. For ServiceNow, export `OPS_VAULT_KEY` from a secret manager (generate once with `openssl rand -base64 32`); keep it separate from the vault. Run `python -m worker.vault team-id app-id` to enter a read-only bearer token. AES-GCM binds it to that team, app, instance and CI. Repeat for token rotation or mapping changes. Incident, change, request and CMDB keywords select fixed GET lookups (latest ten rows, exact `cmdb_ci` or CMDB `sys_id`); missing scope fields fail closed. Restrict the account with corresponding ServiceNow ACLs.

## Tests

`python -m unittest worker.test_worker -v` uses Chromium, a loopback OpenAI fixture with the real Copilot runtime, and mocked ServiceNow. For vector isolation and deletion tests, run with `OPS_TEST_PGVECTOR=1` against a migrated disposable local database. No real provider tokens are needed for tests.
