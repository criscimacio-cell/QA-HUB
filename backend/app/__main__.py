"""Start the server: `uv run python -m app` (from the backend folder)."""

from __future__ import annotations

import sys

import uvicorn

from app.config import ConfigError, load_config
from app.main import create_app


def main() -> int:
    try:
        config = load_config()
        app = create_app(config)
    except ConfigError as exc:
        print(f"Configuration error: {exc}", file=sys.stderr)
        return 2
    print(f"QA Companion: open http://{config.host}:{config.port}")
    print(f"Data folder: {config.data_dir}")
    uvicorn.run(app, host=config.host, port=config.port, access_log=False, log_level="warning")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
