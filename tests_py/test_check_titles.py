import runpy
import sys
from pathlib import Path

import check_titles
import pytest


def test_page_with_title_passes(tmp_path: Path) -> None:
    (tmp_path / "a.html").write_text("<title> Hi </title>", encoding="utf-8")
    assert check_titles.missing_titles(tmp_path) == []


def test_missing_and_empty_titles_are_listed(tmp_path: Path) -> None:
    (tmp_path / "none.html").write_text("<p>x</p>", encoding="utf-8")
    (tmp_path / "empty.html").write_text("<title> </title>", encoding="utf-8")
    assert check_titles.missing_titles(tmp_path) == ["empty.html", "none.html"]


def test_main_exit_codes(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    assert check_titles.main([str(tmp_path)]) == 0
    (tmp_path / "x.html").write_text("", encoding="utf-8")
    assert check_titles.main([str(tmp_path)]) == 1
    assert "x.html: no <title>" in capsys.readouterr().out


def test_main_defaults_to_the_real_site() -> None:
    assert check_titles.main([]) == 0


def test_run_as_a_script(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(sys, "argv", ["check_titles.py"])
    with pytest.raises(SystemExit) as stop:
        runpy.run_path(
            str(Path(__file__).resolve().parent.parent / "tools" / "check_titles.py"),
            run_name="__main__",
        )
    assert stop.value.code == 0
