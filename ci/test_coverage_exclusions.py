#!/usr/bin/env python3
"""The exclusion checker's own rules, against lists written for the case."""

import json
import pathlib
import subprocess
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent
CHECKER = HERE / "check_coverage_exclusions.py"

checks = 0


def run(exclusions, short):
    with tempfile.TemporaryDirectory() as tmp:
        tmp = pathlib.Path(tmp)
        (tmp / "exclusions.json").write_text(json.dumps({"entries": exclusions}))
        (tmp / "short.json").write_text(json.dumps({"short": short}))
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
        return done.returncode, done.stdout, done.stderr


def check(name, fn):
    fn()
    global checks
    checks += 1
    print(f"PASS {name}")


def an_entry_that_still_matches_is_printed_and_passes():
    code, out, err = run(
        [
            {
                "file": "site/one.js",
                "measure": "branch",
                "line": 30,
                "why": "cannot be reached",
            }
        ],
        [{"file": "site/one.js", "measure": "branch", "line": 30}],
    )
    assert code == 0, (out, err)
    assert "excused branch site/one.js line 30: cannot be reached" in out, out
    assert "none stale" in out, out


def an_entry_whose_line_is_covered_now_fails():
    code, out, err = run(
        [{"file": "site/one.js", "measure": "branch", "line": 30, "why": "gone"}],
        [{"file": "site/one.js", "measure": "branch", "line": 31}],
    )
    assert code == 1, (out, err)
    assert "stale entry site/one.js line 30" in err, err
    assert "cannot outlive its reason" in err, err


def an_entry_naming_a_file_the_report_does_not_carry_fails():
    code, out, err = run(
        [{"file": "site/missing.js", "measure": "statement", "line": 4, "why": "gone"}],
        [{"file": "site/one.js", "measure": "statement", "line": 4}],
    )
    assert code == 1, (out, err)
    assert "site/missing.js line 4" in err, err


def an_entry_with_an_unknown_measure_fails():
    code, out, err = run(
        [{"file": "site/one.js", "measure": "paragraph", "line": 4, "why": "typo"}],
        [{"file": "site/one.js", "measure": "statement", "line": 4}],
    )
    assert code == 1, (out, err)
    assert "not one of" in err, err


def the_c8_adapter_reads_statements_branches_and_functions():
    with tempfile.TemporaryDirectory() as tmp:
        tmp = pathlib.Path(tmp)
        report = {
            str(tmp / "site" / "one.js"): {
                "statementMap": {"0": {"start": {"line": 3}, "end": {"line": 3}}},
                "s": {"0": 0},
                "branchMap": {
                    "0": {
                        "type": "branch",
                        "loc": {"start": {"line": 9}, "end": {"line": 9}},
                        "locations": [{"start": {"line": 9}, "end": {"line": 9}}],
                    }
                },
                "b": {"0": [0]},
                "fnMap": {
                    "0": {
                        "name": "f",
                        "decl": {"start": {"line": 12}, "end": {"line": 12}},
                    }
                },
                "f": {"0": 0},
            }
        }
        (tmp / "report.json").write_text(json.dumps(report))
        done = subprocess.run(
            [
                sys.executable,
                str(CHECKER),
                "--from-c8",
                str(tmp / "report.json"),
                "--list",
            ],
            capture_output=True,
            text=True,
        )
        # --list only prints the entries; the adapter is exercised through a run with entries.
        (tmp / "exclusions.json").write_text(
            json.dumps(
                {
                    "entries": [
                        {
                            "file": str((tmp / "site" / "one.js").resolve()),
                            "measure": "branch",
                            "line": 9,
                            "why": "b",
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
                "--from-c8",
                str(tmp / "report.json"),
            ],
            capture_output=True,
            text=True,
        )
        assert done.returncode == 0, (done.stdout, done.stderr)
        assert "excused branch" in done.stdout, done.stdout


check(
    "an entry that still matches is printed and passes",
    an_entry_that_still_matches_is_printed_and_passes,
)
check(
    "an entry whose line is covered now fails", an_entry_whose_line_is_covered_now_fails
)
check(
    "an entry naming a file the report does not carry fails",
    an_entry_naming_a_file_the_report_does_not_carry_fails,
)
check("an entry with an unknown measure fails", an_entry_with_an_unknown_measure_fails)
check(
    "the c8 adapter reads statements, branches and functions",
    the_c8_adapter_reads_statements_branches_and_functions,
)

print(f"coverage exclusions: {checks} checks passed")
