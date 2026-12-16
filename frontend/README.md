# internDev frontend

Use Node 22.13 or newer (the Docker image already uses Node 22).

```bash
npm ci
npm run dev
```

Pages: `/`, `/signup`, and `/login`. The landing workspace is illustrative sample content.

Authentication is proxied through Next.js route handlers. Set server-only `API_URL` to the FastAPI origin; it defaults to `http://localhost:8000`. Docker Compose uses `http://backend:8000`. Tokens are stored in HTTP-only cookies. Successful login displays a confirmation; workspace tools, session refresh, and logout UI are future work.

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

The development and production scripts use webpack because the installed Next.js Turbopack worker fails to load a Tailwind dependency in this environment.

Docker Compose runs `frontend-dependencies` before the frontend. It installs the lockfile into the shared dependency volume and assigns it to UID 1000, including when the volume predates new dependencies. After changing dependencies, run `docker compose up --build -d`; no volume deletion is needed.
