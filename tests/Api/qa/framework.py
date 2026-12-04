"""
Test case model and runner.

A suite groups test cases for one area. Each case has a stable ID (suite prefix plus its
position, for example AUTH-003), a type, a priority and the expected result, like a test
case sheet. The runner executes cases in order, records every request as a step, and
classifies each case as Passed, Failed, Blocked (a prerequisite case failed) or Skipped.
"""
import time
import traceback
from dataclasses import dataclass, field

FUNCTIONAL, NEGATIVE, VALIDATION, SECURITY, CONTRACT, PERFORMANCE = (
    "Functional", "Negative", "Validation", "Security", "Contract", "Performance")
P1, P2, P3 = "P1 Critical", "P2 High", "P3 Medium"
PASSED, FAILED, BLOCKED, SKIPPED = "Passed", "Failed", "Blocked", "Skipped"


class CheckFailed(Exception):
    """An expectation did not hold: the case fails."""


class Blocked(Exception):
    """A prerequisite is missing: the case can't run."""


class Skip(Exception):
    """The case does not apply to this environment or data."""


@dataclass
class Step:
    text: str
    outcome: str
    ok: bool
    exchange: object = None


@dataclass(eq=False)
class TestCase:
    id: str
    suite: "Suite"
    title: str
    kind: str
    priority: str
    expected: str
    fn: object
    needs: tuple = ()
    requirement: str = ""
    operations: tuple = ()  # explicit OpenAPI operations, for generated cases
    module_name: str = ""  # overrides the suite's module (generated cases use the endpoint's area)
    status: str = ""
    actual: str = ""
    steps: list = field(default_factory=list)
    observations: list = field(default_factory=list)
    duration_ms: float = 0.0

    @property
    def module(self):
        return self.module_name or self.suite.module


@dataclass(eq=False)
class Suite:
    prefix: str
    title: str
    module: str
    requirement: str = ""
    cases: list = field(default_factory=list)

    def case(self, title, kind=FUNCTIONAL, priority=P2, expected="", needs=(), requirement=""):
        def register(fn):
            self.add(title, fn, kind, priority, expected, needs, requirement)
            return fn
        return register

    def add(self, title, fn, kind=FUNCTIONAL, priority=P2, expected="", needs=(), requirement="", operations=(), module=""):
        case_id = f"{self.prefix}-{len(self.cases) + 1:03d}"
        self.cases.append(TestCase(case_id, self, title, kind, priority, expected or title, fn, tuple(needs),
                                   requirement or self.requirement, tuple(operations), module))


class Context(dict):
    """State shared between cases (tokens, ids created by earlier cases)."""

    def __getattr__(self, name):
        try:
            return self[name]
        except KeyError as error:
            raise AttributeError(name) from error

    def __setattr__(self, name, value):
        self[name] = value


class T:
    """What a test case receives: requests, checks and shared state."""

    def __init__(self, case, client, ctx, config):
        self.case, self.client, self.ctx, self.config = case, client, ctx, config

    # ------------------------------------------------------------ requests
    def call(self, method, path=None, as_=None, body=None, raw=None, headers=None, url=None, wait_on_rate_limit=True,
             declared_length=None):
        actor, token = self._actor(as_)
        exchange = self.client.send(method, path, token, body, raw, headers, url, actor, self.case.id, wait_on_rate_limit,
                                    declared_length)
        target = path if path else _short_url(url)
        text = f"{method} {target} as {actor}" + (" with a JSON body" if body is not None else "")
        outcome = f"HTTP {exchange.status} in {exchange.elapsed_ms:.0f} ms"
        self.case.steps.append(Step(text, outcome, 0 < exchange.status < 500, exchange))
        return exchange

    def get(self, path, as_=None, **kw):
        return self.call("GET", path, as_, **kw)

    def post(self, path, as_=None, body=None, **kw):
        return self.call("POST", path, as_, body, **kw)

    def put(self, path, as_=None, body=None, **kw):
        return self.call("PUT", path, as_, body, **kw)

    def delete(self, path, as_=None, **kw):
        return self.call("DELETE", path, as_, **kw)

    def _actor(self, as_):
        if as_ is None:
            return "anonymous", None
        if isinstance(as_, tuple):  # (label, token)
            return as_
        tokens = self.ctx.get("tokens", {})
        if as_ not in tokens:
            raise Blocked(f"no signed-in session for '{as_}'")
        return as_, tokens[as_]

    # ------------------------------------------------------------ checks
    def status(self, exchange, *wanted):
        """Fails the case unless the response has one of the wanted status codes."""
        if exchange.status not in wanted:
            expected = " or ".join(str(w) for w in wanted)
            raise CheckFailed(f"{exchange.method} {exchange.path}: expected HTTP {expected}, got {exchange.status}. "
                              f"{_excerpt(exchange.response_body)}")
        return exchange

    def check(self, condition, what, actual=None):
        """Fails the case unless the condition holds. `what` reads as the expectation."""
        self.case.steps.append(Step(f"Check: {what}", "as expected" if condition else "not as expected", bool(condition)))
        if not condition:
            raise CheckFailed(what + (f". Actual: {_excerpt(actual)}" if actual is not None else ""))
        return condition

    def need(self, *names):
        missing = [n for n in names if self.ctx.get(n) in (None, [], {})]
        if missing:
            raise Blocked("needs " + ", ".join(missing) + " from an earlier case")

    def observe(self, text):
        """Records a finding that doesn't fail the case (documentation gaps, recommendations)."""
        self.case.observations.append(text)

    def skip(self, reason):
        raise Skip(reason)


def run(suites, client, ctx, config, only=None, on_result=None):
    cases = [c for s in suites for c in s.cases]
    for case in cases:
        if only and not any(case.id.startswith(p) for p in only):
            case.status, case.actual = SKIPPED, "not selected for this run"
            continue
        started = time.perf_counter()
        t = T(case, client, ctx, config)
        try:
            missing = [n for n in case.needs if ctx.get(n) in (None, [], {})]
            if missing:
                raise Blocked("needs " + ", ".join(missing) + " from an earlier case")
            case.fn(t)
            case.status, case.actual = PASSED, case.actual or "As expected."
        except CheckFailed as failure:
            case.status, case.actual = FAILED, str(failure)
        except Blocked as blocked:
            case.status, case.actual = BLOCKED, str(blocked)
        except Skip as skipped:
            case.status, case.actual = SKIPPED, str(skipped)
        except Exception as error:  # a defect in the test itself or an unexpected response shape
            case.status = FAILED
            case.actual = f"Unexpected {type(error).__name__}: {error}. " + traceback.format_exc(limit=2).splitlines()[-1]
        case.duration_ms = (time.perf_counter() - started) * 1000
        if on_result:
            on_result(case)
    return cases


def _excerpt(value, limit=400):
    import json
    text = value if isinstance(value, str) else json.dumps(value, default=str)
    return text if len(text) <= limit else text[:limit] + "..."


def _short_url(url):
    if not url:
        return ""
    head = url.split("?")[0]
    return "storage URL " + head[-60:]
