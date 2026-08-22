# Contributing to Face Guardian

Thanks for your interest in contributing. The project is currently at the
**design stage** — the architecture is settled and documented, but no
implementation exists yet. That shapes what kinds of contribution are useful
right now.

## Ground rules

- Read the [design spec](docs/design.md) first. It is the contract every change
  must respect — in particular the trust boundary: **kiosks send pixels, never
  identity**, and all matching, liveness, and identity decisions happen on the
  server.
- Anything listed in [§10 Out of scope](docs/design.md#10-out-of-scope) (OAuth,
  member accounts, cloud sync, native apps, door hardware) will not be accepted
  without a design revision first. Open an issue to discuss before writing code.
- Be kind. The [Code of Conduct](CODE_OF_CONDUCT.md) applies everywhere in the
  project.

## What helps right now

- **Design review.** Holes in the scan flow, the challenge scheme, the data
  model, or the local-CA HTTPS approach. Open an issue that describes the
  attack or failure, not just the fix.
- **Prior art.** Pointers to existing implementations of server-side liveness
  verification, LAN HTTPS setup flows, or landmark-based challenge checking.
- **Implementation**, once it begins — watch the roadmap in the README.

## Security issues

Do **not** open a public issue for a vulnerability. Follow
[SECURITY.md](SECURITY.md).

## Development workflow (once implementation starts)

- **Tests first.** New behaviour arrives with tests; the target is 80% coverage
  measured across the whole codebase, with no files excluded from the coverage
  configuration.
- **The anti-spoofing regression suite is load-bearing.** Any change to the
  challenge or matching path must keep the replay tests passing: a recorded
  landmark timeline must never satisfy a freshly issued challenge.
- **Never commit data.** No database files, dumps, captured frames, keys, or
  certificates — the `.gitignore` guards these, and PRs that weaken those rules
  will be declined. Biometric data cannot be rotated once leaked.

## Commits and pull requests

- Conventional commits: `feat|fix|refactor|docs|test|chore|perf|ci: <description>`.
- One logical change per PR.
- The PR description explains **why**; the diff already shows what.

## Licence

By contributing you agree that your contributions are licensed under the
[MIT Licence](LICENSE).
