#!/usr/bin/env python3
"""The slice ratchet's own rules, against a history and a report written for the case."""

import json
import pathlib
import subprocess
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent
RATCHET = HERE / "ratchet_from_lcov.py"

LCOV = """TN:
SF:{root}/lib/main.dart
FNF:1
FNH:1
LF:{lines}
LH:{hit}
BRF:{branches}
BRH:{branches_hit}
end_of_record
"""

checks = 0


def check(name, fn):
    fn()
    global checks
    checks += 1
    print(f"PASS {name}")


def run(tmp, history, lines=3, hit=2, branches=0, branches_hit=0):
    """Run the ratchet on a report with these counts and this history."""
    report = pathlib.Path(tmp) / "lcov.info"
    report.write_text(
        LCOV.format(root=tmp, lines=lines, hit=hit, branches=branches, branches_hit=branches_hit)
    )
    hist = pathlib.Path(tmp) / "coverage-history.json"
    hist.write_text(json.dumps(history))
    return subprocess.run(
        [sys.executable, str(RATCHET), str(report), "--history", str(hist), "--slice", "flutter"],
        capture_output=True,
        text=True,
    )


def a_point(**measures):
    point = {"run_id": "1-flutter", "run_at": "2027-01-02T00:00:00Z"}
    point.update(measures)
    return {"started": "2027-01-01", "points": [point]}


def test_a_first_number_passes_because_there_is_nothing_to_fall_below():
    with tempfile.TemporaryDirectory() as tmp:
        done = run(tmp, {"started": "2027-01-01", "points": []})
        assert done.returncode == 0, done.stdout + done.stderr
        assert "first number" in done.stdout
        assert "lines: 66.66%, floor none yet" in done.stdout


def test_a_figure_at_its_floor_passes_and_the_floor_is_printed():
    with tempfile.TemporaryDirectory() as tmp:
        done = run(tmp, a_point(statements=66.66, lines=66.66))
        assert done.returncode == 0, done.stdout + done.stderr
        assert "lines: 66.66%, floor 66.66%" in done.stdout
        assert "statements: 66.66%, floor 66.66%" in done.stdout


def test_a_figure_below_its_floor_fails_and_says_both_numbers():
    with tempfile.TemporaryDirectory() as tmp:
        done = run(tmp, a_point(statements=66.66, lines=66.66), hit=1)
        assert done.returncode == 1, done.stdout + done.stderr
        assert "lines fell to 33.33%, below the 66.66% already recorded here" in done.stdout


def test_another_slices_points_never_set_this_slices_floor():
    """The JavaScript half sits at 100 and must not become the flutter slice's bar."""
    with tempfile.TemporaryDirectory() as tmp:
        history = {"started": "2027-01-01", "points": [dict(
            {"run_id": "1-js", "run_at": "2027-01-02T00:00:00Z"},
            statements=100.0, branches=100.0, functions=100.0, lines=100.0,
        )]}
        done = run(tmp, history)
        assert done.returncode == 0, done.stdout + done.stderr
        assert "first number" in done.stdout


def test_the_best_point_sets_the_floor_not_the_last_one():
    with tempfile.TemporaryDirectory() as tmp:
        history = a_point(statements=66.66, lines=66.66)
        history["points"].append(
            {"run_id": "2-flutter", "run_at": "2027-01-02T01:00:00Z", "statements": 50.0, "lines": 50.0}
        )
        done = run(tmp, history)
        assert done.returncode == 0, done.stdout + done.stderr
        assert "floor 66.66%" in done.stdout


def test_a_missing_report_is_a_failure_not_a_pass():
    with tempfile.TemporaryDirectory() as tmp:
        hist = pathlib.Path(tmp) / "coverage-history.json"
        hist.write_text(json.dumps(a_point(statements=66.66, lines=66.66)))
        done = subprocess.run(
            [sys.executable, str(RATCHET), str(pathlib.Path(tmp) / "absent.info"),
             "--history", str(hist)],
            capture_output=True,
            text=True,
        )
        assert done.returncode == 1, done.stdout + done.stderr
        assert "measured nothing" in done.stdout


def test_a_measure_this_run_did_not_measure_does_not_fail_against_a_floor():
    """lcov from flutter carries no branch data; a floor of branches must not red on that."""
    with tempfile.TemporaryDirectory() as tmp:
        done = run(tmp, a_point(statements=66.66, lines=66.66, branches=80.0))
        assert done.returncode == 0, done.stdout + done.stderr
        assert "branches: not measured, floor 80.0%" in done.stdout


for name, fn in sorted(globals().items()):
    if name.startswith("test_") and callable(fn):
        check(name, fn)
print(f"{checks} checks passed")
