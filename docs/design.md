# Face Guardian 2.0 — Design

**Date:** 2026-08-02
**Status:** Approved, pending implementation plan
**Licence:** MIT
**Repository:** public, open source

---

## 1. What this is

A self-hosted face-recognition attendance system for a single organisation. One
machine on the office network runs the server; old phones and tablets act as
kiosks by opening a URL in their browser. Staff clock in and out by looking at a
kiosk. An admin manages members and exports attendance from a web dashboard.

It runs entirely on the local network. No cloud service, no external account, no
internet connection required after installation.

### What it is not

Face Guardian 1.0 was an OAuth identity provider. 2.0 abandons that entirely.
There are no third-party client applications, no authorisation codes, no access
tokens, and no member logins. Dropping OAuth removes the majority of 1.0's
attack surface by deleting the feature rather than defending it.

---

## 2. Why 2.0 exists

Version 1.0 was audited in August 2026. The audit found that the system could
not have been made safe by patching:

- The server accepted a client-supplied `userId` and issued a login for it.
  Face matching ran in the browser, so identity was self-asserted.
- Every user's face template was served to anonymous visitors.
- Production row-level security was `USING (true)` on every table, so access
  tokens, profiles, and biometric templates were world-readable with a key that
  shipped in the JavaScript bundle. Anyone could also insert a face template
  against any existing account.

The root cause was a single architectural decision: **the client decided who the
user was, and the server believed it.** 2.0 inverts that. The audit findings are
retained as thesis evidence; see `docs/audit/` (added during implementation).

---

## 3. Architecture

```mermaid
flowchart TB
    phone["Old phone<br/>(kiosk page)"]
    tablet["Old tablet<br/>(kiosk page)"]
    laptop["Admin laptop<br/>(dashboard)"]

    subgraph server["faceguardian — single Node process"]
        direction TB
        tls["tls + local CA"]
        rec["recognition<br/><i>all ML runs here</i>"]
        chal["challenge"]
        match["matcher"]
        att["attendance"]
        api["admin api"]
        store["store"]
        crypto["crypto"]
        db[("SQLite<br/>(templates encrypted)")]
    end

    phone -->|"HTTPS (local CA)<br/>office wifi"| tls
    tablet -->|HTTPS| tls
    laptop -->|HTTPS| tls
    tls --> rec & chal & api
    rec --> match
    match --> crypto & store
    api --> att
    att --> store
    store --> db
```

A single Node process, started with one command. Kiosks hold no state, no
credentials, and no biometric data — a stolen kiosk leaks nothing.

### Modules

Each is independently testable with an explicit interface.

| Module | Responsibility | Depends on |
|---|---|---|
| `tls` | Generate local CA + server cert on first run; serve the trust-install page | — |
| `recognition` | Detect faces, extract landmarks and descriptors from a frame | face model |
| `challenge` | Issue random challenges; verify a landmark timeline satisfies one | — |
| `matcher` | Compare a descriptor against enrolled templates; apply threshold + margin | `crypto`, `store` |
| `enrollment` | Capture and validate multiple templates for a new member | `recognition`, `crypto`, `store` |
| `attendance` | IN/OUT state machine, debounce, unclosed-day flagging | `store` |
| `admin-api` | Member CRUD, log views, CSV export, kiosk management | all |
| `store` | SQLite access; the only module that touches the database | — |
| `crypto` | Key loading, AES-256-GCM encrypt/decrypt of templates | — |

### Stack

- **Server:** Node + TypeScript, Fastify, WebSocket for the scan session
- **Clients:** Vite + React — two small bundles, `kiosk/` and `admin/`
- **Database:** SQLite via `better-sqlite3`
- **Face model:** `@vladmandic/face-api` (maintained fork; the original
  `face-api.js@0.22` used by 1.0 is unmaintained and pinned to an old
  TensorFlow.js). Note: the same author has superseded it with
  [`@vladmandic/human`](https://github.com/vladmandic/human), which covers the
  same face detection/description use cases with newer models and roughly 2×
  the speed; face-api is only maintained for compatibility. Evaluate `human`
  first during implementation and fall back to `face-api` only if its
  descriptors prove less stable for matching.
- **Crypto:** `node:crypto` for AES-256-GCM; Argon2 for admin passwords

Fastify over Next.js: there is no server-rendering requirement, the dependency
tree is smaller and easier to audit in a public repository, and it packages
cleanly into a single `npx` command.

---

## 4. HTTPS on a local network

Browsers refuse camera access on plain `http://` origins. `getUserMedia`
requires a secure context, and the `localhost` exemption does not apply because
the kiosk is not the server. Every LAN-kiosk deployment must solve this.

**Approach:** the server generates its own certificate authority and server
certificate on first run. A plain HTTP port serves only a certificate-install
page and a redirect; everything else is HTTPS.

Per-kiosk setup, performed once:

1. Open `http://<server-ip>:8080/setup` on the kiosk
2. Tap "Install certificate"
3. On iOS only: Settings → General → About → Certificate Trust Settings → enable

After this the kiosk works indefinitely with no internet connection. The
trade-off is roughly a minute of setup per device, accepted in exchange for
zero external dependencies.

---

## 5. The scan flow

This is the security-critical path.

```mermaid
sequenceDiagram
    participant K as Kiosk (browser)
    participant S as Server

    K->>S: Open WebSocket
    S->>S: Create single-use session (short TTL, bound to connection)
    S->>K: Random challenge sequence (e.g. blink, then turn left)

    loop While session active
        K->>S: Downscaled JPEG frame — pixels only
        S->>S: Detect faces → reject unless exactly one
        S->>S: Landmarks → head pose + eye aspect ratio → append to timeline
    end

    S->>S: Verify timeline: one face throughout, no gaps,<br/>actions in demanded order within time bounds,<br/>descriptor stable across sequence
    S->>S: Compute final descriptor, match vs encrypted templates

    alt Distance below threshold AND margin over second-best
        S->>S: Record attendance event
        S->>K: Member name + direction (IN/OUT)
    else Otherwise
        S->>K: "Unsure, try again" / "Not recognised"
    end
```

1. Kiosk opens a WebSocket. Server creates a **single-use session** with a short
   TTL, bound to that connection.
2. **Server** selects a random challenge sequence — two actions drawn from a set
   of roughly five (blink, turn left, turn right, look up, look down) in random
   order — and sends it.
3. Kiosk streams downscaled JPEG frames. It sends **pixels only**, never a claim
   about identity or about whether a challenge succeeded.
4. For each frame the server: detects faces → rejects unless exactly one →
   extracts landmarks → derives head pose and eye-aspect-ratio → appends to the
   session timeline.
5. Server verifies the timeline:
   - exactly one face present throughout
   - no gap in face presence (no cut or substitution)
   - the demanded actions occurred **in the demanded order**, within time bounds
   - the descriptor remained stable across the whole sequence
6. Only after all checks pass does the server compute a final descriptor and
   match it against enrolled templates.
7. A match requires distance below threshold **and** a sufficient margin over
   the second-best candidate. Otherwise the result is "unsure, try again"
   rather than an arbitrary choice between two similar faces.
8. On success, record the attendance event and return the member's name and
   direction.

### Security properties

Each inverts a specific 1.0 failure:

| Property | 1.0 failure it closes |
|---|---|
| Kiosk sends pixels, never identity | C-1: client-asserted `userId` |
| Templates never leave the server | C-2: descriptors served to every browser |
| Challenge is server-chosen and server-verified | C-5 / weak liveness: replayable |
| Descriptor continuity across the sequence | Pass challenge live, swap to a photo for the match frame |

**No frame is ever written to disk.** Images exist in memory for the duration of
a scan and are discarded. There is nothing for a backup or a stolen disk to
leak.

### Stated limitation

A live deepfake — a real-time face swap that responds to prompts — defeats this
scheme. The design does not claim otherwise. Defending against it requires depth
or infrared sensing that the target hardware (old phones and tablets) does not
have. This limitation is documented in the README and the thesis rather than
concealed.

---

## 6. Data model

SQLite. Members are records, not accounts — they never log in. Only the admin
dashboard has authentication, which removes the entire member-auth surface that
1.0 was built on.

| Table | Columns (essential) |
|---|---|
| `members` | id, full_name, member_ref, is_active, created_at, updated_at |
| `face_templates` | id, member_id, ciphertext BLOB, iv, auth_tag, quality, created_at |
| `attendance_events` | id, member_id, kiosk_id, direction, occurred_at, confidence |
| `kiosks` | id, name, location, enroll_token, last_seen_at |
| `admins` | id, username, password_hash, created_at |
| `audit_log` | id, actor, action, target_type, target_id, occurred_at |

Multiple templates per member improve matching across lighting and angle.

`audit_log` records the sensitive operations — enrolment, deletion, and export —
so that misuse of the admin dashboard is traceable.

### Biometric protection at rest

Descriptors are encrypted with AES-256-GCM before insertion. The key is supplied
by the operator through an environment variable or a key file and is **never
stored in the database**.

- Stolen `.db` file → useless
- Leaked backup → useless
- Compromised running host → exposed, because the key is in memory

That last row is a real limitation and is documented as such. This defends
against disk and backup theft, not against a rooted live server.

### Attendance rules

```mermaid
stateDiagram-v2
    [*] --> Out: start of working day
    Out --> In: scan → IN event
    In --> In: repeat scan within debounce window<br/>("already clocked in at 08:02", no event)
    In --> Out: scan → OUT event
    In --> Unclosed: end of day with no OUT
    Unclosed --> [*]: flagged for admin correction<br/>(never auto-closed)
```

- First scan of the day is IN; subsequent scans alternate.
- A repeat scan within a short debounce window returns "already clocked in at
  08:02" instead of creating a duplicate event.
- An IN with no matching OUT by end of day is flagged `unclosed` for admin
  correction. It is **never auto-closed** — inventing an end time would
  fabricate hours the person may not have worked.
- The working day boundary and timezone are configurable.

---

## 7. Error handling

- No face, multiple faces, or poor lighting → specific guidance on the kiosk.
- Unrecognised face → "Not recognised", which deliberately does not reveal
  whether the person is enrolled.
- Challenge failure or timeout → retry, rate-limited per kiosk to blunt
  automated attempts.
- Server faults → structured logs server-side, generic message to the kiosk. No
  internal error text is returned to a client.

No error path reveals whether a given identity exists in the system.

---

## 8. Testing

Target 80% coverage, measured across the whole codebase rather than a
hand-picked subset. (1.0 reported 95% while excluding roughly seven-eighths of
its source files from the coverage configuration.)

- **Unit:** challenge verification against fabricated landmark timelines;
  IN/OUT state machine including debounce and unclosed days; crypto round-trip;
  threshold and margin logic.
- **Integration:** enrol → match → record attendance, against a temporary
  SQLite database.
- **Anti-spoofing regression — the test that matters:** replay a previously
  recorded landmark timeline against a freshly issued random challenge and
  assert that it fails. This expresses the core security property as an
  executable test.
- **E2E:** Playwright driving the kiosk page with Chrome's fake camera device
  (`--use-fake-device-for-media-capture`) fed a `.y4m` clip.

---

## 9. Calibration

No performance or accuracy figures appear in this document because none have
been measured. The following must be determined empirically during
implementation and recorded in the thesis evaluation chapter:

- Match distance threshold (starting point ~0.45–0.5, to be tuned — the
  face-api default of 0.6 is too loose for authentication)
- Required margin over the second-best candidate
- Frame rate and resolution for streaming
- Challenge time bounds
- Attendance debounce window (section 6 leaves this deliberately unfixed)
- Frames per second the server sustains, and concurrent kiosks supported, on
  representative hardware

---

## 10. Out of scope

Removed deliberately, and not to be reintroduced without revisiting this design:

- OAuth provider and third-party application integration
- Member accounts, passwords, and email verification
- Cloud sync and multi-site deployment
- Native mobile applications
- Door hardware and relay control
- Live deepfake resistance (documented limitation, section 5)

---

## 11. Data handling and migration

**No data is imported from 1.0.** The existing 14 member records and face
templates are treated as compromised: they were world-readable in production,
consent for reuse is unclear, and they were produced by a different model
version. Everyone re-enrols.

The 1.0 database dump contains real names, email addresses, authentication
records, and biometric templates. It **must never** enter a git working tree,
public or private. The repository will carry an explicit `.gitignore` rule and a
pre-commit guard against database dumps and archives. The dump is retained
outside the repository as private evidence for the thesis audit chapter.

### Decommissioning 1.0

In this order:

1. Delete or pause the Supabase project. This is what actually ends the
   exposure.
2. Archive the GitHub repository. Archiving alone changes nothing — the code is
   already public and may have been cloned.
3. Notify the 14 enrolled people. Face templates cannot be rotated.

---

## 12. Open questions

None blocking. Calibration values (section 9) are resolved by measurement during
implementation, not by further design work.
