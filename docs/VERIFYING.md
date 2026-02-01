# Local Verification

## Quick start

- Run all checks:
  - `make verify`

## Individual checks

- Lint: `make lint`
- Format check: `make format-check`
- Apply formatting: `make format`
- Tests: `make test`
- Typecheck (N/A but defined): `make typecheck`

## Failure reproduction

1) Run the failing target shown in the output, e.g. `make lint` or `make test`.
2) Follow the printed error details and file paths.
3) Re-run `make verify` after fixing issues to confirm a clean pass.
