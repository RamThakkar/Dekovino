"""Writes the test report: HTML (for people), CSV (for spreadsheets), JUnit XML (for CI) and Markdown."""
import csv
import html
import json
import os
from collections import Counter, defaultdict
from xml.sax.saxutils import escape as xml_escape

from .framework import BLOCKED, FAILED, PASSED, SKIPPED, P1, P2, P3

STATUS_ORDER = (PASSED, FAILED, BLOCKED, SKIPPED)


def percentile(values, pct):
    if not values:
        return 0.0
    ordered = sorted(values)
    index = min(len(ordered) - 1, max(0, round(pct / 100 * (len(ordered) - 1))))
    return ordered[index]


class Report:
    def __init__(self, cases, catalogue, exchanges, unmatched, meta, config):
        self.cases, self.catalogue, self.exchanges, self.unmatched = cases, catalogue, exchanges, unmatched
        self.meta, self.config = meta, config
        self.executed = [c for c in cases if c.status != SKIPPED or "not selected" not in c.actual]
        self.counts = Counter(c.status for c in self.executed)
        ops = catalogue.operations
        self.total_ops = len(ops)
        self.positive_ops = sum(1 for o in ops if o.positive)
        self.negative_ops = sum(1 for o in ops if o.negative)
        self.called_ops = sum(1 for o in ops if o.calls)
        run = self.counts[PASSED] + self.counts[FAILED]
        self.pass_rate = (self.counts[PASSED] / run * 100) if run else 0.0
        self.api_calls = [e for e in exchanges if not e.is_storage]
        self.observations = [(c, o) for c in self.executed for o in c.observations]

    @property
    def verdict(self):
        return "PASS" if self.counts[FAILED] == 0 and self.counts[BLOCKED] == 0 else "FAIL"

    # ------------------------------------------------------------ files
    def write(self, out_dir):
        os.makedirs(out_dir, exist_ok=True)
        self._write_cases_csv(os.path.join(out_dir, "test-cases.csv"))
        self._write_coverage_csv(os.path.join(out_dir, "coverage.csv"))
        self._write_junit(os.path.join(out_dir, "junit.xml"))
        with open(os.path.join(out_dir, "summary.md"), "w", encoding="utf-8") as f:
            f.write(self.markdown())
        with open(os.path.join(out_dir, "index.html"), "w", encoding="utf-8") as f:
            f.write(self.html())
        with open(os.path.join(out_dir, "results.json"), "w", encoding="utf-8") as f:
            json.dump(self._json(), f, indent=1, default=str)

    def _write_cases_csv(self, path):
        with open(path, "w", newline="", encoding="utf-8-sig") as f:
            w = csv.writer(f)
            w.writerow(["Test case ID", "Module", "Suite", "Title", "Type", "Priority", "Requirement", "Precondition",
                        "Steps", "Expected result", "Actual result", "Status", "Duration (ms)", "Observations"])
            for c in self.executed:
                steps = "\n".join(f"{i}. {s.text} -> {s.outcome}" for i, s in enumerate(c.steps, 1))
                w.writerow([c.id, c.module, c.suite.title, c.title, c.kind, c.priority, c.requirement,
                            ", ".join(c.needs) or "Development sample data", steps, c.expected, c.actual, c.status,
                            f"{c.duration_ms:.0f}", " | ".join(c.observations)])

    def _write_coverage_csv(self, path):
        with open(path, "w", newline="", encoding="utf-8-sig") as f:
            w = csv.writer(f)
            w.writerow(["Method", "Path", "Tag", "Operation", "Calls", "Success tested", "Error tested",
                        "Statuses seen", "Documented statuses", "Test cases"])
            for o in sorted(self.catalogue.operations, key=lambda o: (o.path, o.method)):
                w.writerow([o.method, o.path, o.tag, o.operation_id, o.calls, "yes" if o.positive else "NO",
                            "yes" if o.negative else "no", " ".join(f"{k}x{v}" for k, v in sorted(o.statuses.items())),
                            " ".join(str(s) for s in sorted(o.documented_statuses)), " ".join(sorted(o.case_ids))])

    def _write_junit(self, path):
        by_suite = defaultdict(list)
        for c in self.executed:
            by_suite[c.suite].append(c)
        parts = ['<?xml version="1.0" encoding="UTF-8"?>',
                 f'<testsuites name="Dekovino API" tests="{len(self.executed)}" failures="{self.counts[FAILED]}" '
                 f'errors="{self.counts[BLOCKED]}" skipped="{self.counts[SKIPPED]}">']
        for suite, cases in by_suite.items():
            fails = sum(1 for c in cases if c.status == FAILED)
            errors = sum(1 for c in cases if c.status == BLOCKED)
            skipped = sum(1 for c in cases if c.status == SKIPPED)
            seconds = sum(c.duration_ms for c in cases) / 1000
            parts.append(f'  <testsuite name="{xml_escape(suite.prefix + " " + suite.title)}" tests="{len(cases)}" '
                         f'failures="{fails}" errors="{errors}" skipped="{skipped}" time="{seconds:.3f}">')
            for c in cases:
                name = xml_escape(f"{c.id} {c.title}", {'"': "&quot;"})
                parts.append(f'    <testcase classname="{xml_escape(suite.module)}" name="{name}" time="{c.duration_ms / 1000:.3f}">')
                if c.status == FAILED:
                    parts.append(f'      <failure message="{xml_escape(c.actual[:200], {chr(34): "&quot;"})}">{xml_escape(c.actual)}</failure>')
                elif c.status == BLOCKED:
                    parts.append(f'      <error message="Blocked">{xml_escape(c.actual)}</error>')
                elif c.status == SKIPPED:
                    parts.append(f'      <skipped message="{xml_escape(c.actual, {chr(34): "&quot;"})}"/>')
                parts.append("    </testcase>")
            parts.append("  </testsuite>")
        parts.append("</testsuites>")
        with open(path, "w", encoding="utf-8") as f:
            f.write("\n".join(parts))

    def _json(self):
        return {
            "meta": self.meta, "verdict": self.verdict, "counts": dict(self.counts), "passRate": round(self.pass_rate, 2),
            "coverage": {"operations": self.total_ops, "called": self.called_ops, "success": self.positive_ops,
                         "error": self.negative_ops},
            "cases": [{"id": c.id, "module": c.module, "title": c.title, "type": c.kind, "priority": c.priority,
                       "status": c.status, "expected": c.expected, "actual": c.actual, "durationMs": round(c.duration_ms),
                       "observations": c.observations,
                       "steps": [{"text": s.text, "outcome": s.outcome, "ok": s.ok} for s in c.steps]} for c in self.executed],
        }

    # ------------------------------------------------------------ markdown
    def markdown(self):
        c = self.counts
        lines = [
            f"## API test report: {self.verdict}", "",
            f"{len(self.executed)} test cases: **{c[PASSED]} passed, {c[FAILED]} failed, {c[BLOCKED]} blocked, "
            f"{c[SKIPPED]} skipped** (pass rate {self.pass_rate:.1f}%).", "",
            f"Endpoint coverage: {self.positive_ops} of {self.total_ops} operations tested with a successful call "
            f"({self.positive_ops / max(1, self.total_ops) * 100:.0f}%), {self.negative_ops} with an error case. "
            f"{len(self.api_calls)} API requests.", "",
            "| Module | Cases | Passed | Failed | Blocked |", "|---|---|---|---|---|",
        ]
        for module, cases in self._by_module().items():
            k = Counter(x.status for x in cases)
            lines.append(f"| {module} | {len(cases)} | {k[PASSED]} | {k[FAILED]} | {k[BLOCKED]} |")
        defects = [x for x in self.executed if x.status in (FAILED, BLOCKED)]
        if defects:
            lines += ["", "### Failed and blocked", "", "| ID | Title | Priority | Result |", "|---|---|---|---|"]
            for x in defects[:60]:
                lines.append(f"| {x.id} | {x.title} | {x.priority} | {x.status}: {x.actual[:160].replace('|', '/')} |")
            if len(defects) > 60:
                lines.append(f"| ... | {len(defects) - 60} more in the HTML report | | |")
        uncovered = [o for o in self.catalogue.operations if not o.positive][:60]
        if uncovered:
            lines += ["", "### Operations without a successful call", ""]
            lines += [f"- `{o.method} {o.path}` (seen: {', '.join(map(str, sorted(o.statuses))) or 'never called'})" for o in uncovered]
        return "\n".join(lines) + "\n"

    def _by_module(self):
        modules = defaultdict(list)
        for c in self.executed:
            modules[c.module].append(c)
        return modules

    # ------------------------------------------------------------ html
    def html(self):
        e = html.escape
        c = self.counts
        meta_rows = "".join(f"<tr><th>{e(k)}</th><td>{e(str(v))}</td></tr>" for k, v in self.meta.items())

        def bar(counts, total):
            parts = []
            for status in STATUS_ORDER:
                n = counts.get(status, 0)
                if n:
                    parts.append(f'<span class="seg {status.lower()}" style="width:{n / total * 100:.2f}%" title="{status}: {n}"></span>')
            return f'<div class="bar">{"".join(parts)}</div>'

        def breakdown(attribute, title):
            groups = defaultdict(list)
            for x in self.executed:
                groups[getattr(x, attribute)].append(x)
            rows = []
            for key in sorted(groups):
                k = Counter(x.status for x in groups[key])
                rows.append(f"<tr><td>{e(key)}</td><td class=n>{len(groups[key])}</td><td class=n>{k[PASSED]}</td>"
                            f"<td class=n>{k[FAILED]}</td><td class=n>{k[BLOCKED]}</td><td class=n>{k[SKIPPED]}</td>"
                            f"<td class=wide>{bar(k, len(groups[key]))}</td></tr>")
            return (f"<h3>{e(title)}</h3><table class=grid><tr><th>{e(title.split(' ')[-1].title())}</th><th>Cases</th>"
                    f"<th>Passed</th><th>Failed</th><th>Blocked</th><th>Skipped</th><th></th></tr>{''.join(rows)}</table>")

        defects = [x for x in self.executed if x.status in (FAILED, BLOCKED)]
        severity = {P1: "Critical", P2: "Major", P3: "Minor"}
        defect_rows = "".join(
            f'<tr><td><a href="#{x.id}">{x.id}</a></td><td>{e(x.module)}</td><td>{e(x.title)}</td>'
            f'<td>{severity.get(x.priority, x.priority) if x.status == FAILED else "Blocked"}</td><td>{e(x.expected)}</td>'
            f'<td>{e(x.actual)}</td></tr>' for x in defects) or '<tr><td colspan=6>No defects found.</td></tr>'
        observation_rows = "".join(
            f'<tr><td><a href="#{x.id}">{x.id}</a></td><td>{e(x.module)}</td><td>{e(text)}</td></tr>'
            for x, text in self.observations) or '<tr><td colspan=3>None.</td></tr>'

        cov_rows = []
        for o in sorted(self.catalogue.operations, key=lambda o: (o.tag, o.path, o.method)):
            statuses = " ".join(f'<span class="code c{str(s)[0]}">{s}</span>' for s in sorted(o.statuses))
            cases = " ".join(f'<a href="#{i}">{i}</a>' for i in sorted(o.case_ids)[:12])
            more = f" +{len(o.case_ids) - 12}" if len(o.case_ids) > 12 else ""
            cov_rows.append(
                f'<tr class="{"" if o.positive else "gap"}"><td>{e(o.tag)}</td><td><span class="m {o.method.lower()}">{o.method}</span></td>'
                f'<td class=mono>{e(o.path)}</td><td class=c>{"&#10003;" if o.positive else "&#10007;"}</td>'
                f'<td class=c>{"&#10003;" if o.negative else ""}</td><td>{statuses}</td><td class=small>{cases}{more}</td></tr>')

        by_op = defaultdict(list)
        for x in self.api_calls:
            op = self.catalogue.match(x.method, x.path)
            if op:
                by_op[op.key].append(x.elapsed_ms)
        slowest = sorted(by_op.items(), key=lambda kv: -percentile(kv[1], 95))[:20]
        all_ms = [x.elapsed_ms for x in self.api_calls]
        perf_rows = "".join(
            f"<tr><td class=mono>{e(k)}</td><td class=n>{len(v)}</td><td class=n>{percentile(v, 50):.0f}</td>"
            f"<td class=n>{percentile(v, 95):.0f}</td><td class=n>{max(v):.0f}</td></tr>" for k, v in slowest)

        case_blocks = []
        for module, cases in self._by_module().items():
            case_blocks.append(f"<h3>{e(module)}</h3>")
            for x in cases:
                steps = "".join(self._step_html(i, s) for i, s in enumerate(x.steps, 1))
                obs = "".join(f"<li>{e(o)}</li>" for o in x.observations)
                case_blocks.append(
                    f'<details id="{x.id}" class="case {x.status.lower()}"><summary><span class="badge {x.status.lower()}">{x.status}</span>'
                    f'<b>{x.id}</b> {e(x.title)} <span class=tags>{e(x.kind)} &middot; {e(x.priority)} &middot; {x.duration_ms:.0f} ms</span></summary>'
                    f'<div class=body><table class=kv><tr><th>Requirement</th><td>{e(x.requirement)}</td></tr>'
                    f'<tr><th>Precondition</th><td>{e(", ".join(x.needs) or "Development sample data")}</td></tr>'
                    f'<tr><th>Expected</th><td>{e(x.expected)}</td></tr><tr><th>Actual</th><td>{e(x.actual)}</td></tr></table>'
                    f'{"<p><b>Observations</b></p><ul>" + obs + "</ul>" if obs else ""}'
                    f'<ol class=steps>{steps}</ol></div></details>')

        uncovered = self.total_ops - self.positive_ops
        return f"""<!doctype html><html lang=en><head><meta charset=utf-8><title>Dekovino API test report</title>
<meta name=viewport content="width=device-width,initial-scale=1"><style>{CSS}</style></head><body>
<header><h1>Dekovino API test report</h1><div class="verdict {self.verdict.lower()}">{self.verdict}</div></header>
<section class=cards>
<div class=card><div class=v>{len(self.executed)}</div><div>Test cases</div></div>
<div class="card passed"><div class=v>{c[PASSED]}</div><div>Passed</div></div>
<div class="card failed"><div class=v>{c[FAILED]}</div><div>Failed</div></div>
<div class="card blocked"><div class=v>{c[BLOCKED]}</div><div>Blocked</div></div>
<div class="card skipped"><div class=v>{c[SKIPPED]}</div><div>Skipped</div></div>
<div class=card><div class=v>{self.pass_rate:.1f}%</div><div>Pass rate</div></div>
<div class=card><div class=v>{self.positive_ops}/{self.total_ops}</div><div>Endpoints tested (success)</div></div>
<div class=card><div class=v>{self.negative_ops}/{self.total_ops}</div><div>Endpoints tested (errors)</div></div>
<div class=card><div class=v>{len(self.api_calls)}</div><div>API requests</div></div>
<div class=card><div class=v>{percentile(all_ms, 95):.0f} ms</div><div>p95 response time</div></div>
</section>
<nav><a href="#env">Environment</a><a href="#summary">Summary</a><a href="#defects">Defects ({len(defects)})</a>
<a href="#observations">Observations ({len(self.observations)})</a><a href="#coverage">Coverage ({uncovered} gaps)</a>
<a href="#performance">Performance</a><a href="#cases">Test cases</a></nav>
<h2 id=env>Test environment</h2><table class=kv>{meta_rows}</table>
<h2 id=summary>Summary</h2>{breakdown("module", "Results by module")}{breakdown("kind", "Results by test type")}{breakdown("priority", "Results by priority")}
<h2 id=defects>Defects</h2><table class=grid><tr><th>ID</th><th>Module</th><th>Test case</th><th>Severity</th><th>Expected</th><th>Actual</th></tr>{defect_rows}</table>
<h2 id=observations>Observations and recommendations</h2><p>Findings that don't fail a test case.</p>
<table class=grid><tr><th>Found by</th><th>Module</th><th>Observation</th></tr>{observation_rows}</table>
<h2 id=coverage>Endpoint coverage</h2><p>Every operation in the OpenAPI document, the status codes the tests received and the cases that called it.
Rows in red were never called successfully.</p>
<table class=grid><tr><th>Tag</th><th>Method</th><th>Path</th><th>Success</th><th>Error</th><th>Statuses</th><th>Test cases</th></tr>{''.join(cov_rows)}</table>
<h2 id=performance>Response times</h2><p>The 20 operations with the highest p95 (milliseconds, single client, CI machine).
Threshold: {self.config['performance']['p95Ms']} ms p95 per operation.</p>
<table class=grid><tr><th>Operation</th><th>Calls</th><th>p50</th><th>p95</th><th>Max</th></tr>{perf_rows}</table>
<h2 id=cases>Test cases</h2><p><a href="#" onclick="document.querySelectorAll('details.case').forEach(d=>d.open=true);return false">Expand all</a> &middot;
<a href="#" onclick="document.querySelectorAll('details.case').forEach(d=>d.open=false);return false">Collapse all</a> &middot;
<a href="#" onclick="document.querySelectorAll('details.case.passed').forEach(d=>d.style.display=d.style.display?'':'none');return false">Show or hide passed</a></p>
{''.join(case_blocks)}
<footer>Generated by tests/Api/run_api_tests.py. CSV, JUnit XML and JSON versions are next to this file.</footer>
</body></html>"""

    def _step_html(self, number, step):
        e = html.escape
        detail = ""
        ex = step.exchange
        if ex is not None:
            request = json.dumps(ex.request_body, indent=1, default=str)[:3000] if ex.request_body is not None else ""
            response = ex.response_body if isinstance(ex.response_body, str) else json.dumps(ex.response_body, indent=1, default=str)
            response = (response or "")[:4000]
            detail = (f'<details class=ex><summary>request and response</summary>'
                      f'{"<pre>" + e(request) + "</pre>" if request else ""}<pre>{e(response)}</pre></details>')
        return f'<li class="{"ok" if step.ok else "bad"}">{e(step.text)} &rarr; <b>{e(step.outcome)}</b>{detail}</li>'


CSS = """
body{font:14px/1.45 system-ui,Segoe UI,Arial,sans-serif;margin:0 auto;max-width:1400px;padding:0 24px 48px;color:#1f2933}
header{display:flex;align-items:center;gap:16px}h1{margin:24px 0 8px}h2{margin-top:36px;border-bottom:2px solid #e4e7eb;padding-bottom:4px}
.verdict{font-weight:700;padding:4px 14px;border-radius:4px;color:#fff}.verdict.pass{background:#2f855a}.verdict.fail{background:#c53030}
.cards{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0}.card{border:1px solid #e4e7eb;border-radius:6px;padding:10px 14px;min-width:110px}
.card .v{font-size:22px;font-weight:700}.card.passed .v{color:#2f855a}.card.failed .v{color:#c53030}.card.blocked .v{color:#b7791f}.card.skipped .v{color:#718096}
nav{position:sticky;top:0;background:#fff;padding:8px 0;border-bottom:1px solid #e4e7eb;z-index:2}nav a{margin-right:16px}
table{border-collapse:collapse;margin:8px 0}.grid{width:100%}.grid th,.grid td{border:1px solid #e4e7eb;padding:4px 8px;text-align:left;vertical-align:top}
.grid th{background:#f5f7fa}.kv th{text-align:left;padding:2px 12px 2px 0;vertical-align:top;white-space:nowrap}.kv td{padding:2px 0}
td.n{text-align:right}td.c{text-align:center}td.wide{width:35%}.mono{font-family:Consolas,monospace;font-size:12px}.small{font-size:12px}
.bar{display:flex;height:12px;background:#edf2f7;border-radius:3px;overflow:hidden}.seg{display:block;height:100%}
.seg.passed{background:#38a169}.seg.failed{background:#e53e3e}.seg.blocked{background:#d69e2e}.seg.skipped{background:#a0aec0}
tr.gap td{background:#fff5f5}.code{display:inline-block;padding:0 4px;border-radius:3px;font-size:12px;margin:1px}
.c2{background:#c6f6d5}.c4{background:#fefcbf}.c5{background:#fed7d7}.c0{background:#fed7d7}
.m{font-family:monospace;font-weight:700;font-size:12px}.m.get{color:#2b6cb0}.m.post{color:#2f855a}.m.put{color:#b7791f}.m.delete{color:#c53030}
details.case{border:1px solid #e4e7eb;border-radius:4px;margin:4px 0}details.case>summary{padding:6px 10px;cursor:pointer}
details.case.failed{border-color:#feb2b2}details.case.blocked{border-color:#f6e05e}.body{padding:4px 14px 10px}
.badge{display:inline-block;min-width:62px;text-align:center;border-radius:3px;color:#fff;font-size:12px;margin-right:8px;padding:1px 4px}
.badge.passed{background:#38a169}.badge.failed{background:#e53e3e}.badge.blocked{background:#d69e2e}.badge.skipped{background:#a0aec0}
.tags{color:#718096;font-size:12px;margin-left:8px}.steps li{margin:2px 0}.steps li.bad{color:#c53030}
pre{background:#f7fafc;border:1px solid #e4e7eb;padding:6px;max-height:300px;overflow:auto;font-size:12px;white-space:pre-wrap}
details.ex>summary{font-size:12px;color:#4a5568;cursor:pointer}footer{margin-top:40px;color:#718096;font-size:12px}
"""
