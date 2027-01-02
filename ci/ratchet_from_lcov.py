#!/usr/bin/env python3
"""Fail the job when a slice's lcov figure falls below the floor it has already recorded.

The two Gradle demo apps fail through `jacocoTestCoverageVerification` at 1.0, and the
JavaScript half fails through `tools/coverage_ratchet.mjs`. The Flutter slice measured a
figure and failed nothing, so a short number was recorded and nobody was told: the one place
the template disagreed with the rule that every repository fails on a short figure.

The bar is the ratchet, not 100. The floor is the best each measure has ever recorded for
this slice, so a copy of the template starts with nothing to fall below and the bar only
rises from there. 100 stays a goal on the coverage page, not a red that teaches people to
ignore red.

    python3 ci/ratchet_from_lcov.py android/flutter/coverage/lcov.info --slice flutter

Points are matched by the run id the recorder writes (`<run>-flutter`), so this slice's
floor is its own and never the whole repository's.
"""

import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

# The recorder's own reader, so the figures this compares are the figures that were written down.
from coverage_point import parse_lcov  # noqa: E402

MEASURES = ("statements", "branches", "functions", "lines")


def floor_of(history, slice_name):
    """The best each measure has recorded for this slice, and how many points say so."""
    points = [
        point
        for point in (history or {}).get("points", [])
        if slice_name is None or str(point.get("run_id", "")).endswith("-" + slice_name)
    ]
    floor = dict.fromkeys(MEASURES)
    for point in points:
        for measure in MEASURES:
            value = point.get(measure)
            if not isinstance(value, (int, float)):
                continue
            if floor[measure] is None or value > floor[measure]:
                floor[measure] = value
    return floor, len(points)


def shortfalls(current, floor):
    """Every measure that fell below its floor, in the order a person reads them."""
    short = []
    for measure in MEASURES:
        now, was = current.get(measure), floor.get(measure)
        if not isinstance(now, (int, float)) or was is None:
            continue
        if now < was:
            short.append((measure, now, was))
    return short


def report(current, floor, points, out):
    """Print the floors and the figure this run measured. Returns the exit status."""
    short = shortfalls(current, floor)
    if short:
        for measure, now, was in short:
            out(f"ratchet: {measure} fell to {now}%, below the {was}% already recorded here")
        return 1
    if all(floor[measure] is None for measure in MEASURES):
        out(
            "ratchet: no point has been recorded for this slice yet, so this is the first "
            "number and there is nothing to fall below"
        )
    else:
        out(f"ratchet: every measure is at or above its floor, from {points} recorded point(s)")
    for measure in MEASURES:
        now, was = current.get(measure), floor[measure]
        here = "not measured" if now is None else f"{now}%"
        there = "none yet" if was is None else f"{was}%"
        out(f"  {measure}: {here}, floor {there}")
    return 0


def main(argv=None, out=print):
    ap = argparse.ArgumentParser(description="The ratchet for one slice's lcov report.")
    ap.add_argument("lcov", help="the lcov report this run wrote")
    ap.add_argument("--history", default="coverage-history.json",
                    help="the repository's own coverage history")
    ap.add_argument("--slice", dest="slice_name", default=None,
                    help="only points whose run id ends with -<slice>, e.g. -flutter, set the floor")
    args = ap.parse_args(argv)
    try:
        with open(args.lcov, encoding="utf-8") as f:
            text = f.read()
    except OSError:
        out(f"ratchet: no lcov report at {args.lcov}, so this run measured nothing")
        return 1
    try:
        with open(args.history, encoding="utf-8") as f:
            history = json.load(f)
    except (OSError, ValueError):
        history = None
    floor, points = floor_of(history, args.slice_name)
    return report(parse_lcov(text), floor, points, out)


if __name__ == "__main__":
    sys.exit(main())
