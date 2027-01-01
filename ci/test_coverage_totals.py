#!/usr/bin/env python3
"""Tests for ci/coverage_totals.py: the Python half's figures, and what it refuses to invent."""

import io
import json
import os
import sys
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import coverage_totals  # noqa: E402

REPORT = {
    "totals": {
        "covered_lines": 90,
        "num_statements": 100,
        "covered_branches": 20,
        "num_branches": 40,
    }
}


class CoverageTotalsTests(unittest.TestCase):
    def write(self, document):
        handle, path = tempfile.mkstemp(suffix=".json")
        with os.fdopen(handle, "w", encoding="utf-8") as out:
            json.dump(document, out)
        self.addCleanup(os.unlink, path)
        return path

    def run_main(self, path):
        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            code = coverage_totals.main(["coverage_totals.py", path])
        return code, out.getvalue(), err.getvalue()

    def test_the_three_measures_coverage_py_counts_are_printed(self):
        code, out, _ = self.run_main(self.write(REPORT))
        self.assertEqual(0, code)
        self.assertIn("statements   90.00%", out)
        self.assertIn("branches     50.00%", out)
        self.assertIn("lines        90.00%", out)

    def test_functions_are_named_as_not_measured_rather_than_invented(self):
        code, out, _ = self.run_main(self.write(REPORT))
        self.assertEqual(0, code)
        self.assertIn("functions   not measured by coverage.py", out)

    def test_a_report_without_totals_is_a_failure(self):
        code, _, err = self.run_main(self.write({"files": {}}))
        self.assertEqual(1, code)
        self.assertIn("carries no totals", err)

    def test_an_unreadable_report_is_a_failure(self):
        handle, path = tempfile.mkstemp(suffix=".json")
        with os.fdopen(handle, "w", encoding="utf-8") as out:
            out.write("not json")
        self.addCleanup(os.unlink, path)
        code, _, err = self.run_main(path)
        self.assertEqual(1, code)
        self.assertIn("no readable report", err)

    def test_no_argument_is_a_usage_error(self):
        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            code = coverage_totals.main(["coverage_totals.py"])
        self.assertEqual(2, code)
        self.assertIn("usage:", err.getvalue())


if __name__ == "__main__":
    unittest.main(verbosity=2)
