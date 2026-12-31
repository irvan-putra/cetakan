#!/usr/bin/env python3
"""Write the exclusion checker's short list from a JaCoCo XML report.

    python3 ci/short_from_jacoco.py jacocoTestReport.xml --out short-android.json

JaCoCo reports per source file and per method, and three things in it are what the checker needs:

    <line nr="12" ci="0" mi="3"/>          no instruction covered -> a line item
    <line nr="14" mb="2" cb="0"/>          branches missed and none covered -> a branch item
    <method name="…" line="20">            a method whose INSTRUCTION counter covered nothing ->
        <counter type="INSTRUCTION" …/>    a function item at the method's line

A file is named by its package plus its source file name, which is the path the source has.
"""

import argparse
import json
import pathlib
import sys
import xml.etree.ElementTree as ElementTree


def short_from(path):
    short = []
    report = ElementTree.parse(path).getroot()
    for package in report.iter("package"):
        name = package.get("name") or ""
        for source in package.findall("sourcefile"):
            file = f"{name}/{source.get('name')}" if name else source.get("name")
            for line in source.findall("line"):
                number = int(line.get("nr"))
                if line.get("ci") == "0":
                    short.append({"file": file, "measure": "line", "line": number})
                if int(line.get("mb") or 0) > 0 and (line.get("cb") or "0") == "0":
                    short.append({"file": file, "measure": "branch", "line": number})
        for cls in package.findall("class"):
            # A nested class reports its own class name but shares its outer class's source file, so
            # the file name comes from sourcefilename when JaCoCo writes it, not from the class name.
            source_name = cls.get("sourcefilename")
            if source_name is None:
                source_name = cls.get("name").split("/")[-1] + ".java"
            file = f"{name}/{source_name}" if name else source_name
            for method in cls.findall("method"):
                at = method.get("line")
                if at is None:
                    continue
                for counter in method.findall("counter"):
                    if (
                        counter.get("type") == "INSTRUCTION"
                        and counter.get("covered") == "0"
                    ):
                        short.append(
                            {"file": file, "measure": "function", "line": int(at)}
                        )
    return short


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", help="the JaCoCo XML report")
    parser.add_argument("--out", required=True, help="where to write the short list")
    args = parser.parse_args(argv)

    path = pathlib.Path(args.report)
    if not path.exists():
        print(
            f"short_from_jacoco: {path} is missing; the report step did not write it",
            file=sys.stderr,
        )
        return 1
    short = short_from(path)
    if not short:
        print("short_from_jacoco: the report is short nowhere, so the list is empty")
    pathlib.Path(args.out).write_text(json.dumps({"short": short}, indent=2) + "\n")
    print(f"short_from_jacoco: {len(short)} short item(s) written to {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
