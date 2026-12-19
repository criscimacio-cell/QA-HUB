"""Healthcare claims lab: a simulated medicine claim with three planted defects."""

from __future__ import annotations

from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from app.labs.base import Defect, Lab, LabError, Task, name_for

PRICES = {  # drug -> list of (valid_from, price) in pesos, fictional
    "Paracetamol 500 mg": [("2025-01-01", "2.50"), ("2026-02-01", "2.75")],
    "Amoxicillin 500 mg": [("2025-01-01", "8.00"), ("2026-02-01", "8.40")],
    "Cetirizine 10 mg": [("2025-01-01", "5.00")],
}
CO_PAY = {"regular": Decimal("0.20"), "senior": Decimal("0.10")}
MAX_QTY = 30


def _price(drug: str, service_date: str) -> Decimal:
    valid = [p for start, p in PRICES[drug] if start <= service_date]
    if not valid:
        raise LabError(f"No price for {drug} on {service_date}.")
    return Decimal(valid[-1])


def _initial(seed: int) -> dict:
    sd = "2026-01-10"
    return {
        "seed": seed,
        "claim_id": "CLM-0007",
        "member": {"id": "M-0002", "name": name_for(seed, 1), "member_type": "SENIOR"},
        "service_date": sd,
        "lines": [
            {"drug": "Paracetamol 500 mg", "qty": 10, "unit_price": str(_price("Paracetamol 500 mg", sd))},
            {"drug": "Amoxicillin 500 mg", "qty": 21, "unit_price": str(_price("Amoxicillin 500 mg", sd))},
        ],
        "log": [],
    }


def _money(x: Decimal) -> str:
    return str(x.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def _check_qty(qty) -> int:
    try:
        n = int(qty)
    except (TypeError, ValueError) as exc:
        raise LabError("Quantity must be a whole number.") from exc
    # DEFECT C2: off-by-one; 30 is allowed by the rule but rejected here.
    if n < 1 or n >= MAX_QTY:
        raise LabError(f"Quantity must be between 1 and {MAX_QTY}.")
    return n


def _act(state: dict, action: str, params: dict) -> dict:
    if action == "set_service_date":
        raw = str(params.get("service_date", ""))
        try:
            date.fromisoformat(raw)
        except ValueError as exc:
            raise LabError("Service date must be YYYY-MM-DD.") from exc
        if raw < "2025-01-01" or raw > "2026-12-31":
            raise LabError("Service date must be in 2025 or 2026 for this lab.")
        state["service_date"] = raw
        # DEFECT C1: existing lines keep their old unit price (not refreshed).
        message = "Service date changed."
    elif action == "set_quantity":
        i = _line_index(state, params)
        state["lines"][i]["qty"] = _check_qty(params.get("qty"))
        # Changing the quantity does refresh the price (this is why C1 is easy to miss).
        state["lines"][i]["unit_price"] = str(_price(state["lines"][i]["drug"], state["service_date"]))
        message = "Quantity changed."
    elif action == "add_line":
        drug = str(params.get("drug", ""))
        if drug not in PRICES:
            raise LabError("Pick a medicine from the list.")
        if len(state["lines"]) >= 10:
            raise LabError("A claim can have at most 10 lines in this lab.")
        qty = _check_qty(params.get("qty"))
        state["lines"].append(
            {"drug": drug, "qty": qty, "unit_price": str(_price(drug, state["service_date"]))}
        )
        message = "Line added."
    elif action == "remove_line":
        i = _line_index(state, params)
        state["lines"].pop(i)
        message = "Line removed."
    elif action == "set_member_type":
        mt = str(params.get("member_type", ""))[:20]
        if mt.strip().lower() not in CO_PAY:
            raise LabError("Member type must be Regular or Senior.")
        state["member"]["member_type"] = mt
        message = "Member type changed."
    else:
        raise LabError("Unknown action.")
    state["log"] = (state["log"] + [{"action": action, "params": params, "message": message}])[-50:]
    return {"message": message}


def _line_index(state: dict, params: dict) -> int:
    try:
        i = int(params.get("line"))
    except (TypeError, ValueError) as exc:
        raise LabError("Line must be a number.") from exc
    if not 0 <= i < len(state["lines"]):
        raise LabError("No such line.")
    return i


def _view(state: dict) -> dict:
    lines = []
    total = Decimal("0")
    for ln in state["lines"]:
        unit = Decimal(ln["unit_price"])
        line_total = unit * ln["qty"]
        total += line_total
        lines.append({**ln, "line_total": _money(line_total)})
    # DEFECT C3: member type compared case-sensitively, so "SENIOR" pays the regular rate.
    mt = state["member"]["member_type"]
    rate = CO_PAY["senior"] if mt == "Senior" else CO_PAY["regular"]
    return {
        "claim_id": state["claim_id"],
        "member": state["member"],
        "service_date": state["service_date"],
        "lines": lines,
        "claim_total": _money(total),
        "co_pay_rate": f"{int(rate * 100)}%",
        "member_share": _money(total * rate),
        "price_list": [
            {"drug": d, "prices": [{"from": f, "price": p} for f, p in v]} for d, v in PRICES.items()
        ],
    }


CLAIMS_LAB = Lab(
    key="claims",
    title="Medicine claim (fictional healthcare)",
    summary="Edit a fictional medicine claim and check prices, quantities and the member's share.",
    objective="Find where the claim's numbers break the business rules. Use the price list to work out "
    "what each number should be.",
    lesson_keys=(
        "manual.boundary-values",
        "manual.equivalence-partitioning",
        "defects.writing-defect-tickets",
    ),
    contract=(
        "C1: Each line's unit price is the price valid on the claim's service date (see the price list).",
        "C2: Quantity per line must be 1 to 30, both included.",
        "C3: Member share: Regular 20%, Senior 10% of the claim total. Member type is not case-sensitive.",
        "C4: Line total = unit price × quantity; claim total = sum of lines; amounts rounded to centavos.",
    ),
    tasks=(
        Task("Check the member share for this senior member.", "Work out 10% of the claim total yourself."),
        Task(
            "Change the service date to 2026-02-10.",
            "The price list has new prices from 2026-02-01. Check C1.",
        ),
        Task("Now change a quantity on one line.", "Did that line's price change? Did the other line's?"),
        Task("Set a quantity to 0, 1, 30 and 31.", "Boundary values: which should be accepted under C2?"),
        Task("Check the totals add up.", "Not every check finds a defect: C4 may be fine."),
    ),
    defects=(
        Defect(
            "C1",
            "Medicine price not refreshed after service date change",
            "S2",
            "C1",
            "Change the service date to 2026-02-10 without touching the lines.",
            "Lines keep the January price (₱2.50, ₱8.00) although February prices apply (₱2.75, ₱8.40). "
            "Changing a quantity refreshes that one line, which hides the bug. "
            "Workaround exists: S2 suggested.",
        ),
        Defect(
            "C2",
            "Quantity 30 rejected although 1 to 30 is allowed",
            "S3",
            "C2",
            "Set a line's quantity to 30.",
            "The check uses 'less than 30' instead of 'up to 30'. "
            "A classic off-by-one at the upper boundary.",
        ),
        Defect(
            "C3",
            "Senior member charged the regular 20% share",
            "S1",
            "C3",
            "Look at the member share for member type SENIOR, or set the type to 'senior'.",
            "Only the exact spelling 'Senior' gets 10%. 'SENIOR' and 'senior' pay 20%: "
            "wrong money charged to "
            "the member, S1 suggested. A hidden partition caused by letter case.",
        ),
    ),
    initial_state=_initial,
    act=_act,
    view=_view,
    actions=("set_service_date", "set_quantity", "add_line", "remove_line", "set_member_type"),
)
