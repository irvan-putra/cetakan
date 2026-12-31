#!/usr/bin/env python3
"""Print every excused range above the verdict, and fail an entry whose reason has gone.

A coverage gate can excuse a range with a comment in the source, which the reader of the figure
never sees. That is the shape this replaces: an exception lives in ci/coverage-exclusions.json,
names what it excuses and why, and is printed on every run.

    python3 ci/check_coverage_exclusions.py --from-c8 coverage/coverage-final.json
    python3 ci/check_coverage_exclusions.py --from-short short.json
    python3 ci/check_coverage_exclusions.py --list      # print what is excused, change nothing

The checker does not read any tool's report itself except through an adapter, because a repository
with a different gate has to supply its own: `--from-c8` is here as the worked example (JavaScript
under c8), and `--from-short` takes the normalised list any other tool can be taught to write:

    {"short": [{"file": "app/one.js", "measure": "branch", "line": 30}, ...]}

Measures are `statement`, `branch`, `function` and `line`. An entry names one of them and a line.
"""

import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
EXCLUSIONS = ROOT / "ci" / "coverage-exclusions.json"
MEASURES = ("statement", "branch", "function", "line")


def from_c8(path):
    """The short items in a c8/istanbul report, normalised."""
    report_path = pathlib.Path(path)
    if not report_path.exists():
        raise SystemExit(
            f"coverage exclusions: {path} is missing; the run that writes it did not, so no "
            "exclusion can be judged against it"
        )
    report = json.loads(report_path.read_text())
    short = []
    for name, found in report.items():
        rel = name
        try:
            rel = str(pathlib.Path(name).resolve().relative_to(ROOT))
        except ValueError:
            pass
        for key, where in found.get("statementMap", {}).items():
            if found["s"][key] == 0:
                short.append(
                    {
                        "file": rel,
                        "measure": "statement",
                        "line": where["start"]["line"],
                    }
                )
                short.append(
                    {"file": rel, "measure": "line", "line": where["start"]["line"]}
                )
        for key, where in found.get("branchMap", {}).items():
            for index, count in enumerate(found["b"][key]):
                if count:
                    continue
                at = (
                    where["locations"][index]
                    if index < len(where.get("locations", []))
                    else where["loc"]
                )
                short.append(
                    {"file": rel, "measure": "branch", "line": at["start"]["line"]}
                )
        for key, count in found.get("f", {}).items():
            if count == 0:
                fn = found["fnMap"][key]["decl"]["start"]["line"]
                short.append({"file": rel, "measure": "function", "line": fn})
    return short


def from_short(path):
    short_path = pathlib.Path(path)
    if not short_path.exists():
        raise SystemExit(
            f"coverage exclusions: {path} is missing; the adapter that writes it did not run"
        )
    return json.loads(short_path.read_text()).get("short", [])


def check(entries, short):
    """Print each entry; return the entries whose reason has gone."""
    by_key = {}
    for item in short:
        by_key.setdefault((item["file"], item["measure"], item["line"]), 0)
        by_key[(item["file"], item["measure"], item["line"])] += 1
    stale = []
    for entry in entries:
        measure = entry["measure"]
        if measure not in MEASURES:
            stale.append((entry, f"{measure} is not one of {', '.join(MEASURES)}"))
            continue
        key = (entry["file"], measure, entry["line"])
        if key not in by_key:
            stale.append((entry, "nothing is short at that line any more"))
            continue
        print(
            f"coverage exclusions: excused {measure} {entry['file']} line {entry['line']}: "
            f"{entry['why']}"
        )
    return stale


def main(argv):
    path = EXCLUSIONS
    source = None
    if "--exclusions" in argv:
        path = pathlib.Path(argv[argv.index("--exclusions") + 1])
    exclusions = json.loads(path.read_text())
    entries = exclusions.get("entries", [])

    if "--list" in argv:
        for entry in entries:
            print(
                f"coverage exclusions: {entry['measure']} {entry['file']} line {entry['line']}: {entry['why']}"
            )
        print(f"coverage exclusions: {len(entries)} entr(y/ies) in {path}")
        return 0

    if "--from-c8" in argv:
        source = from_c8(argv[argv.index("--from-c8") + 1])
    elif "--from-short" in argv:
        source = from_short(argv[argv.index("--from-short") + 1])
    else:
        print(
            "coverage exclusions: name the report to check against - --from-c8 <report> or "
            "--from-short <list>; an entry cannot be judged without one",
            file=sys.stderr,
        )
        return 1

    stale = check(entries, source)
    if stale:
        for entry, why in stale:
            print(
                f"coverage exclusions: stale entry {entry['file']} line {entry['line']}: {why}",
                file=sys.stderr,
            )
        print(
            f"coverage exclusions: take it out of {path}; an exclusion cannot outlive its reason",
            file=sys.stderr,
        )
        return 1
    print(f"coverage exclusions: {len(entries)} entr(y/ies) printed, none stale")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
