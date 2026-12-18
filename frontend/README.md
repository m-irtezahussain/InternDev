# internDev frontend

Use Node 22.13 or newer (the Docker image already uses Node 22).

```bash
npm ci
npm run dev
```

Pages: `/`, `/signup`, `/login`, and protected `/projects`. The landing workspace is illustrative sample content.

Authentication is proxied through Next.js route handlers. Set server-only `API_URL` to the FastAPI origin; it defaults to `http://localhost:8000`. Docker Compose uses `http://backend:8000`. Tokens are stored in HTTP-only cookies. Successful login redirects to `/projects`. The server validates access tokens through `/auth/me`, rotates refresh tokens on expiry, and clears expired sessions. The workspace supports paginated project creation, editing, deletion, and logout. Project ownership is enforced by the backend. Refresh requests within one server process are coalesced; deploying multiple frontend replicas requires shared coordination or sticky sessions for concurrent refresh requests.

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

The development and production scripts use webpack because the installed Next.js Turbopack worker fails to load a Tailwind dependency in this environment.

Docker Compose runs `frontend-dependencies` before the frontend. It installs the lockfile into the shared dependency volume and assigns it to UID 1000, including when the volume predates new dependencies. After changing dependencies, run `docker compose up --build -d`; no volume deletion is needed.

Origin validation uses the public `Host` header for direct Docker access. Behind an HTTPS/reverse proxy, set server-only `APP_ORIGIN` to the exact public origin (for example `https://interndev.example`). Forwarded host headers are not used as an origin allowlist.
