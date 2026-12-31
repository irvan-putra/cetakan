#!/usr/bin/env python3
"""The lcov adapter's own rules, against a report written for the case."""

import json
import pathlib
import subprocess
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent
ADAPTER = HERE / "short_from_lcov.py"
CHECKER = HERE / "check_coverage_exclusions.py"

LCOV = """TN:
SF:{root}/rust/src/lib.rs
FN:12,parse
FN:30,render
FNDA:4,parse
FNDA:0,render
DA:12,4
DA:13,0
BRDA:12,0,0,4
BRDA:12,0,1,0
BRDA:13,0,0,-
end_of_record
"""

checks = 0


def check(name, fn):
    fn()
    global checks
    checks += 1
    print(f"PASS {name}")


def adapter(tmp):
    report = pathlib.Path(tmp) / "lcov.info"
    report.write_text(LCOV.format(root=tmp))
    done = subprocess.run(
        [
            sys.executable,
            str(ADAPTER),
            str(report),
            "--out",
            str(pathlib.Path(tmp) / "short.json"),
            "--root",
            str(tmp),
        ],
        capture_output=True,
        text=True,
    )
    assert done.returncode == 0, done.stderr
    return json.loads((pathlib.Path(tmp) / "short.json").read_text())["short"]


def a_missed_line_becomes_a_line_item():
    with tempfile.TemporaryDirectory() as tmp:
        short = adapter(tmp)
        assert {"file": "rust/src/lib.rs", "measure": "line", "line": 13} in short, (
            short
        )
        assert not any(i["measure"] == "line" and i["line"] == 12 for i in short), short


def a_branch_with_taken_zero_becomes_a_branch_item():
    with tempfile.TemporaryDirectory() as tmp:
        short = adapter(tmp)
        assert {"file": "rust/src/lib.rs", "measure": "branch", "line": 12} in short, (
            short
        )


def a_branch_never_evaluated_is_left_out():
    with tempfile.TemporaryDirectory() as tmp:
        short = adapter(tmp)
        assert not any(i["measure"] == "branch" and i["line"] == 13 for i in short), (
            short
        )


def a_function_with_no_calls_becomes_a_function_item_at_its_line():
    with tempfile.TemporaryDirectory() as tmp:
        short = adapter(tmp)
        assert {
            "file": "rust/src/lib.rs",
            "measure": "function",
            "line": 30,
        } in short, short
        assert not any(i["measure"] == "function" and i["line"] == 12 for i in short), (
            short
        )


def an_entry_the_adapter_emits_is_printed_and_passes():
    with tempfile.TemporaryDirectory() as tmp:
        short = adapter(tmp)
        entries = [
            {
                "file": "rust/src/lib.rs",
                "measure": "function",
                "line": 30,
                "why": "never called",
            }
        ]
        (pathlib.Path(tmp) / "exclusions.json").write_text(
            json.dumps({"entries": entries})
        )
        (pathlib.Path(tmp) / "short.json").write_text(json.dumps({"short": short}))
        done = subprocess.run(
            [
                sys.executable,
                str(CHECKER),
                "--exclusions",
                str(pathlib.Path(tmp) / "exclusions.json"),
                "--from-short",
                str(pathlib.Path(tmp) / "short.json"),
            ],
            capture_output=True,
            text=True,
        )
        assert done.returncode == 0, (done.stdout, done.stderr)
        assert "excused function rust/src/lib.rs line 30" in done.stdout, done.stdout


check("a missed line becomes a line item", a_missed_line_becomes_a_line_item)
check(
    "a branch with taken 0 becomes a branch item",
    a_branch_with_taken_zero_becomes_a_branch_item,
)
check("a branch never evaluated is left out", a_branch_never_evaluated_is_left_out)
check(
    "a function with no calls becomes a function item at its line",
    a_function_with_no_calls_becomes_a_function_item_at_its_line,
)
check(
    "an entry the adapter emits is printed and passes",
    an_entry_the_adapter_emits_is_printed_and_passes,
)

print(f"lcov adapter: {checks} checks passed")
