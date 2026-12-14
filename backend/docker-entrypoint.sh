#!/bin/sh
set -eu

if [ "${1:-}" = "uvicorn" ]; then
    max_retries="${MIGRATION_MAX_RETRIES:-10}"
    retry_seconds="${MIGRATION_RETRY_SECONDS:-3}"
    attempt=1

    until alembic upgrade head; do
        if [ "$attempt" -ge "$max_retries" ]; then
            echo "Alembic migrations failed after ${attempt} attempts; server will not start." >&2
            exit 1
        fi

        echo "Alembic migration attempt ${attempt} failed; retrying in ${retry_seconds}s." >&2
        attempt=$((attempt + 1))
        sleep "$retry_seconds"
    done
fi

exec "$@"
