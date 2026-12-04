"""Maps recorded requests to the operations in the OpenAPI document, to measure coverage."""
import re
from dataclasses import dataclass, field

METHODS = ("get", "post", "put", "patch", "delete")


@dataclass
class Operation:
    method: str
    path: str
    tag: str
    operation_id: str
    summary: str
    documented_statuses: set
    has_body: bool
    body_schema: dict
    path_params: list
    query_params: list
    required_query: dict
    security: bool
    pattern: object = None
    calls: int = 0
    statuses: dict = field(default_factory=dict)
    case_ids: set = field(default_factory=set)

    @property
    def key(self):
        return f"{self.method} {self.path}"

    @property
    def positive(self):
        return any(200 <= s < 300 for s in self.statuses)

    @property
    def negative(self):
        return any(400 <= s < 500 for s in self.statuses)


def _sample(schema):
    types = schema.get("type")
    types = types if isinstance(types, list) else [types]
    return "true" if "boolean" in types else "1" if "integer" in types else "qa"


class Catalogue:
    def __init__(self, openapi):
        self.document = openapi
        self.schemas = openapi.get("components", {}).get("schemas", {})
        self.operations = []
        for path, item in openapi.get("paths", {}).items():
            for method in METHODS:
                op = item.get(method)
                if not op:
                    continue
                body = (op.get("requestBody") or {}).get("content", {})
                schema = next(iter(body.values()), {}).get("schema", {}) if body else {}
                regex = "^" + re.sub(r"\\\{[^}]+\\\}", "[^/]+", re.escape(path)) + "$"
                self.operations.append(Operation(
                    method.upper(), path, (op.get("tags") or ["(none)"])[0], op.get("operationId", ""), op.get("summary", ""),
                    {int(c) for c in op.get("responses", {}) if c.isdigit()}, bool(body), self.resolve(schema),
                    [p["name"] for p in op.get("parameters", []) if p.get("in") == "path"],
                    [p["name"] for p in op.get("parameters", []) if p.get("in") == "query"],
                    {p["name"]: _sample(self.resolve(p.get("schema", {}))) for p in op.get("parameters", [])
                     if p.get("in") == "query" and p.get("required")},
                    bool(op.get("security")), re.compile(regex)))
        # Literal segments win over parameters: /orders/import before /orders/{id}.
        self._ordered = sorted(self.operations, key=lambda o: (o.path.count("{"), -len(o.path)))

    def resolve(self, schema):
        if isinstance(schema, dict) and "$ref" in schema:
            return self.resolve(self.schemas.get(schema["$ref"].split("/")[-1], {}))
        return schema or {}

    def match(self, method, path):
        bare = path.split("?")[0]
        for op in self._ordered:
            if op.method == method and op.pattern.match(bare):
                return op
        return None

    def record(self, exchanges):
        unmatched = []
        for ex in exchanges:
            if ex.is_storage:
                continue
            op = self.match(ex.method, ex.path)
            if op is None:
                unmatched.append(ex)
                continue
            op.calls += 1
            op.statuses[ex.status] = op.statuses.get(ex.status, 0) + 1
            if ex.case_id:
                op.case_ids.add(ex.case_id)
        return unmatched

    def observed(self, exchanges):
        """Status codes seen per operation key, without changing the counters."""
        seen = {}
        for ex in exchanges:
            op = None if ex.is_storage else self.match(ex.method, ex.path)
            if op:
                seen.setdefault(op.key, set()).add(ex.status)
        return seen

    def required_string_fields(self, op):
        schema = op.body_schema
        props = schema.get("properties", {})
        result = []
        for name in schema.get("required", []):
            prop = self.resolve(props.get(name, {}))
            types = prop.get("type")
            types = types if isinstance(types, list) else [types]
            if "string" in types and "null" not in types and not prop.get("format"):
                result.append(name)
        return result
