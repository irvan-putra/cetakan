#!/usr/bin/env python3
"""The coverage.py adapter's own rules, against a report written for the case."""

import json
import pathlib
import subprocess
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent
ADAPTER = HERE / "short_from_coverage_json.py"
CHECKER = HERE / "check_coverage_exclusions.py"

checks = 0


def check(name, fn):
    fn()
    global checks
    checks += 1
    print(f"PASS {name}")


def run(report, entries=()):
    with tempfile.TemporaryDirectory() as tmp:
        tmp = pathlib.Path(tmp)
        (tmp / "coverage.json").write_text(json.dumps(report))
        (tmp / "short.json")
        made = subprocess.run(
            [
                sys.executable,
                str(ADAPTER),
                str(tmp / "coverage.json"),
                "--out",
                str(tmp / "short.json"),
                "--root",
                str(tmp),
            ],
            capture_output=True,
            text=True,
        )
        assert made.returncode == 0, made.stderr
        short = json.loads((tmp / "short.json").read_text())["short"]
        if entries:
            (tmp / "exclusions.json").write_text(json.dumps({"entries": list(entries)}))
            done = subprocess.run(
                [
                    sys.executable,
                    str(CHECKER),
                    "--exclusions",
                    str(tmp / "exclusions.json"),
                    "--from-short",
                    str(tmp / "short.json"),
                ],
                capture_output=True,
                text=True,
            )
            return short, done
        return short, None


def missing_lines_become_line_items():
    short, _ = run({"files": {"site/one.py": {"missing_lines": [4, 9]}}})
    assert {"file": "site/one.py", "measure": "line", "line": 4} in short, short
    assert len(short) == 2, short


def missing_branches_become_branch_items_on_the_line_they_leave():
    short, _ = run(
        {"files": {"site/one.py": {"missing_branches": [[12, 14], [20, 22]]}}}
    )
    assert {"file": "site/one.py", "measure": "branch", "line": 12} in short, short
    assert len(short) == 2, short


def an_entry_the_adapter_emits_is_printed_and_passes():
    with tempfile.TemporaryDirectory() as tmp:
        tmp = pathlib.Path(tmp)
        report = {"files": {str(tmp / "site" / "one.py"): {"missing_lines": [4]}}}
        (tmp / "coverage.json").write_text(json.dumps(report))
        subprocess.run(
            [
                sys.executable,
                str(ADAPTER),
                str(tmp / "coverage.json"),
                "--out",
                str(tmp / "short.json"),
                "--root",
                str(tmp),
            ],
            check=True,
            capture_output=True,
        )
        (tmp / "exclusions.json").write_text(
            json.dumps(
                {
                    "entries": [
                        {
                            "file": "site/one.py",
                            "measure": "line",
                            "line": 4,
                            "why": "cannot be reached",
                        },
                    ]
                }
            )
        )
        done = subprocess.run(
            [
                sys.executable,
                str(CHECKER),
                "--exclusions",
                str(tmp / "exclusions.json"),
                "--from-short",
                str(tmp / "short.json"),
            ],
            capture_output=True,
            text=True,
        )
        assert done.returncode == 0, (done.stdout, done.stderr)
        assert "excused line site/one.py line 4" in done.stdout, done.stdout


def a_function_entry_fails_because_this_adapter_never_emits_one():
    with tempfile.TemporaryDirectory() as tmp:
        tmp = pathlib.Path(tmp)
        (tmp / "coverage.json").write_text(
            json.dumps({"files": {"site/one.py": {"missing_lines": [4]}}})
        )
        subprocess.run(
            [
                sys.executable,
                str(ADAPTER),
                str(tmp / "coverage.json"),
                "--out",
                str(tmp / "short.json"),
                "--root",
                str(tmp),
            ],
            check=True,
            capture_output=True,
        )
        (tmp / "exclusions.json").write_text(
            json.dumps(
                {
                    "entries": [
                        {
                            "file": "site/one.py",
                            "measure": "function",
                            "line": 4,
                            "why": "written against the wrong measure",
                        },
                    ]
                }
            )
        )
        done = subprocess.run(
            [
                sys.executable,
                str(CHECKER),
                "--exclusions",
                str(tmp / "exclusions.json"),
                "--from-short",
                str(tmp / "short.json"),
            ],
            capture_output=True,
            text=True,
        )
        assert done.returncode == 1, (done.stdout, done.stderr)
        assert "stale entry" in done.stderr, done.stderr


check("missing lines become line items", missing_lines_become_line_items)
check(
    "missing branches become branch items on the line they leave",
    missing_branches_become_branch_items_on_the_line_they_leave,
)
check(
    "an entry the adapter emits is printed and passes",
    an_entry_the_adapter_emits_is_printed_and_passes,
)
check(
    "a function entry fails, because this adapter never emits one",
    a_function_entry_fails_because_this_adapter_never_emits_one,
)

print(f"coverage.py adapter: {checks} checks passed")
