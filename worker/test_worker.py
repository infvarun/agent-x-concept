import base64
import json
import os
import tempfile
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread
from unittest.mock import patch
from uuid import uuid4

import httpx
from cryptography.exceptions import InvalidTag

from . import __main__ as worker
from . import memory
from .config import App, ServiceNow, Task, deployment, directory
from .integrations import TABLES, evidence, health, records
from .vault import Vault

TASK = Task(
    teamId="team",
    appId="app",
    userId="user",
    sessionId="session",
    mode="Ask",
    browser=False,
    prompt="hello",
    context="",
    history=[],
)
SN = ServiceNow(instance="example.service-now.com", ci="a" * 32)


class Tests(unittest.IsolatedAsyncioTestCase):
    def test_remote_database_refused(self):
        with patch.dict(
            os.environ,
            {"DATABASE_URL": "postgresql://user:pass@example.org:5436/postgres"},
        ), self.assertRaises(ValueError):
            memory.connect()

    @unittest.skipUnless(
        os.getenv("OPS_TEST_PGVECTOR") == "1", "Requires local test database"
    )
    def test_memory(self):
        task = TASK.model_copy(update={"sessionId": str(uuid4())})
        v = json.dumps([1] + [0] * 1535)
        other = json.dumps([0, 1] + [0] * 1534)
        with memory.connect() as db:
            db.execute(
                "INSERT INTO ops_directories(scope) VALUES (%s)", (task.sessionId,)
            )
            db.execute(
                """INSERT INTO ops_sessions(scope,owner_id,id,updated,app_id,title,mode,messages)
                          VALUES (%s,%s,%s,0,%s,'test','Ask','[]')""",
                (task.sessionId, task.userId, task.sessionId, task.appId),
            )
        try:
            self.assertEqual(memory.recall(task, v), [])
            memory.remember(task, v, "best match")
            memory.remember(task, other, "other")
            self.assertEqual(memory.recall(task, v)[0], ("hello", "best match"))
            self.assertEqual(
                memory.recall(task.model_copy(update={"teamId": "different"}), v), []
            )
            for field in ("appId", "userId", "sessionId"):
                with self.assertRaises(ValueError):
                    memory.recall(task.model_copy(update={field: "different"}), v)
        finally:
            with memory.connect() as db:
                db.execute("DELETE FROM ops_sessions WHERE scope=%s", (task.sessionId,))
                db.execute(
                    "DELETE FROM ops_directories WHERE scope=%s", (task.sessionId,)
                )
        with memory.connect() as db:
            self.assertFalse(
                db.execute(
                    "SELECT 1 FROM worker_memory WHERE session_id=%s", (task.sessionId,)
                ).fetchall()
            )
        with self.assertRaises(ValueError):
            memory.remember(task, v, "late response")

    async def test_mapping(self):
        with (
            tempfile.TemporaryDirectory() as tmp,
            patch.dict(os.environ, {"OPS_CONFIG_DIR": tmp}),
        ):
            (directory() / "apps.json").write_text(
                json.dumps({"team": {"app": {"servicenow": SN.model_dump()}}})
            )
            self.assertEqual(deployment("team", "app").servicenow, SN)
            self.assertEqual(deployment("other", "app"), App())
            self.assertEqual(deployment("team", "other"), App())
            self.assertEqual(
                await evidence(TASK, App(health="https://example.org")), {}
            )
            with self.assertRaises(ValueError):
                App(health="file:///etc/passwd")
            with self.assertRaises(ValueError):
                Task.model_validate({**TASK.model_dump(), "url": "https://example.com"})

    def test_vault(self):
        with (
            tempfile.TemporaryDirectory() as tmp,
            patch.dict(
                os.environ,
                {
                    "OPS_CONFIG_DIR": tmp,
                    "OPS_VAULT_KEY": base64.b64encode(os.urandom(32)).decode(),
                },
            ),
        ):
            vault = Vault("team", "app", SN)
            vault.store("secret-token")
            self.assertEqual(vault.read(), "secret-token")
            self.assertNotIn(b"secret-token", vault.path.read_bytes())
            other = Vault("team", "other", SN)
            other.path.write_bytes(vault.path.read_bytes())
            with self.assertRaises(InvalidTag):
                other.read()

    async def test_scoped_read(self):
        def serve(request):
            scope = "sys_id" if request.url.path.endswith("/cmdb_ci") else "cmdb_ci"
            self.assertEqual(request.method, "GET")
            self.assertEqual(request.url.host, SN.instance)
            self.assertEqual(
                request.url.params["sysparm_query"],
                f"{scope}={SN.ci}^ORDERBYDESCsys_updated_on",
            )
            return httpx.Response(
                200, json={"result": [{scope: SN.ci, "sensitive": "omit"}]}
            )

        async with httpx.AsyncClient(transport=httpx.MockTransport(serve)) as client:
            for table in TABLES:
                self.assertEqual(await records(client, SN, table), [{}])
            with self.assertRaises(ValueError):
                await records(client, SN, "sys_user")

    async def test_scope_mismatch(self):
        transport = httpx.MockTransport(
            lambda _: httpx.Response(200, json={"result": [{"cmdb_ci": "other"}]})
        )
        async with httpx.AsyncClient(transport=transport) as client:
            with self.assertRaises(ValueError):
                await records(client, SN, "incident")


class Loopback(BaseHTTPRequestHandler):
    def do_GET(self):
        self.server.calls.append(self.path)
        self.send_response(302)
        self.send_header("Location", "/not-allowed")
        self.end_headers()

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.server.calls.append((self.path, self.headers.get("Authorization"), body))
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        payload = {
            "id": "chatcmpl-test",
            "object": "chat.completion",
            "created": 1,
            "model": "gpt-4.1-mini",
            "choices": [
                {
                    "index": 0,
                    "message": {"role": "assistant", "content": "fixture answer"},
                    "finish_reason": "stop",
                }
            ],
        }
        self.wfile.write(json.dumps(payload).encode())


class Integration(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.server = HTTPServer(("127.0.0.1", 0), Loopback)
        self.url = f"http://127.0.0.1:{self.server.server_port}"
        self.server.calls = []
        Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    async def test_redirect(self):
        self.assertEqual(
            await health(App(health=self.url + "/check")), {"http_status": 302}
        )
        self.assertEqual(self.server.calls, ["/check"])

    async def test_sdk(self):
        with (
            patch.object(worker, "OPENAI", self.url + "/v1"),
            patch.dict(os.environ, {"OPENAI_MODEL": "gpt-4.1-mini"}),
        ):
            self.assertEqual(
                await worker.complete(TASK, "hello", "fixture"), "fixture answer"
            )
        path, auth, body = self.server.calls[0]
        self.assertEqual((path, auth), ("/v1/chat/completions", "Bearer fixture"))
        self.assertFalse(body.get("tools"))
