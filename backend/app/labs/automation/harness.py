"""Runs the learner's tests against the reference and each defect variant. Runs inside the container.

Prints one JSON line prefixed with RESULT_MARKER. The learner's code can print anything else, and
could even forge the marker: that only changes their own practice score, nothing else.
"""

import io
import json
import sys
import types
import unittest

import pricing_variants

RESULT_MARKER = "@@QA_RUNNER_RESULT@@"
MAX_DETAIL = 2000


def run_against(variant, source):
    module = types.ModuleType("pricing")
    module.line_total = pricing_variants.make(None if variant == "reference" else variant)
    sys.modules["pricing"] = module
    test_module = types.ModuleType("test_user")
    out = {"variant": variant, "tests": 0, "failures": 0, "errors": 0, "detail": ""}
    try:
        exec(compile(source, "test_user.py", "exec"), test_module.__dict__)  # noqa: S102 - sandboxed by design
    except Exception as exc:  # the learner's file does not even load
        out["load_error"] = f"{type(exc).__name__}: {exc}"
        return out
    suite = unittest.defaultTestLoader.loadTestsFromModule(test_module)
    stream = io.StringIO()
    result = unittest.TextTestRunner(stream=stream, verbosity=0).run(suite)
    out.update(tests=result.testsRun, failures=len(result.failures), errors=len(result.errors))
    if variant == "reference":
        problems = result.failures + result.errors
        out["detail"] = "\n\n".join(f"{t.id()}\n{tb}" for t, tb in problems)[:MAX_DETAIL]
    return out


def main():
    with open("/work/test_user.py" if len(sys.argv) < 2 else sys.argv[1], encoding="utf-8") as fh:
        source = fh.read()
    results = [run_against(v, source) for v in pricing_variants.VARIANTS]
    print(RESULT_MARKER + json.dumps(results))


if __name__ == "__main__":
    main()
