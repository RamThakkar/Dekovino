"""HTTP client for the API tests. Standard library only, so it runs anywhere Python 3.10+ runs."""
import http.client
import json
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field

# Keys whose values never go into the report.
SECRET_KEYS = {"password", "currentpassword", "newpassword", "accesstoken", "refreshtoken", "signature", "token"}


@dataclass
class Exchange:
    """One request and its response, kept as test evidence."""
    method: str
    url: str
    path: str
    actor: str
    request_body: object
    status: int
    response_body: object
    headers: dict
    elapsed_ms: float
    case_id: str = ""
    retries: int = 0
    is_storage: bool = False

    @property
    def json(self):
        return self.response_body

    def field(self, *keys, default=None):
        """Nested lookup that never raises: r.field("summary", "status")."""
        value = self.response_body
        for key in keys:
            if isinstance(value, dict) and key in value:
                value = value[key]
            elif isinstance(value, list) and isinstance(key, int) and -len(value) <= key < len(value):
                value = value[key]
            else:
                return default
        return value

    @property
    def items(self):
        body = self.response_body
        if isinstance(body, dict):
            return body.get("items", [])
        return body if isinstance(body, list) else []


def redact(value):
    if isinstance(value, dict):
        return {k: ("***" if k.lower() in SECRET_KEYS and v else redact(v)) for k, v in value.items()}
    if isinstance(value, list):
        return [redact(v) for v in value]
    return value


@dataclass
class HttpClient:
    base_url: str
    timeout_seconds: int = 60
    max_rate_limit_waits: int = 8
    exchanges: list = field(default_factory=list)

    def send(self, method, path=None, token=None, body=None, raw=None, headers=None, url=None, actor="anonymous",
             case_id="", wait_on_rate_limit=True, declared_length=None):
        """Sends a request and records it. Waits out 429s (the API's rate limits) unless told not to;
        the time recorded is the final attempt's, so waiting never counts as slowness.
        declared_length sends a Content-Length larger than raw (see _declared)."""
        full_url = url or self.base_url + path
        retries = 0
        while True:
            status, payload, response_headers, elapsed = (
                self._declared(method, full_url, token, raw, headers, declared_length) if declared_length
                else self._once(method, full_url, token, body, raw, headers))
            if status != 429 or not wait_on_rate_limit or retries >= self.max_rate_limit_waits:
                break
            retries += 1
            time.sleep(min(int(response_headers.get("retry-after", "10") or 10), 60))
        exchange = Exchange(
            method=method, url=full_url, path=path or _path_of(full_url, self.base_url), actor=actor,
            request_body=redact(body) if body is not None else (f"<{len(raw)} bytes>" if raw is not None else None),
            status=status, response_body=payload, headers=response_headers, elapsed_ms=elapsed,
            case_id=case_id, retries=retries, is_storage=url is not None)
        self.exchanges.append(exchange)
        return exchange

    def _once(self, method, full_url, token, body, raw, headers):
        data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
        request = urllib.request.Request(full_url, data=data, method=method)
        if body is not None:
            request.add_header("Content-Type", "application/json")
        if token:
            request.add_header("Authorization", "Bearer " + token)
        for key, value in (headers or {}).items():
            request.add_header(key, value)
        started = time.perf_counter()
        try:
            with urllib.request.urlopen(request, timeout=self.timeout_seconds) as response:
                status, content, response_headers = response.status, response.read(), response.headers
        except urllib.error.HTTPError as error:
            status, content, response_headers = error.code, error.read(), error.headers
        except (urllib.error.URLError, TimeoutError, ConnectionError) as error:
            return 0, f"<no response: {error}>", {}, (time.perf_counter() - started) * 1000
        return _result(status, content, response_headers, started)

    def _declared(self, method, full_url, token, raw, headers, declared_length):
        """Declares a body of declared_length bytes but sends only raw. A server that refuses the
        size from Content-Length answers at once; uploading the whole body instead races the
        server closing the connection, which the client sees as a reset rather than the 413."""
        parts = urllib.parse.urlsplit(full_url)
        connection_type = http.client.HTTPSConnection if parts.scheme == "https" else http.client.HTTPConnection
        connection = connection_type(parts.hostname, parts.port, timeout=self.timeout_seconds)
        started = time.perf_counter()
        try:
            connection.putrequest(method, parts.path + (f"?{parts.query}" if parts.query else ""))
            connection.putheader("Content-Length", str(declared_length))
            if token:
                connection.putheader("Authorization", "Bearer " + token)
            for key, value in (headers or {}).items():
                connection.putheader(key, value)
            connection.endheaders(raw or b"")
            response = connection.getresponse()
            return _result(response.status, response.read(), response.headers, started)
        except (OSError, http.client.HTTPException) as error:
            return 0, f"<no response: {error}>", {}, (time.perf_counter() - started) * 1000
        finally:
            connection.close()


def _result(status, content, response_headers, started):
    """Status, parsed body, lower-cased headers and elapsed milliseconds."""
    elapsed = (time.perf_counter() - started) * 1000
    text = content.decode("utf-8", "replace")
    content_type = (response_headers.get("Content-Type") or "").lower()
    payload = text
    if text and ("json" in content_type or text[:1] in "[{"):
        try:
            payload = json.loads(text)
        except ValueError:
            pass
    elif not text:
        payload = None
    if not ("json" in content_type or "text" in content_type) and content:
        payload = f"<{len(content)} bytes {content_type}{' %PDF' if content[:4] == b'%PDF' else ''}>"
    return status, payload, {k.lower(): v for k, v in response_headers.items()}, elapsed


def _path_of(full_url, base_url):
    path = full_url[len(base_url):] if full_url.startswith(base_url) else full_url
    return path or "/"
