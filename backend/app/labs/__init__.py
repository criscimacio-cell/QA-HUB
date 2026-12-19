"""Practice labs: small simulated systems with known, documented defects (FR-016/017, AC08, AC21).

Nothing here contacts a real system. Each lab is pure Python over a JSON state, so a reset
from the same seed always gives the same starting point.
"""

from __future__ import annotations

from app.labs.base import Lab, LabError
from app.labs.claims import CLAIMS_LAB
from app.labs.eligibility_api import API_LAB
from app.labs.login import LOGIN_LAB

LABS: dict[str, Lab] = {lab.key: lab for lab in (LOGIN_LAB, API_LAB, CLAIMS_LAB)}

__all__ = ["LABS", "Lab", "LabError"]
