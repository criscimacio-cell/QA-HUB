"""Check whether local Ollama is running and the pinned model is installed.

Only ever calls GET /api/tags on the loopback Ollama URL from the config. It sends no
prompt and no user data.
"""

from __future__ import annotations

from typing import Literal

import httpx
from pydantic import BaseModel

AiStatus = Literal["disabled", "unavailable", "model_missing", "available"]
PROBE_TIMEOUT_S = 2.0


class AiHealth(BaseModel):
    status: AiStatus
    model: str
    message: str


def _matches(installed: str, wanted: str) -> bool:
    if installed == wanted:
        return True
    # "llama3.2" in settings means "llama3.2:latest" in Ollama.
    return ":" not in wanted and installed == f"{wanted}:latest"


async def probe(
    ollama_url: str,
    model: str,
    enabled: bool,
    transport: httpx.AsyncBaseTransport | None = None,
) -> AiHealth:
    if not enabled:
        return AiHealth(
            status="disabled",
            model=model,
            message="AI is turned off in Settings. Template features keep working.",
        )
    try:
        # trust_env=False: never route loopback calls through a proxy from the environment.
        async with httpx.AsyncClient(
            base_url=ollama_url, timeout=PROBE_TIMEOUT_S, transport=transport, trust_env=False
        ) as client:
            response = await client.get("/api/tags")
            response.raise_for_status()
            names = [m["name"] for m in response.json().get("models", [])]
    except (httpx.HTTPError, ValueError, KeyError, TypeError, AttributeError):
        return AiHealth(
            status="unavailable",
            model=model,
            message="Ollama is not reachable. Start it with: ollama serve "
            "(or: sudo systemctl start ollama).",
        )
    if not any(_matches(n, model) for n in names):
        return AiHealth(
            status="model_missing",
            model=model,
            message=f"Ollama is running but the model is not installed. Run: ollama pull {model}",
        )
    return AiHealth(status="available", model=model, message="Local AI is ready.")
