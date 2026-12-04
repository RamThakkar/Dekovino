#!/usr/bin/env python3
"""
Automated API test run with a QA report.

    python tests/Api/run_api_tests.py http://127.0.0.1:5080
    python tests/Api/run_api_tests.py http://127.0.0.1:5080 --out artifacts/api-tests --only AUTH,CHK

Runs every test case against a running API that has the Development sample data (a fresh
database), then writes the report to --out (default artifacts/api-tests):

    index.html      the report: summary, defects, observations, endpoint coverage, response times, every case with its steps
    test-cases.csv  the test case sheet (opens in Excel)
    coverage.csv    every OpenAPI operation with the statuses seen and the cases that called it
    junit.xml       for CI test reporting
    summary.md      a short summary (also written to the GitHub job summary in CI)
    results.json    everything, machine-readable

Exits 1 when any case failed or was blocked. Uses only the Python standard library.
"""
import argparse
import datetime as dt
import json
import os
import platform
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from qa.client import HttpClient  # noqa: E402
from qa.coverage import Catalogue  # noqa: E402
from qa.framework import BLOCKED, FAILED, PASSED, SKIPPED, Context, run  # noqa: E402
from qa.report import Report  # noqa: E402
from suites import all_suites  # noqa: E402


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("base_url", nargs="?", default="http://127.0.0.1:5080")
    parser.add_argument("--out", default=os.path.join("artifacts", "api-tests"))
    parser.add_argument("--config", help="a JSON file whose values replace those in tests/Api/config.json")
    parser.add_argument("--only", help="comma-separated case id prefixes to run, for example AUTH,CHK-003")
    parser.add_argument("--quiet", action="store_true", help="print failures only")
    args = parser.parse_args()

    config = load_config(args.config)
    base = args.base_url.rstrip("/")
    client = HttpClient(base)

    openapi = client.send("GET", "/openapi/v1.json")
    if openapi.status != 200 or not isinstance(openapi.json, dict):
        print(f"Cannot read {base}/openapi/v1.json (HTTP {openapi.status}). Is the API running in Development?")
        return 2
    client.exchanges.clear()
    catalogue = Catalogue(openapi.json)

    ctx = Context(catalogue=catalogue, tokens={})
    suites = all_suites(catalogue, config)
    only = [p.strip() for p in args.only.split(",")] if args.only else None
    started = dt.datetime.now(dt.timezone.utc)
    clock = time.perf_counter()
    print(f"Running {sum(len(s.cases) for s in suites)} test cases against {base} "
          f"({len(catalogue.operations)} operations in OpenAPI)\n")

    def show(case):
        if case.status == PASSED and args.quiet:
            return
        mark = {PASSED: "ok   ", FAILED: "FAIL ", BLOCKED: "BLOCK", SKIPPED: "skip "}[case.status]
        detail = "" if case.status == PASSED else f"  -> {case.actual[:300]}"
        print(f"{mark} {case.id} {case.title}{detail}")

    cases = run(suites, client, ctx, config, only, show)
    unmatched = catalogue.record(client.exchanges)
    meta = {
        "API": base,
        "Started (UTC)": started.strftime("%Y-%m-%d %H:%M:%S"),
        "Duration": f"{time.perf_counter() - clock:.0f} s",
        "Commit": os.environ.get("GITHUB_SHA") or git_commit() or "unknown",
        "Branch": os.environ.get("GITHUB_HEAD_REF") or os.environ.get("GITHUB_REF_NAME") or git_branch() or "unknown",
        "Runner": os.environ.get("RUNNER_OS", platform.system()) + f", Python {platform.python_version()}",
        "OpenAPI": f"{openapi.json.get('info', {}).get('title', '')} {openapi.json.get('info', {}).get('version', '')}".strip(),
        "Test data": "Development sample data on a fresh database, plus records the run creates (named QA ...)",
    }
    report = Report(cases, catalogue, client.exchanges, unmatched, meta, config)
    report.write(args.out)
    # The exact document the run was checked against, for review next to the report.
    with open(os.path.join(args.out, "openapi.json"), "w", encoding="utf-8") as f:
        json.dump(openapi.json, f, indent=2)

    summary_file = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary_file:
        with open(summary_file, "a", encoding="utf-8") as f:
            f.write(report.markdown())

    c = report.counts
    print(f"\n{len(report.executed)} cases: {c[PASSED]} passed, {c[FAILED]} failed, {c[BLOCKED]} blocked, {c[SKIPPED]} skipped. "
          f"{report.positive_ops}/{report.total_ops} operations tested with a successful call. {len(report.api_calls)} requests.")
    print(f"Report: {os.path.abspath(os.path.join(args.out, 'index.html'))}")
    return 0 if report.verdict == "PASS" else 1


def load_config(override):
    with open(os.path.join(HERE, "config.json"), encoding="utf-8") as f:
        config = json.load(f)
    if override:
        with open(override, encoding="utf-8") as f:
            config.update(json.load(f))
    return config


def git_commit():
    return _git("rev-parse", "--short", "HEAD")


def git_branch():
    return _git("rev-parse", "--abbrev-ref", "HEAD")


def _git(*args):
    try:
        return subprocess.run(["git", *args], capture_output=True, text=True, timeout=5, cwd=HERE).stdout.strip() or None
    except (OSError, subprocess.SubprocessError):
        return None


if __name__ == "__main__":
    sys.exit(main())
