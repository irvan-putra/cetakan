#!/usr/bin/env python3
"""Write the exclusion checker's short list from a coverage.py JSON report.

    python3 ci/short_from_coverage_json.py coverage.json --out short-python.json

coverage.py reports `missing_lines` and `missing_branches` per file. It has no per-function
list, so this writes none: an entry naming `function` against this adapter would fail as stale,
which is the right answer - it would say the exception was written against a measure this slice
does not produce. Adding one would mean reading the source and deciding what a function is, and
that is a different job from reporting what the tool measured.
"""

import argparse
import json
import pathlib
import sys


def short_from(report, root):
    short = []
    for name, found in (report.get("files") or {}).items():
        path = pathlib.Path(name)
        try:
            path = path.relative_to(root)
        except ValueError:
            pass
        for line in found.get("missing_lines") or []:
            short.append({"file": str(path), "measure": "line", "line": line})
        for pair in found.get("missing_branches") or []:
            if not pair:
                continue
            short.append({"file": str(path), "measure": "branch", "line": pair[0]})
    return short


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", help="the coverage.py JSON report")
    parser.add_argument("--out", required=True, help="where to write the short list")
    parser.add_argument(
        "--root", default=".", help="strip this prefix from the file paths"
    )
    args = parser.parse_args(argv)

    path = pathlib.Path(args.report)
    if not path.exists():
        print(
            f"short_from_coverage_json: {path} is missing; coverage did not write it",
            file=sys.stderr,
        )
        return 1
    report = json.loads(path.read_text())
    short = short_from(report, pathlib.Path(args.root).resolve())
    if not short:
        print(
            "short_from_coverage_json: the report is short nowhere, so the list is empty"
        )
    pathlib.Path(args.out).write_text(json.dumps({"short": short}, indent=2) + "\n")
    print(f"short_from_coverage_json: {len(short)} short item(s) written to {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
