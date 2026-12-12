CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE IF NOT EXISTS worker_memory (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    workspace text NOT NULL,
    team_id text NOT NULL,
    app_id text NOT NULL,
    session_id text NOT NULL,
    user_id text NOT NULL,
    question text NOT NULL,
    answer text NOT NULL,
    embedding vector(1536) NOT NULL,
    FOREIGN KEY (workspace, user_id, session_id)
        REFERENCES ops_sessions(scope, owner_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS worker_scope
ON worker_memory (team_id, app_id, session_id, user_id, id DESC);
