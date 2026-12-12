import os
from pathlib import Path
from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    HttpUrl,
    StringConstraints,
    field_validator,
)

Identifier = Annotated[
    str, StringConstraints(min_length=1, max_length=128, pattern=r"^[^\x00-\x1f]+$")
]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, frozen=True)


class Message(Strict):
    role: Literal["user", "assistant"]
    text: str = Field(max_length=16000)


class Task(Strict):
    teamId: Identifier
    appId: Identifier
    sessionId: Identifier
    userId: Identifier
    context: str = Field(max_length=12000)
    history: list[Message]
    prompt: str = Field(min_length=1, max_length=12000)
    mode: Literal["Ask", "Agent", "Plan"]
    browser: bool

    @property
    def scope(self):
        return self.teamId, self.appId, self.sessionId, self.userId


class ServiceNow(Strict):
    instance: str = Field(pattern=r"^[a-z0-9][a-z0-9-]{0,62}\.service-now\.com$")
    ci: str = Field(pattern=r"^[a-f0-9]{32}$")


class App(Strict):
    health: HttpUrl | None = None
    servicenow: ServiceNow | None = None

    @field_validator("health")
    @classmethod
    def safe_url(cls, value):
        if not value:
            return None
        if value.username or value.password or value.fragment or value.query:
            raise ValueError("Use a health URL without credentials, query or fragment")
        if value.scheme != "https" and value.host not in ("127.0.0.1", "[::1]"):
            raise ValueError("HTTPS required except for loopback development")
        return value


def directory():
    return Path(os.getenv("OPS_CONFIG_DIR", "~/.config/ops-worker")).expanduser()


def deployment(team: str, app: str) -> App:
    # No request-derived filenames; absence of an exact key grants no integrations.
    import json

    path = directory() / "apps.json"
    if not path.exists():
        return App()
    mapping = json.loads(path.read_text(encoding="utf8"))
    return App.model_validate(mapping.get(team, {}).get(app, {}))
