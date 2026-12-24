# interndev encryption design

## Promise
Content stored by interndev (names, notes, credentials, descriptions, files)
is encrypted on the user's device before it is sent. Someone with database
or backend access cannot decrypt it.

## Not covered
- A compromised or unlocked device.
- A malicious operator who changes the JavaScript we serve. Mitigated by a
  strict CSP and no third-party scripts. A signed desktop client is the
  stronger fix.
- Metadata: email, account name, item ids and owners, project links,
  timestamps, ciphertext sizes.
- Weak master passwords. A database leak allows offline guessing, slowed by Argon2id.
- Lost master password AND lost recovery key = data is unrecoverable.

## Primitives (libsodium)
| Purpose                 | Primitive                                            |
|-------------------------|------------------------------------------------------|
| Password -> master key  | Argon2id (crypto_pwhash), 16-byte random salt        |
| Master key -> subkeys   | crypto_kdf, separate contexts for "auth" and "wrap"  |
| Encryption              | XChaCha20-Poly1305 AEAD, random 24-byte nonce        |
| Vault / recovery keys   | 32 random bytes                                      |

## Key hierarchy
master password -> Argon2id -> master key
  master key -> "auth" subkey -> sent to server (server bcrypts it again)
  master key -> "wrap" subkey -> wraps the vault key
vault key (random, created in the browser at signup)
  wrapped by the "wrap" subkey        -> stored on server
  wrapped by the recovery key         -> stored on server
  encrypts every item payload

## Formats (all base64url, no padding on the wire)
- wrapped key: nonce (24) || ciphertext (32 + 16 tag)
- item payload: version (1 byte) || nonce (24) || ciphertext
- Wrapping uses fixed AAD labels, items use AAD bound to item type and id.

## Rules for every module
1. Server-visible only if the server needs it (ids, owner, project link,
   timestamps, filterable flags). Everything else goes in the encrypted payload.
2. One `payload` column plus a version field per item table.
3. Crypto runs only in browser client components. Never in Next.js server
   code, never logged.
4. Keys live in memory only.
5. The server never decodes key material. It validates length and charset only.
## Version 1 implementation and rollout
- Argon2id 1.3 uses opslimit 2 and memlimit 67,108,864 bytes. `vault_version=1`
  fixes these parameters; changing them requires a versioned migration.
- KDF contexts are the eight-byte strings `AUTHKEY1`, `WRAPKEY1`, and
  `RECVAUTH`, with subkey ids 1, 2, and 1 respectively. The recovery-auth
  subkey authenticates account recovery and is bcrypt-hashed by the server;
  the raw recovery key never leaves the device. Recovery rotates that credential.
- Wrapping AAD is `interndev:v1:wrap:password` or
  `interndev:v1:wrap:recovery`. Item AAD is
  `interndev:item:1:<owner id>:<projects|notes|credentials>:<crypto_id>`.
- Existing integer ids stay unchanged. A separate immutable UUID `crypto_id`
  makes AAD available before a new record is created. Revision checks reject
  concurrent stale saves; retries reuse the same note identity.
- Legacy sign-in is an explicit checkbox, never an automatic downgrade based
  solely on server metadata. It sends only the OLD login password. The user
  then chooses a DIFFERENT master password, which is never sent to the server.
- Existing accounts and fields remain intact after the schema migration.
  `/vault/legacy` is a temporary, authenticated, owner-scoped export used by the
  browser. Each successfully encrypted row atomically clears its plaintext fields.
  Interrupted work resumes by selecting rows with no encrypted payload.
- Transitional legacy columns remain nullable so users who have not signed in
  do not lose their data. They are not exposed by normal item APIs. A future
  schema release can remove them after every user has migrated. There are no
  new plaintext item writes, and one payload/version pair is used for each
  encrypted item.
- Until a user completes migration, that user's old records are still plaintext.
  Old backups, replicas, logs and PostgreSQL history may also contain plaintext.
  Operators must apply their backup/log retention policy separately; this release
  neither deletes backups nor claims to erase historical database pages.
- Keys are held only in tab memory, cleared on Lock or successful Logout. Reload
  requires an unlock; another device/tab requires its own unlock. Lock/logout is
  broadcast without keys. JavaScript memory clearing is best-effort and does not
  protect compromised devices, extensions, or a malicious code-serving operator.
- Recovery rewraps the SAME vault key, preserving existing items. Forgotten master
  password without a recovery key cannot be reset to recover encrypted content.
- The implemented item modules are projects, notes and credentials. New modules (including
  files) must use the same encrypted payload boundary before
  they can store user content. Server-side plaintext search/RAG is not available.
- Production CSP uses per-request nonces, self-hosted scripts, no third-party
  scripts, and `wasm-unsafe-eval` for libsodium. Development alone allows
  `unsafe-eval` and WebSockets for Next.js tooling. Tiptap requires inline styles.
  CSP reduces injection exposure; it cannot stop an operator replacing trusted code.
- Deploy over HTTPS. This integration uses established libsodium APIs; an independent
  security review of authentication, recovery and migration is required before
  advertising a production zero-knowledge guarantee or storing real credentials.

## Credentials
- Credential name, platform, username, secret, URL and notes use the `credentials` AAD context.
  Only owner, project association, revision and timestamps remain visible to the server.
- Reveal/copy is an explicit browser action. The reveal endpoint records a client-reported
  timestamp; it does not decrypt content or prove that a secret was viewed.
- Secrets are masked by default and remasked after 30 seconds or when the window loses
  focus. Copy writes to the system clipboard; clipboard history is outside vault control.
