import json
import os
from pathlib import Path

import httpx
import psycopg
from psycopg.conninfo import conninfo_to_dict

from .config import Task


def connect():
    options = conninfo_to_dict(os.environ["DATABASE_URL"])
    if options.get("host") != "127.0.0.1" or options.get("port") != "5436":
        raise ValueError("Worker requires local Postgres")
    return psycopg.connect(
        host="127.0.0.1",
        hostaddr="127.0.0.1",
        port=5436,
        user=options["user"],
        password=options["password"],
        dbname=options["dbname"],
        connect_timeout=4,
        options="-c statement_timeout=5000",
    )


async def embed(prompt: str, key: str):
    async with httpx.AsyncClient(timeout=20, trust_env=False) as client:
        response = await client.post(
            "https://api.openai.com/v1/embeddings",
            headers={"Authorization": f"Bearer {key}"},
            json={"model": "text-embedding-3-small", "input": prompt[:2000]},
        )
        response.raise_for_status()
        return json.dumps(response.json()["data"][0]["embedding"], allow_nan=False)


def workspace(db, task: Task):
    app_id = "" if task.appId == "general" else task.appId
    rows = db.execute(
        "SELECT scope FROM ops_sessions WHERE owner_id=%s AND id=%s AND app_id=%s",
        (task.userId, task.sessionId, app_id),
    ).fetchall()
    if len(rows) != 1:
        raise ValueError("Missing or ambiguous workspace")
    return rows[0][0]


def recall(task: Task, vector: str):
    with connect() as db:
        scope = workspace(db, task)
        if db.execute("SELECT to_regclass('worker_memory')").fetchone()[0] is None:
            db.execute("SELECT pg_advisory_xact_lock(7272742)")
            db.execute(Path(__file__).with_name("init.sql").read_text())
        return db.execute(
            """SELECT question, answer FROM worker_memory
               WHERE workspace=%s AND team_id=%s AND app_id=%s AND session_id=%s AND user_id=%s
               ORDER BY embedding <=> %s::vector, id DESC LIMIT 3""",
            (scope, *task.scope, vector),
        ).fetchall()


def remember(task: Task, vector: str, text: str):
    with connect() as db:
        db.execute(
            """INSERT INTO worker_memory
               (workspace, team_id, app_id, session_id, user_id, question, answer, embedding)
               VALUES (%s,%s,%s,%s,%s,%s,%s,%s::vector)""",
            (workspace(db, task), *task.scope, task.prompt[:2000], text[:3000], vector),
        )
