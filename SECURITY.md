# Security Policy

Face Guardian handles biometric data, so security reports are taken seriously
and handled with priority.

## Supported versions

The project is at the design stage; there is no released code yet. Reports
against the **design** (the scan flow, challenge scheme, crypto choices, or
data model in [docs/design.md](docs/design.md)) are welcome now and are treated
the same as code vulnerabilities.

## Reporting a vulnerability

Please do **not** open a public issue for security problems.

- Use [GitHub private vulnerability reporting](https://github.com/cyruspastelero/faceguardian/security/advisories/new)
  ("Report a vulnerability" on the repository's Security tab), or
- Email **cyrus@pastelero.ph** with `[faceguardian security]` in the subject.

Include what you found, how to reproduce or exploit it, and what impact you
believe it has. You can expect an acknowledgement within a few days.

## Scope notes

Some weaknesses are **documented limitations**, not vulnerabilities — see the
README and design spec:

- Live deepfake attacks (real-time face swap responding to prompts).
- Key exposure on a compromised **running** server (encryption at rest defends
  against stolen disks and backups, not a rooted live host).

Reports that meaningfully reduce the cost of these attacks, or find gaps
*outside* the documented limitations, are absolutely in scope.
