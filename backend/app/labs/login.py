"""Login lab: a simulated sign-in form with four planted defects and one decoy."""

from __future__ import annotations

from app.labs.base import Defect, Lab, LabError, Task

USERS = {"clerk.ana": "Clinic#2026", "clerk.ben": "Ward!Pass9"}
LOCK_AFTER = 5


def _initial(seed: int) -> dict:
    return {"seed": seed, "failed": {}, "log": []}


def _act(state: dict, action: str, params: dict) -> dict:
    if action != "login":
        raise LabError("This lab only has the action 'login'.")
    username = str(params.get("username", ""))[:100]
    password = str(params.get("password", ""))[:200]
    remember = bool(params.get("remember_me", False))
    key = username.strip().lower()  # usernames are not case-sensitive: correct (decoy)
    if key not in USERS:
        # DEFECT L2: reveals that the username does not exist (contract C2).
        result = {"ok": False, "message": "No account with this username."}
    elif password.strip() == USERS[key]:  # DEFECT L3: spaces trimmed before comparing (C3)
        state["failed"][key] = 0
        # DEFECT L4: "remember me" lasts 30 days instead of 7 (C5).
        hours = 30 * 24 if remember else 8
        result = {"ok": True, "message": f"Welcome, {key}.", "session_hours": hours}
    else:
        state["failed"][key] = state["failed"].get(key, 0) + 1
        # DEFECT L1: never locks, however many failures (C1).
        result = {
            "ok": False,
            "message": "Invalid username or password.",
            "failed_attempts": state["failed"][key],
        }
    state["log"] = (state["log"] + [{"username": username, "remember_me": remember, **result}])[-50:]
    return result


def _view(state: dict) -> dict:
    return {
        "test_accounts": [{"username": u, "password": p} for u, p in USERS.items()],
        "attempt_log": state["log"],
    }


LOGIN_LAB = Lab(
    key="login",
    title="Login form",
    summary="A clinic staff sign-in page. Check it against its rules.",
    objective="Find where the sign-in behaviour breaks its written rules, and write each finding as a defect.",
    lesson_keys=("manual.boundary-values", "defects.writing-defect-tickets"),
    contract=(
        "C1: After 5 wrong passwords in a row, the account is locked and shows 'Account locked. Try again later.'",
        "C2: A wrong username and a wrong password both show 'Invalid username or password.' "
        "(never reveal which one was wrong).",
        "C3: Passwords are compared exactly, including spaces and letter case.",
        "C4: Usernames are not case-sensitive (CLERK.ANA = clerk.ana).",
        "C5: 'Remember me' keeps you signed in for 7 days; without it, 8 hours.",
    ),
    tasks=(
        Task(
            "Sign in with a test account, with and without 'Remember me'.",
            "Compare the session length with C5.",
        ),
        Task("Try a username that does not exist.", "Read the message word for word and compare it with C2."),
        Task("Try the right password with a space before or after it.", "C3 says spaces count."),
        Task(
            "Enter a wrong password six times for the same user.", "What should happen after the fifth? (C1)"
        ),
        Task("Try the username in capital letters.", "Not every difference is a defect: check C4."),
    ),
    defects=(
        Defect(
            "L1",
            "Account never locks after 5 failed attempts",
            "S1",
            "C1",
            "Enter a wrong password six or more times for clerk.ana.",
            "The counter goes up but the account is never locked, so passwords can be guessed without limit. "
            "Security defect: S1 suggested.",
        ),
        Defect(
            "L2",
            "Login error reveals that a username does not exist",
            "S2",
            "C2",
            "Sign in as 'nobody' with any password.",
            "'No account with this username.' tells an attacker which usernames are real (user enumeration). "
            "C2 requires the same message for both cases.",
        ),
        Defect(
            "L3",
            "Password accepted with extra spaces",
            "S2",
            "C3",
            "Sign in as clerk.ana with ' Clinic#2026 ' (spaces around it).",
            "Spaces are trimmed before comparing, so a different password is accepted. C3 says compare exactly.",
        ),
        Defect(
            "L4",
            "'Remember me' session lasts 30 days instead of 7",
            "S3",
            "C5",
            "Sign in with 'Remember me' ticked and read the session length.",
            "The session is 720 hours (30 days). C5 says 7 days (168 hours). Longer sessions raise the risk on "
            "shared clinic computers.",
        ),
    ),
    initial_state=_initial,
    act=_act,
    view=_view,
    actions=("login",),
)
