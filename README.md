# Face Guardian

[![Licence: MIT](https://img.shields.io/badge/licence-MIT-green.svg)](LICENSE)
[![Status: design stage](https://img.shields.io/badge/status-design%20stage-orange.svg)](docs/design.md)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

Self-hosted face-recognition attendance for a single organisation. Runs on one
spare laptop on your own network. Old phones and tablets become kiosks by
opening a URL — no app to install, no cloud account, no internet connection
required after setup.

> **Status: design stage.** The design is complete and committed; no
> implementation exists yet. See [the design spec](docs/design.md) and the
> [roadmap](#roadmap) below.

## How it works

```mermaid
---
config:
  look: handDrawn
  theme: neutral
---
flowchart TB
    phone["📱 Old phone<br/>kiosk page"]
    tablet["📱 Old tablet<br/>kiosk page"]
    admin["💻 Admin laptop<br/>dashboard"]

    subgraph wifi["Office wifi — HTTPS via local CA"]
        direction TB
        server["<b>faceguardian server</b><br/>one Node process"]
    end

    subgraph inside["Everything sensitive stays here"]
        direction TB
        rec["Recognition<br/><i>all matching happens server-side</i>"]
        liv["Liveness<br/><i>server-chosen challenges</i>"]
        att["Attendance<br/>IN/OUT state machine"]
        db[("SQLite<br/>templates encrypted at rest")]
    end

    phone -->|"pixels only"| server
    tablet -->|"pixels only"| server
    admin -->|"authenticated admin API"| server
    server --> rec
    server --> liv
    server --> att
    rec --> db
    att --> db
```

Staff look at a kiosk and are clocked in or out. An admin enrols members and
exports attendance from a web dashboard.

## Design principles

**Kiosks send pixels, never identity.** All face matching runs on the server. A
kiosk cannot assert who it thinks it is looking at, so a tampered kiosk cannot
log anyone in.

**Face templates never leave the server**, and are encrypted at rest with a key
held outside the database. A stolen database file or backup yields nothing
usable.

**No image is ever written to disk.** Frames are processed in memory and
discarded.

**Liveness is verified server-side.** The server picks a random challenge
sequence per attempt and verifies it from the frames themselves, so a photo or
a recording cannot satisfy a prompt it could not predict.

## Limitations

Stated plainly rather than concealed:

- A **live deepfake** — a real-time face swap that responds to prompts — defeats
  the liveness check. Resisting it needs depth or infrared sensing that old
  phones and tablets do not have.
- Encryption at rest protects against a stolen disk or leaked backup. It does
  **not** protect against a compromised running server, where the key is in
  memory.
- Face recognition is probabilistic. The system reports "unsure, try again"
  rather than guessing between similar faces, but no threshold is perfect.

## Roadmap

- [x] Security audit of version 1.0
- [x] 2.0 design ([docs/design.md](docs/design.md))
- [ ] Core server: store, crypto, recognition, challenge, matcher modules
- [ ] Kiosk client and scan flow
- [ ] Admin dashboard: enrolment, logs, CSV export
- [ ] Local CA + per-device HTTPS setup flow
- [ ] Anti-spoofing regression suite and E2E tests
- [ ] Calibration on representative hardware, then a first tagged release

## Contributing

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) for how to
propose changes while the project is still in the design stage, and the
[design spec](docs/design.md) for the architecture any change must respect.

Found a security problem? Please follow [SECURITY.md](SECURITY.md) instead of
opening a public issue.

## History

Version 1.0 was an OAuth identity provider. A security audit in August 2026
found that face matching ran in the browser and the server accepted the
resulting identity claim, that every user's face template was served to
anonymous visitors, and that production row-level security was permissive on
every table.

The root cause was architectural: the client decided who the user was, and the
server believed it. Version 2.0 is a rewrite that inverts that trust boundary
and drops the OAuth provider entirely rather than trying to defend it.

## Licence

[MIT](LICENSE)
