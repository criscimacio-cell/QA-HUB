"""Reference implementation and one variant per planted defect. Runs inside the container."""

from decimal import ROUND_HALF_EVEN, ROUND_HALF_UP, Decimal

CENT = Decimal("0.01")


def make(defect=None):
    def line_total(unit_price, quantity, member=False):
        if isinstance(quantity, bool) or not isinstance(quantity, int):
            raise ValueError("quantity must be a whole number")
        upper = 31 if defect == "B1" else 30
        if not 1 <= quantity <= upper:
            raise ValueError("quantity must be from 1 to 30")
        price = Decimal(str(unit_price))
        if (price < 0) if defect == "B4" else (price <= 0):
            raise ValueError("unit_price must be greater than 0")
        total = price * quantity
        discounted = (quantity > 10) if defect == "B2" else (quantity >= 10)
        if member and discounted:
            total = total * Decimal("0.9")
        rounding = ROUND_HALF_EVEN if defect == "B3" else ROUND_HALF_UP
        return total.quantize(CENT, rounding=rounding)

    return line_total


VARIANTS = ("reference", "B1", "B2", "B3", "B4")
