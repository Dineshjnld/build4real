"""Validate Postgres URLs and build a secret-safe libpq child environment."""
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit, urlunsplit

_TLS_MODES = {"require", "verify-ca", "verify-full"}


def tls_database_url(value):
    """Return a Postgres URL that requires TLS without logging its credentials."""
    if not isinstance(value, str) or not value or value != value.strip():
        raise ValueError("A Postgres connection URL is required.")
    try:
        parsed = urlsplit(value)
        port = parsed.port
        username = parsed.username
        password = parsed.password
    except ValueError as exc:
        raise ValueError("The Postgres connection URL is invalid.") from exc
    if (parsed.scheme not in ("postgres", "postgresql") or not parsed.hostname
            or not parsed.path.strip("/") or not username or not password
            or parsed.fragment or (port is not None and not 1 <= port <= 65535)):
        raise ValueError("The Postgres connection URL is invalid.")
    query = parse_qsl(parsed.query, keep_blank_values=True)
    modes = [v.lower() for k, v in query if k.lower() == "sslmode"]
    if len(modes) > 1 or (modes and modes[0] not in _TLS_MODES):
        raise ValueError("Postgres TLS must be enabled with sslmode=require, verify-ca, or verify-full.")
    if not modes:
        query.append(("sslmode", "require"))
    return urlunsplit((parsed.scheme, parsed.netloc, parsed.path, urlencode(query), ""))


def libpq_environment(value):
    """Translate a Postgres URL into libpq variables; the password never enters argv."""
    normalized = tls_database_url(value)
    parsed = urlsplit(normalized)
    params = {key.lower(): val for key, val in parse_qsl(parsed.query, keep_blank_values=True)}
    return {
        "PGHOST": parsed.hostname,
        "PGPORT": str(parsed.port or 5432),
        "PGUSER": unquote(parsed.username),
        "PGPASSWORD": unquote(parsed.password),
        "PGDATABASE": unquote(parsed.path.lstrip("/")),
        "PGSSLMODE": params["sslmode"],
        "PGCLIENTENCODING": "UTF8",
    }
