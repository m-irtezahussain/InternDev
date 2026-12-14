# InternDev

Dockerized FastAPI backend and Next.js frontend. The database is expected to be a
hosted PostgreSQL instance configured through environment variables; Compose does not
start a local database container.

## Start locally

1. Copy `.env.example` to `.env` and replace the database and JWT placeholders.
2. Start both services:

   ```sh
   docker compose up --build --wait
   ```

3. Open the frontend at <http://localhost:3000>. The FastAPI docs are at
   <http://localhost:8000/docs> and its health endpoint is at
   <http://localhost:8000/health>.

Stop the stack with `docker compose down`. The named volume only contains frontend
development dependencies.

## Services

- `backend`: Python 3.13, FastAPI, Pydantic, JWT, bcrypt, SQLAlchemy, and Psycopg.
- `frontend`: Node.js 22 and Next.js 16.

The backend package list is in `backend/requirements.txt`. Authentication libraries
are installed and configured through environment variables; application-specific
register/login routes and database models can be added under `backend/app/`.

## Database migrations

The backend entrypoint runs `alembic upgrade head` before every Uvicorn server start.
If the hosted database is temporarily unavailable, it retries according to
`MIGRATION_MAX_RETRIES` and `MIGRATION_RETRY_SECONDS`. The API will not start when
migrations fail.

After adding SQLAlchemy models, import them from `backend/alembic/env.py` (directly or
through a models package), then create and apply a migration:

```sh
docker compose run --rm backend alembic revision --autogenerate -m "describe change"
docker compose run --rm backend alembic upgrade head
```
