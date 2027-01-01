#!/usr/bin/env python3
"""Print the four figures a coverage.py JSON report carries, as percentages.

The merged coverage job reads two halves and has to show both. The JavaScript half comes from
c8; the Python half is coverage.py's own JSON, which carries a totals block and nothing c8 can
read, so it is printed here in the same shape.

coverage.py counts statements, branches and lines. It has no function counter, so functions are
printed as "not measured" rather than invented: a figure nobody measured is worse than a gap
that says so.

    python3 ci/coverage_totals.py coverage/python/coverage.json
"""

import json
import sys


def percentages(report):
    totals = report.get("totals") or {}
    statements = totals.get("num_statements")
    covered = totals.get("covered_lines")
    branches = totals.get("num_branches")
    covered_branches = totals.get("covered_branches")
    out = {}
    if statements:
        out["statements"] = round(100.0 * (covered or 0) / statements, 2)
        out["lines"] = out["statements"]
    if branches:
        out["branches"] = round(100.0 * (covered_branches or 0) / branches, 2)
    return out


def main(argv):
    if len(argv) != 2:
        print("usage: coverage_totals.py <coverage.py json report>", file=sys.stderr)
        return 2
    try:
        with open(argv[1], encoding="utf-8") as handle:
            report = json.load(handle)
    except (OSError, ValueError) as exc:
        print(f"coverage_totals: no readable report ({exc})", file=sys.stderr)
        return 1
    figures = percentages(report)
    if not figures:
        print(
            "coverage_totals: the report carries no totals, so nothing was measured",
            file=sys.stderr,
        )
        return 1
    for measure in ("statements", "branches", "lines"):
        if measure in figures:
            print(f"  {measure:<11} {figures[measure]:6.2f}%")
    print(f"  {'functions':<11} not measured by coverage.py")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
