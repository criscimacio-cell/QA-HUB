from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field

FICTIONAL_NAMES = (
    "Test Member Alpha",
    "Test Member Bravo",
    "Test Member Charlie",
    "Test Member Delta",
    "Test Member Echo",
    "Test Member Foxtrot",
)


class LabError(ValueError):
    """The learner's action is not valid for this lab (shown as a 422 with this message)."""


@dataclass(frozen=True)
class Defect:
    id: str
    title: str
    severity: str  # suggestion, S1–S4 (docs/planning/17)
    contract_ref: str
    how_to_find: str
    explanation: str


@dataclass(frozen=True)
class Task:
    text: str
    hint: str


@dataclass(frozen=True)
class Lab:
    key: str
    title: str
    summary: str
    objective: str
    lesson_keys: tuple[str, ...]
    contract: tuple[str, ...]
    tasks: tuple[Task, ...]
    defects: tuple[Defect, ...]
    initial_state: Callable[[int], dict]
    act: Callable[[dict, str, dict], dict]  # mutates state, returns the visible result
    view: Callable[[dict], dict]
    actions: tuple[str, ...] = field(default_factory=tuple)


def name_for(seed: int, index: int) -> str:
    return FICTIONAL_NAMES[(seed + index) % len(FICTIONAL_NAMES)]
