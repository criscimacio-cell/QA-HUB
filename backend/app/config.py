"""Runtime configuration.

Everything here is read once at startup. Unsafe values stop the app instead of being
silently corrected, so a typo can never expose the app to the network.
"""

from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlsplit

LOOPBACK_HOST = "127.0.0.1"
DEFAULT_PORT = 8765
DEFAULT_OLLAMA_URL = "http://127.0.0.1:11434"
REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_FRONTEND_DIST = REPO_ROOT / "frontend" / "dist"
DEFAULT_CONTENT_DIR = REPO_ROOT / "content"


class ConfigError(ValueError):
    """Raised when a setting would make the app unsafe or unusable."""


@dataclass(frozen=True)
class Config:
    data_dir: Path
    host: str = LOOPBACK_HOST
    port: int = DEFAULT_PORT
    ollama_url: str = DEFAULT_OLLAMA_URL
    frontend_dist: Path = DEFAULT_FRONTEND_DIST
    content_dir: Path = DEFAULT_CONTENT_DIR
    tools_port: int = 0  # page tools (My tools) listener; 0 means port + 1

    def __post_init__(self) -> None:
        if self.host != LOOPBACK_HOST:
            raise ConfigError(f"Host must be {LOOPBACK_HOST} (loopback only); got {self.host!r}.")
        if not 1024 <= self.port <= 65535:
            raise ConfigError(f"Port must be between 1024 and 65535; got {self.port}.")
        parts = urlsplit(self.ollama_url)
        if parts.scheme != "http" or parts.hostname not in {"127.0.0.1", "localhost"}:
            raise ConfigError(
                "Ollama URL must be http on 127.0.0.1 or localhost; "
                f"got {self.ollama_url!r}. Remote AI is not allowed."
            )
        if parts.path not in {"", "/"} or parts.query or parts.username or parts.password:
            raise ConfigError(f"Ollama URL must be only scheme, host and port; got {self.ollama_url!r}.")
        data_dir = self.data_dir.expanduser().resolve()
        if data_dir == REPO_ROOT or REPO_ROOT in data_dir.parents:
            raise ConfigError(
                f"Data directory {data_dir} is inside the repository. "
                "Keep data outside it so it can never be committed (decision P1-2)."
            )
        object.__setattr__(self, "data_dir", data_dir)
        if self.tools_port == 0:
            object.__setattr__(self, "tools_port", self.port + 1)
        if not 1024 <= self.tools_port <= 65535 or self.tools_port == self.port:
            raise ConfigError(
                "Tools port must be between 1024 and 65535 and differ from the app port; "
                f"got {self.tools_port}."
            )

    @property
    def db_path(self) -> Path:
        return self.data_dir / "qa_companion.db"

    @property
    def backups_dir(self) -> Path:
        return self.data_dir / "backups"

    @property
    def attachments_dir(self) -> Path:
        return self.data_dir / "attachments"

    @property
    def logs_dir(self) -> Path:
        return self.data_dir / "logs"

    @property
    def allowed_hosts(self) -> frozenset[str]:
        return frozenset({f"127.0.0.1:{self.port}", f"localhost:{self.port}"})

    @property
    def allowed_origins(self) -> frozenset[str]:
        return frozenset(f"http://{h}" for h in self.allowed_hosts)


def default_data_dir(env: Mapping[str, str]) -> Path:
    base = env.get("XDG_DATA_HOME") or str(Path.home() / ".local" / "share")
    return Path(base) / "qa-companion"


def load_config(env: Mapping[str, str] | None = None) -> Config:
    env = os.environ if env is None else env
    try:
        port = int(env.get("QA_COMPANION_PORT", DEFAULT_PORT))
    except ValueError as exc:
        raise ConfigError("QA_COMPANION_PORT must be a number.") from exc
    try:
        tools_port = int(env.get("QA_COMPANION_TOOLS_PORT", 0))
    except ValueError as exc:
        raise ConfigError("QA_COMPANION_TOOLS_PORT must be a number.") from exc
    return Config(
        data_dir=Path(env.get("QA_COMPANION_DATA_DIR") or default_data_dir(env)),
        host=env.get("QA_COMPANION_HOST", LOOPBACK_HOST),
        port=port,
        ollama_url=env.get("QA_COMPANION_OLLAMA_URL", DEFAULT_OLLAMA_URL),
        frontend_dist=Path(env.get("QA_COMPANION_FRONTEND_DIST") or DEFAULT_FRONTEND_DIST),
        content_dir=Path(env.get("QA_COMPANION_CONTENT_DIR") or DEFAULT_CONTENT_DIR),
        tools_port=tools_port,
    )
