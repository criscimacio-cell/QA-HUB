"""Automation lab: the learner writes unit tests for a small pricing function with planted defects.

The files in this folder are copied, with the learner's test file, into a throwaway container by
app.services.runner. Nothing here runs inside the app process.
"""

from pathlib import Path

LAB_DIR = Path(__file__).parent
HARNESS_FILES = ("harness.py", "pricing_variants.py")

SPEC = """\
line_total(unit_price, quantity, member) returns the price of one claim line.

R1  quantity must be a whole number from 1 to 30 (inclusive); otherwise raise ValueError.
R2  unit_price must be greater than 0; otherwise raise ValueError.
R3  members get 10% off when quantity is 10 or more.
R4  the result is rounded half-up to 2 decimals (0.125 -> 0.13) and returned as a Decimal.

unit_price is passed as a string, e.g. "2.50", so there are no float surprises.
"""

STARTER = """\
import unittest
from decimal import Decimal

from pricing import line_total


class LineTotalTests(unittest.TestCase):
    def test_simple_total(self):
        self.assertEqual(line_total("2.50", 4, member=False), Decimal("10.00"))

    # Add tests for R1 to R4. Think about boundaries: 0, 1, 30, 31, 9, 10, 0.125 ...


if __name__ == "__main__":
    unittest.main()
"""

# Shown only after the learner asks to see them.
DEFECTS = (
    {
        "id": "B1",
        "rule": "R1",
        "title": "Quantity 31 is accepted",
        "explanation": "The upper bound check uses <= 31 instead of <= 30. Only a test at exactly 31 catches it.",
    },
    {
        "id": "B2",
        "rule": "R3",
        "title": "Member discount starts at 11, not 10",
        "explanation": "The check is quantity > 10. A test at exactly 10 for a member catches it; 9 and 11 do not.",
    },
    {
        "id": "B3",
        "rule": "R4",
        "title": "Rounding is half-even, not half-up",
        "explanation": "0.125 becomes 0.12 instead of 0.13. Only a value that ends exactly on 5 at the third decimal shows it.",
    },
    {
        "id": "B4",
        "rule": "R2",
        "title": "Price 0 is accepted",
        "explanation": "The check is unit_price < 0 instead of <= 0. A test with exactly 0 catches it.",
    },
)
