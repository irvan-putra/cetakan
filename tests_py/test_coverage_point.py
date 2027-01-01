"""tools/coverage_point.py: the appender each gate run writes its history point with.

The parsers, the history file's load and append rules, and every way main() can
end. The history files are written under tmp_path, so nothing here touches the
repository's own coverage-history.json, and the clock is given rather than read.
"""

import json
import runpy
import sys
from pathlib import Path
from typing import Any

import coverage_point
import pytest

ROOT = Path(__file__).resolve().parents[1]
MODULE = ROOT / "tools" / "coverage_point.py"

JACOCO = """<?xml version="1.0" encoding="UTF-8"?>
<report name="cetakan">
  <counter type="INSTRUCTION" missed="1" covered="3"/>
  <counter type="BRANCH" missed="2" covered="2"/>
  <counter type="METHOD" missed="0" covered="4"/>
  <counter type="LINE" missed="1" covered="7"/>
</report>
"""

JACOCO_NO_COUNTERS = """<?xml version="1.0" encoding="UTF-8"?>
<report name="cetakan">
  <package name="app"/>
</report>
"""

LCOV = """TN:
SF:tools/thing.py
FNF:4
FNH:3
BRF:8
BRH:6
LF:10
LH:9
end_of_record
"""


def jacoco_report(tmp_path: Path) -> Path:
    path = tmp_path / "jacoco.xml"
    path.write_text(JACOCO, encoding="utf-8")
    return path


def test_jacoco_counters_become_percentages_and_counts() -> None:
    got = coverage_point.parse_jacoco(JACOCO)
    assert got["statements"] == 75.0
    assert got["statements_covered"] == 3
    assert got["statements_total"] == 4
    assert got["branches"] == 50.0
    assert got["functions"] == 100.0
    assert got["lines"] == 87.5


def test_a_jacoco_report_without_counters_records_nothing() -> None:
    assert coverage_point.parse_jacoco(JACOCO_NO_COUNTERS) == {
        "statements": None,
        "branches": None,
        "functions": None,
        "lines": None,
    }


def test_lcov_reports_lines_branches_and_functions() -> None:
    got = coverage_point.parse_lcov(LCOV)
    assert got["lines"] == 90.0
    assert got["lines_total"] == 10
    assert got["branches"] == 75.0
    assert got["functions"] == 75.0
    # lcov has no statement counter of its own; the line figures stand in.
    assert got["statements"] == 90.0
    assert got["statements_total"] == 10


def test_lcov_without_counters_records_nothing() -> None:
    got = coverage_point.parse_lcov("TN:\nSF:tools/thing.py\nend_of_record\n")
    assert got["lines"] is None
    assert got["branches"] is None
    assert got["functions"] is None


def test_istanbul_total_block_is_read() -> None:
    got = coverage_point.parse_istanbul(
        {
            "total": {
                "statements": {"covered": 9, "total": 10},
                "branches": {"covered": 1, "total": 4},
                "functions": {"covered": 2, "total": 2},
                "lines": {"covered": 10, "total": 10},
            }
        }
    )
    assert got["statements"] == 90.0
    assert got["branches"] == 25.0
    assert got["functions"] == 100.0
    assert got["lines"] == 100.0


def test_istanbul_without_numbers_records_nothing() -> None:
    assert coverage_point.parse_istanbul({})["lines"] is None
    assert coverage_point.parse_istanbul(None)["lines"] is None
    # A counter written as a string is not a measurement.
    assert (
        coverage_point.parse_istanbul(
            {"total": {"lines": {"covered": "9", "total": "10"}}}
        )["lines"]
        is None
    )


def test_a_measure_without_a_total_has_no_percentage() -> None:
    # A total of zero is not a measurement: no percentage, and no counts to read.
    got = coverage_point.parse_istanbul(
        {"total": {"lines": {"covered": 0, "total": 0}}}
    )
    assert got["lines"] is None
    assert "lines_covered" not in got


def test_load_starts_an_empty_history_when_the_file_is_absent(tmp_path: Path) -> None:
    got = coverage_point.load(str(tmp_path / "missing.json"))
    assert got["points"] == []
    assert "started" in got


def test_load_fills_the_keys_an_older_file_may_lack(tmp_path: Path) -> None:
    path = tmp_path / "coverage-history.json"
    path.write_text(json.dumps({"points": []}), encoding="utf-8")
    got = coverage_point.load(str(path))
    assert got["points"] == []
    assert "started" in got


def test_append_adds_a_new_run_and_keeps_the_points_in_time_order() -> None:
    doc: dict[str, Any] = {
        "points": [{"run_id": "2", "run_at": "2026-12-26T02:00:00Z"}]
    }
    added, why = coverage_point.append(
        doc, {"run_id": "1", "run_at": "2026-12-26T01:00:00Z"}
    )
    assert added is True
    assert why == ""
    assert [p["run_id"] for p in doc["points"]] == ["1", "2"]


def test_append_refuses_a_run_that_is_already_recorded() -> None:
    doc: dict[str, Any] = {
        "points": [{"run_id": "1", "run_at": "2026-12-26T01:00:00Z"}]
    }
    added, why = coverage_point.append(
        doc, {"run_id": "1", "run_at": "2026-12-26T02:00:00Z"}
    )
    assert added is False
    assert why == "this run is already recorded"
    assert len(doc["points"]) == 1


def test_main_records_a_jacoco_point(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("GITHUB_RUN_ATTEMPT", raising=False)
    history = tmp_path / "coverage-history.json"

    code = coverage_point.main(
        [
            "--jacoco",
            str(jacoco_report(tmp_path)),
            "--history",
            str(history),
            "--run-id",
            "77",
        ]
    )

    assert code == 0
    doc = json.loads(history.read_text(encoding="utf-8"))
    assert doc["points"][0]["run_id"] == "77"
    assert doc["points"][0]["lines"] == 87.5
    assert "recorded run 77 (87.5 lines)" in capsys.readouterr().out


def test_main_records_an_lcov_point(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("GITHUB_RUN_ATTEMPT", raising=False)
    report = tmp_path / "lcov.info"
    report.write_text(LCOV, encoding="utf-8")
    history = tmp_path / "coverage-history.json"

    assert (
        coverage_point.main(
            ["--lcov", str(report), "--history", str(history), "--run-id", "5"]
        )
        == 0
    )
    assert json.loads(history.read_text(encoding="utf-8"))["points"][0]["lines"] == 90.0


def test_main_records_an_istanbul_point(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("GITHUB_RUN_ATTEMPT", raising=False)
    report = tmp_path / "coverage-summary.json"
    report.write_text(
        json.dumps({"total": {"lines": {"covered": 3, "total": 4}}}), encoding="utf-8"
    )
    history = tmp_path / "coverage-history.json"

    assert (
        coverage_point.main(
            ["--istanbul", str(report), "--history", str(history), "--run-id", "6"]
        )
        == 0
    )
    assert json.loads(history.read_text(encoding="utf-8"))["points"][0]["lines"] == 75.0


def test_a_second_run_of_the_same_id_says_already_recorded(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("GITHUB_RUN_ATTEMPT", raising=False)
    history = tmp_path / "coverage-history.json"
    args = [
        "--jacoco",
        str(jacoco_report(tmp_path)),
        "--history",
        str(history),
        "--run-id",
        "9",
    ]

    assert coverage_point.main(args) == 0
    assert coverage_point.main(args) == 0
    assert "already recorded run 9" in capsys.readouterr().out
    assert len(json.loads(history.read_text(encoding="utf-8"))["points"]) == 1


def test_a_rerun_gets_its_own_id_from_the_attempt(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("GITHUB_RUN_ATTEMPT", "2")
    history = tmp_path / "coverage-history.json"

    assert (
        coverage_point.main(
            [
                "--jacoco",
                str(jacoco_report(tmp_path)),
                "--history",
                str(history),
                "--run-id",
                "12",
            ]
        )
        == 0
    )
    assert (
        json.loads(history.read_text(encoding="utf-8"))["points"][0]["run_id"] == "12.2"
    )


def test_the_run_id_can_come_from_the_environment(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("GITHUB_RUN_ID", "88")
    monkeypatch.delenv("GITHUB_RUN_ATTEMPT", raising=False)
    history = tmp_path / "coverage-history.json"

    assert (
        coverage_point.main(
            ["--jacoco", str(jacoco_report(tmp_path)), "--history", str(history)]
        )
        == 0
    )
    assert (
        json.loads(history.read_text(encoding="utf-8"))["points"][0]["run_id"] == "88"
    )


def test_the_time_can_be_given_rather_than_read_from_the_clock(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("GITHUB_RUN_ATTEMPT", raising=False)
    history = tmp_path / "coverage-history.json"

    assert (
        coverage_point.main(
            [
                "--jacoco",
                str(jacoco_report(tmp_path)),
                "--history",
                str(history),
                "--run-id",
                "3",
                "--now",
                "2026-12-26T20:00:00Z",
            ]
        )
        == 0
    )
    assert (
        json.loads(history.read_text(encoding="utf-8"))["points"][0]["run_at"]
        == "2026-12-26T20:00:00Z"
    )


def test_no_report_named_is_a_usage_error(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert coverage_point.main(["--history", str(tmp_path / "h.json")]) == 2
    assert "name one of --jacoco, --lcov or --istanbul" in capsys.readouterr().err


def test_a_report_with_no_counters_records_nothing(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("GITHUB_RUN_ATTEMPT", raising=False)
    report = tmp_path / "jacoco.xml"
    report.write_text(JACOCO_NO_COUNTERS, encoding="utf-8")

    code = coverage_point.main(
        [
            "--jacoco",
            str(report),
            "--history",
            str(tmp_path / "h.json"),
            "--run-id",
            "1",
        ]
    )

    assert code == 1
    assert "no counters found" in capsys.readouterr().err


def test_without_a_run_id_nothing_is_recorded(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("GITHUB_RUN_ID", raising=False)
    monkeypatch.delenv("GITHUB_RUN_ATTEMPT", raising=False)

    code = coverage_point.main(
        [
            "--jacoco",
            str(jacoco_report(tmp_path)),
            "--history",
            str(tmp_path / "h.json"),
        ]
    )

    assert code == 2
    assert "no run id" in capsys.readouterr().err


def test_running_the_file_as_a_script_exits_clean(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("GITHUB_RUN_ATTEMPT", raising=False)
    history = tmp_path / "coverage-history.json"
    monkeypatch.setattr(
        sys,
        "argv",
        [
            str(MODULE),
            "--jacoco",
            str(jacoco_report(tmp_path)),
            "--history",
            str(history),
            "--run-id",
            "4",
        ],
    )

    with pytest.raises(SystemExit) as stop:
        runpy.run_path(str(MODULE), run_name="__main__")

    assert stop.value.code == 0
    assert json.loads(history.read_text(encoding="utf-8"))["points"][0]["run_id"] == "4"


def test_head_tree_is_none_when_git_cannot_be_run(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Outside a checkout, or with no git on PATH, the tree is simply unknown: the point is
    # still recorded, it just cannot be keyed on a tree.
    def boom(*args: Any, **kwargs: Any) -> Any:
        raise OSError("git is not installed")

    monkeypatch.setattr(coverage_point.subprocess, "run", boom)
    assert coverage_point.head_tree() is None


def test_append_refuses_a_point_that_measured_what_is_already_recorded() -> None:
    # Same commit, same tree, same figures, different run id: a record commit that started
    # another run must not chain, so the second point is refused on the measurement.
    measured = {
        "run_id": "1",
        "run_at": "2026-12-26T01:00:00Z",
        "commit": "abc123",
        "tree": "tree456",
        "statements": 100.0,
        "branches": 100.0,
        "functions": 100.0,
        "lines": 100.0,
    }
    other = dict(
        measured, run_id="0", run_at="2026-12-25T01:00:00Z", commit="zzz", tree="t0"
    )
    doc: dict[str, Any] = {"points": [other, dict(measured)]}
    added, why = coverage_point.append(doc, dict(measured, run_id="2"))
    assert added is False
    assert why == "this commit, tree and these figures are already recorded"
    assert len(doc["points"]) == 2


def test_the_commit_and_the_tree_can_be_given(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # A run outside Actions has no GITHUB_SHA and may not be in the checkout being measured,
    # so both are given rather than read.
    monkeypatch.delenv("GITHUB_RUN_ATTEMPT", raising=False)
    monkeypatch.delenv("GITHUB_SHA", raising=False)
    history = tmp_path / "coverage-history.json"

    assert (
        coverage_point.main(
            [
                "--jacoco",
                str(jacoco_report(tmp_path)),
                "--history",
                str(history),
                "--run-id",
                "9",
                "--commit",
                "cafe1234",
                "--tree",
                "tree5678",
            ]
        )
        == 0
    )
    point = json.loads(history.read_text(encoding="utf-8"))["points"][0]
    assert point["commit"] == "cafe1234"
    assert point["tree"] == "tree5678"


def test_a_point_is_recorded_without_a_tree_when_none_is_known(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # No --tree and no git: the point still lands, it just carries no tree to key on.
    monkeypatch.delenv("GITHUB_RUN_ATTEMPT", raising=False)
    monkeypatch.setattr(coverage_point, "head_tree", lambda: None)
    history = tmp_path / "coverage-history.json"

    assert (
        coverage_point.main(
            [
                "--jacoco",
                str(jacoco_report(tmp_path)),
                "--history",
                str(history),
                "--run-id",
                "11",
            ]
        )
        == 0
    )
    assert "tree" not in json.loads(history.read_text(encoding="utf-8"))["points"][0]


def test_a_point_is_recorded_without_a_commit_when_the_environment_names_none(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # No --commit and no GITHUB_SHA: the point still lands, it just carries no commit to key on.
    # The runner's environment sets GITHUB_SHA, so a test that relies on its absence passes on a
    # laptop and leaves this branch uncovered in CI - which is what happened on the first push of
    # this file (cetakan #39, run 53089104252: branch 244->246 uncovered, 99% against fail_under).
    monkeypatch.delenv("GITHUB_RUN_ATTEMPT", raising=False)
    monkeypatch.delenv("GITHUB_SHA", raising=False)
    history = tmp_path / "coverage-history.json"

    assert (
        coverage_point.main(
            [
                "--jacoco",
                str(jacoco_report(tmp_path)),
                "--history",
                str(history),
                "--run-id",
                "12",
            ]
        )
        == 0
    )
    assert "commit" not in json.loads(history.read_text(encoding="utf-8"))["points"][0]
