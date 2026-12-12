# 0004 — Compare linter compiler language versions

- **Status:** Accepted
- **Date:** 2026-12-12

## Context

The compiler embedded in golangci-lint defines which Go language versions it
can analyze. The linter release for a supported language version can be built
with an earlier patch than the application uses. For example, golangci-lint
2.16.0 embeds Go 1.27.4, which supports the same language version as Go 1.27.5.

## Decision

`make lint-version-check` requires the exact golangci-lint release from
`mise.toml` and reads the embedded compiler release from that binary's Go
build information. It compares numeric `major.minor` against the language
version in `go.mod`; an older language version or missing, malformed, or
non-release metadata fails the gate.

## Consequences

Same-language compiler patches are interchangeable for this check only. The
application and vulnerability scanner still use the exact Go release pinned
in `go.mod`. mise still installs the exact tool pins and validates checksums
from `mise.lock`.

## Alternatives considered

- **Compare the full compiler release:** rejects a linter that supports the
  target language because it embeds an earlier patch.
- **Check only the linter release:** cannot detect a binary built with an
  older or unknown compiler.

## References

- Shapes: [Build, test and release](../design/overview.md#build-test-and-release)
- Builds on: [ADR-0003](0003-verify-gate-risk-paths-and-corrections.md) and
  [core ADR-0043](../org-adrs.md)
