"""The recorder that writes a run's coverage point into coverage-history.json.

The script is small and the ways it can go wrong are not: a missing artifact, an
artifact with no point in it, a history file that does not exist yet, a history
that already carries this run, and an API that answers 500 or does not answer at
all. Every one of those is driven here, with urlopen replaced so nothing leaves
the machine, so the exit codes and the messages the workflow log shows are the
ones the recorder really prints.
"""

import base64
import io
import json
import runpy
import sys
import urllib.error
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "tools" / "record_coverage_point.py"
sys.path.insert(0, str(ROOT / "tools"))
import record_coverage_point as recorder  # noqa: E402

API = "https://api.github.com"
REPO = "irvan-putra/bendang"


class Reply:
    """A urlopen result: a body, read once."""

    def __init__(self, payload):
        self._body = json.dumps(payload).encode("utf-8")

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def read(self):
        return self._body


class Api:
    """urlopen's stand-in, answering in the order the recorder asks."""

    def __init__(self, *replies):
        self.replies = list(replies)
        self.requests = []

    def __call__(self, request, timeout=None):
        body = request.data
        self.requests.append(
            (request.get_method(), request.full_url, json.loads(body) if body else None)
        )
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return Reply(reply)


def http_error(code, body):
    return urllib.error.HTTPError(
        API, code, "failed", {}, io.BytesIO(json.dumps(body).encode("utf-8"))
    )


def run(monkeypatch, api, argv):
    monkeypatch.setenv("GITHUB_TOKEN", "token")
    monkeypatch.setenv("GITHUB_REPOSITORY", REPO)
    monkeypatch.setenv("GITHUB_API_URL", API)
    monkeypatch.setattr("urllib.request.urlopen", api)
    return recorder.main(argv)


def point_file(tmp_path, points):
    path = tmp_path / "point.json"
    path.write_text(json.dumps({"points": points}), encoding="utf-8")
    return str(path)


def a_point(run_id, run_at="2026-12-27T00:00:00Z"):
    return {"run_id": run_id, "run_at": run_at}


def test_no_token_or_repository_is_a_usage_error(monkeypatch, tmp_path, capsys):
    monkeypatch.delenv("GITHUB_TOKEN", raising=False)
    monkeypatch.delenv("GITHUB_REPOSITORY", raising=False)
    assert recorder.main(["--point", str(tmp_path / "point.json")]) == 2
    assert "GITHUB_TOKEN and GITHUB_REPOSITORY are required" in capsys.readouterr().err


def test_a_run_with_no_artifact_records_nothing(monkeypatch, tmp_path, capsys):
    api = Api()
    assert run(monkeypatch, api, ["--point", str(tmp_path / "absent.json")]) == 0
    assert "uploaded no point" in capsys.readouterr().out
    assert api.requests == []


def test_an_artifact_that_cannot_be_read_is_a_failure(monkeypatch, tmp_path, capsys):
    directory = tmp_path / "point.json"
    directory.mkdir()
    assert run(monkeypatch, Api(), ["--point", str(directory)]) == 1
    assert "cannot read" in capsys.readouterr().err


def test_an_artifact_that_is_not_json_is_a_failure(monkeypatch, tmp_path, capsys):
    path = tmp_path / "point.json"
    path.write_text("{not json", encoding="utf-8")
    assert run(monkeypatch, Api(), ["--point", str(path)]) == 1
    assert "cannot read" in capsys.readouterr().err


def test_an_artifact_carrying_no_point_is_a_failure(monkeypatch, tmp_path, capsys):
    assert run(monkeypatch, Api(), ["--point", point_file(tmp_path, [])]) == 1
    assert "carries no point" in capsys.readouterr().err


def test_a_first_point_creates_the_history(monkeypatch, tmp_path, capsys):
    api = Api(
        {"default_branch": "main"},
        http_error(404, {"message": "Not Found"}),
        {"sha": "x"},
    )
    argv = [
        "--point",
        point_file(tmp_path, [a_point(7, "2026-12-27T01:00:00Z")]),
        "--history",
        str(tmp_path / "coverage-history.json"),
    ]
    assert run(monkeypatch, api, argv) == 0
    assert "wrote 1 point(s) for run 7 into" in capsys.readouterr().out
    assert api.requests[0] == ("GET", f"{API}/repos/{REPO}", None)
    method, url, body = api.requests[-1]
    assert method == "PUT"
    assert url.startswith(f"{API}/repos/{REPO}/contents/")
    assert "sha" not in body
    written = json.loads(base64.b64decode(body["content"]).decode("utf-8"))
    assert written["points"] == [a_point(7, "2026-12-27T01:00:00Z")]
    assert written["started"] == "2026-12-27"


def test_an_existing_history_is_extended_with_the_sha_it_carries(
    monkeypatch, tmp_path, capsys
):
    existing = {"started": "2026-12-26", "points": [a_point(1, "2026-12-26T00:00:00Z")]}
    api = Api(
        {
            "content": base64.b64encode(json.dumps(existing).encode("utf-8")).decode(
                "ascii"
            ),
            "sha": "abc123",
        },
        {"sha": "x"},
    )
    argv = [
        "--point",
        point_file(tmp_path, [a_point(2)]),
        "--history",
        str(tmp_path / "coverage-history.json"),
        "--branch",
        "main",
    ]
    assert run(monkeypatch, api, argv) == 0
    assert "wrote 1 point(s) for run 2 into" in capsys.readouterr().out
    assert api.requests[0][1].startswith(f"{API}/repos/{REPO}/contents/")
    assert api.requests[0][1].endswith("?ref=main")
    body = api.requests[-1][2]
    assert body["sha"] == "abc123"
    written = json.loads(base64.b64decode(body["content"]).decode("utf-8"))
    assert [p["run_id"] for p in written["points"]] == [1, 2]


def test_a_run_already_in_the_history_records_nothing(monkeypatch, tmp_path, capsys):
    existing = {"points": [a_point(9)]}
    api = Api(
        {
            "content": base64.b64encode(json.dumps(existing).encode("utf-8")).decode(
                "ascii"
            ),
            "sha": "abc123",
        }
    )
    argv = [
        "--point",
        point_file(tmp_path, [a_point(9)]),
        "--history",
        str(tmp_path / "coverage-history.json"),
        "--branch",
        "main",
    ]
    assert run(monkeypatch, api, argv) == 0
    assert "is already recorded" in capsys.readouterr().out
    assert len(api.requests) == 1


def test_an_http_failure_stops_the_run_with_the_status_and_the_body(
    monkeypatch, tmp_path
):
    api = Api({"default_branch": "main"}, http_error(500, {"message": "boom"}))
    argv = [
        "--point",
        point_file(tmp_path, [a_point(3)]),
        "--history",
        str(tmp_path / "coverage-history.json"),
    ]
    with pytest.raises(SystemExit) as stop:
        run(monkeypatch, api, argv)
    assert "failed: HTTP 500" in str(stop.value)
    assert "boom" in str(stop.value)


def test_an_unreachable_api_stops_the_run_with_the_reason(monkeypatch, tmp_path):
    api = Api(urllib.error.URLError("no route to host"))
    argv = [
        "--point",
        point_file(tmp_path, [a_point(4)]),
        "--history",
        str(tmp_path / "coverage-history.json"),
        "--branch",
        "main",
    ]
    with pytest.raises(SystemExit) as stop:
        run(monkeypatch, api, argv)
    assert "failed: no route to host" in str(stop.value)


def test_the_script_runs_as_a_script(monkeypatch, tmp_path, capsys):
    monkeypatch.setenv("GITHUB_TOKEN", "token")
    monkeypatch.setenv("GITHUB_REPOSITORY", REPO)
    monkeypatch.setattr(
        sys,
        "argv",
        ["record_coverage_point.py", "--point", str(tmp_path / "absent.json")],
    )
    with pytest.raises(SystemExit) as stop:
        runpy.run_path(str(SCRIPT), run_name="__main__")
    assert stop.value.code == 0
    assert "uploaded no point" in capsys.readouterr().out
