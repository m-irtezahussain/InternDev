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


Notes now open in dedicated `/notes/new` and `/notes/[id]` editors. Tiptap supports bold, italic, underline, strike, headings, font sizes, theme-aware text colors, lists/checklists, quotes, code blocks, links, undo/redo, and clear formatting. Desktop editors include a notes rail; narrower screens use a back-to-list link.

Autosave starts after an 800 ms pause, serializes writes, and retries on request. `Cmd/Ctrl+S` and Save now flush pending changes. Empty new pages do not create a note. Link navigation and tab close/reload warn about unsaved changes. Failed sessions leave the draft open; sign in in another tab, then retry. A draft exists in memory until saved and is not a persistent offline copy.

Migration `d032a9c74b18` adds `content_format` with default `plain`, preserving existing content. Legacy notes convert to structured JSON only after an edit. Rich documents allow up to 200,000 serialized characters, with bounded/allowlisted nodes, marks, links, sizes and colors; plain text keeps the 50,000-character limit. Run `docker compose exec backend alembic upgrade head` on other deployments before using this editor.

## Browser-encrypted vaults
Run `docker compose exec backend alembic upgrade head` when deploying. New accounts
use a master password and a user-held recovery key. Existing users select **old-account
login**, sign in with the old password, choose a **different** master password, save
the recovery key, and allow the browser to migrate projects and notes. Migration can
be retried after interruption. No account content is deleted automatically.

Reload locks the vault. Keys are not stored in cookies, localStorage, IndexedDB, or
sessionStorage. Normal item APIs accept and return only ciphertext and metadata;
plaintext validation and Tiptap rendering run on the device. Recovery is available
at `/recover` and preserves the same vault key. It issues a new recovery key.

Existing plaintext is protected only after that user's migration. Retire old backups
and logs separately under your retention policy. See `ENCRYPTION.md` for the threat
model, exact versioned formats, and rollout limitations. Only projects and notes are
currently implemented; future credential/file modules must reuse this boundary.
