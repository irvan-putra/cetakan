#!/usr/bin/env python3
"""Write the exclusion checker's short list from an lcov report.

    python3 ci/short_from_lcov.py lcov.info --out short-rust.json

The Rust slice writes lcov from `cargo llvm-cov --lcov`, which is the report the job already
produces before its gate. Three records carry what the checker needs:

    DA:<line>,<count>                 count 0 -> a line item
    BRDA:<line>,<block>,<branch>,<taken>   taken 0 -> a branch item on that line
    FNDA:<count>,<name>               count 0 -> a function item, at the line from FN:<line>,<name>

A `taken` of `-` means the branch was never evaluated, not that it was missed, so it is left
out: an exclusion has to name something the tool actually reported as short.
"""

import argparse
import json
import pathlib
import sys


def short_from(lines, root):
    short = []
    file = None
    functions = {}
    for raw in lines:
        line = raw.strip()
        if line.startswith("SF:"):
            file = line[3:]
            functions = {}
            try:
                file = str(pathlib.Path(file).relative_to(root))
            except ValueError:
                pass
        elif line.startswith("FN:"):
            at, _, name = line[3:].partition(",")
            functions[name] = int(at)
        elif line.startswith("FNDA:") and file:
            count, _, name = line[5:].partition(",")
            if count.strip() == "0" and name in functions:
                short.append(
                    {"file": file, "measure": "function", "line": functions[name]}
                )
        elif line.startswith("DA:") and file:
            at, _, count = line[3:].partition(",")
            if count.strip() == "0":
                short.append({"file": file, "measure": "line", "line": int(at)})
        elif line.startswith("BRDA:") and file:
            parts = line[5:].split(",")
            if len(parts) == 4 and parts[3].strip() == "0":
                short.append({"file": file, "measure": "branch", "line": int(parts[0])})
    return short


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", help="the lcov report")
    parser.add_argument("--out", required=True, help="where to write the short list")
    parser.add_argument(
        "--root", default=".", help="strip this prefix from the file paths"
    )
    args = parser.parse_args(argv)

    path = pathlib.Path(args.report)
    if not path.exists():
        print(
            f"short_from_lcov: {path} is missing; the coverage run did not write it",
            file=sys.stderr,
        )
        return 1
    short = short_from(path.read_text().splitlines(), pathlib.Path(args.root).resolve())
    if not short:
        print("short_from_lcov: the report is short nowhere, so the list is empty")
    pathlib.Path(args.out).write_text(json.dumps({"short": short}, indent=2) + "\n")
    print(f"short_from_lcov: {len(short)} short item(s) written to {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
