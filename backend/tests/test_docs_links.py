"""Relative links in Markdown files must point to files that exist."""

import re

from app.config import REPO_ROOT

LINK = re.compile(r"\]\(([^)\s]+)\)")
SKIP_DIRS = {"node_modules", ".venv", ".git", "dist", "test-results"}


def test_markdown_links_resolve():
    broken = []
    for md in REPO_ROOT.rglob("*.md"):
        if SKIP_DIRS & set(md.relative_to(REPO_ROOT).parts):
            continue
        for target in LINK.findall(md.read_text(encoding="utf-8")):
            if target.startswith(("http://", "https://", "mailto:", "#")):
                continue
            path = target.split("#", 1)[0]
            if path and not (md.parent / path).exists():
                broken.append(f"{md.relative_to(REPO_ROOT)} -> {target}")
    assert broken == []
