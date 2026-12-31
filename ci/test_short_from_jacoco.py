#!/usr/bin/env python3
"""The JaCoCo adapter's own rules, against a report written for the case."""

import json
import pathlib
import subprocess
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent
ADAPTER = HERE / "short_from_jacoco.py"
CHECKER = HERE / "check_coverage_exclusions.py"

XML = """<report name="app">
  <package name="com/example">
    <class name="com/example/Thing" sourcefilename="Thing.java">
      <method name="parse" desc="()V" line="12">
        <counter type="INSTRUCTION" missed="4" covered="0"/>
      </method>
      <method name="render" desc="()V" line="30">
        <counter type="INSTRUCTION" missed="0" covered="7"/>
      </method>
    </class>
    <sourcefile name="Thing.java">
      <line nr="12" mi="4" ci="0" mb="0" cb="0"/>
      <line nr="14" mi="0" ci="3" mb="2" cb="0"/>
      <line nr="15" mi="0" ci="3" mb="0" cb="2"/>
    </sourcefile>
  </package>
</report>
"""

checks = 0


def check(name, fn):
    fn()
    global checks
    checks += 1
    print(f"PASS {name}")


def adapter(tmp):
    report = pathlib.Path(tmp) / "jacoco.xml"
    report.write_text(XML)
    out = pathlib.Path(tmp) / "short.json"
    done = subprocess.run(
        [sys.executable, str(ADAPTER), str(report), "--out", str(out)],
        capture_output=True,
        text=True,
    )
    assert done.returncode == 0, done.stderr
    return json.loads(out.read_text())["short"]


def a_line_with_no_instruction_covered_becomes_a_line_item():
    with tempfile.TemporaryDirectory() as tmp:
        short = adapter(tmp)
        assert {
            "file": "com/example/Thing.java",
            "measure": "line",
            "line": 12,
        } in short, short


def a_line_with_missed_and_no_covered_branches_becomes_a_branch_item():
    with tempfile.TemporaryDirectory() as tmp:
        short = adapter(tmp)
        assert {
            "file": "com/example/Thing.java",
            "measure": "branch",
            "line": 14,
        } in short, short
        assert not any(i["measure"] == "branch" and i["line"] == 15 for i in short), (
            short
        )


def a_method_with_nothing_covered_becomes_a_function_item_at_its_line():
    with tempfile.TemporaryDirectory() as tmp:
        short = adapter(tmp)
        assert {
            "file": "com/example/Thing.java",
            "measure": "function",
            "line": 12,
        } in short, short
        assert not any(i["measure"] == "function" and i["line"] == 30 for i in short), (
            short
        )


def an_entry_the_adapter_emits_is_printed_and_passes():
    with tempfile.TemporaryDirectory() as tmp:
        short = adapter(tmp)
        entries = [
            {
                "file": "com/example/Thing.java",
                "measure": "function",
                "line": 12,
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
        assert "excused function com/example/Thing.java line 12" in done.stdout, (
            done.stdout
        )


check(
    "a line with no instruction covered becomes a line item",
    a_line_with_no_instruction_covered_becomes_a_line_item,
)
check(
    "a line with missed and no covered branches becomes a branch item",
    a_line_with_missed_and_no_covered_branches_becomes_a_branch_item,
)
check(
    "a method with nothing covered becomes a function item at its line",
    a_method_with_nothing_covered_becomes_a_function_item_at_its_line,
)
check(
    "an entry the adapter emits is printed and passes",
    an_entry_the_adapter_emits_is_printed_and_passes,
)

print(f"jacoco adapter: {checks} checks passed")
