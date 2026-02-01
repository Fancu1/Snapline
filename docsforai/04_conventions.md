# Conventions

## Verification

- Primary entrypoint: `make verify`
- Individual targets:
  - `make lint`
  - `make format-check`
  - `make format`
  - `make test`
  - `make typecheck`

## Tooling Notes

- Lint/format are implemented with local Python scripts and `tools/lint_config.json`.
- Tests run via Python's built-in `unittest` discovery.
