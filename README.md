# Face Guardian

Self-hosted face-recognition attendance for a single organisation. Runs on one
spare laptop on your own network. Old phones and tablets become kiosks by
opening a URL — no app to install, no cloud account, no internet connection
required after setup.

> **Status: design stage.** The design is complete and committed; no
> implementation exists yet. See
> [the design spec](docs/superpowers/specs/2026-08-02-faceguardian-2-design.md).

## How it works

```
old phone          old tablet         admin laptop
(kiosk page)      (kiosk page)        (dashboard)
     └─────────────────┼───────────────────┘
                   office wifi
                       │  HTTPS (local CA)
              ┌────────┴─────────┐
              │  faceguardian    │
              │  · recognition   │  ← all matching happens here
              │  · liveness      │
              │  · attendance    │
              │  · sqlite (enc.) │
              └──────────────────┘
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

MIT
