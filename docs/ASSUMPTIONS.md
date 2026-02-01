# Assumptions

Each assumption must include: Assumption, Reason, Impact, To confirm, Date.

## Assumption Log

### A-001
- Assumption: Target platform is Chrome/Chromium with Manifest V3 APIs.
- Reason: User asked for a Chrome extension and confirmed no Edge/Brave/Firefox support.
- Impact: Feature design uses MV3 service worker, chrome.* APIs, and MV3 permissions.
- To confirm: N/A (confirmed 2026-01-26).
- Date: 2026-01-26

### A-002
- Assumption: All capture and export processing is local; no backend services are used.
- Reason: Product is intended to be free and avoid ongoing server costs.
- Impact: Performance depends on client device; no cloud sync or sharing.
- To confirm: Whether any cloud upload, sharing, or team features are needed.
- Date: 2026-01-26

### A-003
- Assumption: Default export format is PNG with PDF export; JPEG is optional.
- Reason: User requires image support and accepts fit-to-width PDF sizing.
- Impact: UI defaults and acceptance criteria reference PNG as the default; PDF export uses fit-to-width.
- To confirm: Whether JPEG export is required in v1.
- Date: 2026-01-26

### A-004
- Assumption: Default file naming is <page-title>_<YYYYMMDD_HHMMSS> with safe characters.
- Reason: No naming scheme provided.
- Impact: File naming is deterministic for testing; users can change later via settings.
- To confirm: Desired naming rules or templates.
- Date: 2026-01-26

### A-005
- Assumption: Capture is user-initiated from the extension action; no scheduled or automated capture.
- Reason: Requirement only mentions manual long screenshot capture.
- Impact: No background timers or scheduling UI.
- To confirm: Whether automated or batch capture is required.
- Date: 2026-01-26

### A-006
- Assumption: A configurable scroll delay exists (default 200ms) to allow lazy-loaded content.
- Reason: Full-page capture often requires delays for lazy loading.
- Impact: Capture time includes delay per scroll step.
- To confirm: Desired default delay and whether auto-detection is needed.
- Date: 2026-01-26

### A-007
- Assumption: Python 3 is available in local and CI environments for tooling and tests.
- Reason: Avoid introducing external dependencies; repo stack is not defined yet.
- Impact: `make verify` relies on `python3`.
- To confirm: Preferred language/runtime for verification tooling.
- Date: 2026-01-26

### A-008
- Assumption: GitHub Actions is the standard CI for this repo.
- Reason: PRD allows GitHub Actions or repo standard; none specified.
- Impact: CI workflow added under `.github/workflows/verify.yml`.
- To confirm: Whether another CI system should be used.
- Date: 2026-01-26

### A-009
- Assumption: Repo-wide formatting rules (trim trailing whitespace, final newline) are acceptable.
- Reason: Minimal lint/format baseline needed without stack info.
- Impact: Lint/format scripts enforce whitespace rules across tracked text files.
- To confirm: Any exclusions or different formatting rules required.
- Date: 2026-01-26

### A-010
- Assumption: Extension source files live under the `extension/` directory.
- Reason: Repo has no existing extension layout; a dedicated load-unpacked root is required.
- Impact: Chrome loads the unpacked extension from `extension/`.
- To confirm: Whether a different directory structure is preferred.
- Date: 2026-01-26

### A-011
- Assumption: Settings are stored in `chrome.storage.local` as a JSON string under the `settings` key.
- Reason: PRD requires chrome.storage; local storage avoids sync dependencies and enables serialization tests.
- Impact: Settings do not sync across devices; read/write uses serialize/deserialize helpers.
- To confirm: Whether sync storage or raw object storage is required.
- Date: 2026-01-26

### A-012
- Assumption: `hideFixedElements` defaults to false in v1.
- Reason: PRD defines the flag but does not specify a default.
- Impact: Fixed headers are only hidden when users opt in via settings.
- To confirm: Preferred default behavior for fixed/sticky elements.
- Date: 2026-01-26

### A-013
- Assumption: Default PDF page size is US Letter (612x792 pt).
- Reason: PRD leaves page size open; pick a common default for v1.
- Impact: PDF export fits to Letter width and splits pages based on Letter height.
- To confirm: Whether A4 or custom page sizes are preferred.
- Date: 2026-01-26

### A-013
- Assumption: PDF export uses US Letter page size (612x792 pt) with fit-to-width scaling.
- Reason: PRD requires fit-to-width and page splitting but does not specify page size; user locale is US.
- Impact: Multi-page PDF splits are based on Letter dimensions.
- To confirm: Whether A4 or configurable page sizes are desired.
- Date: 2026-01-26

### A-014
- Assumption: Exports larger than 20,000 px in width or height are rejected with SIZE_LIMIT_EXCEEDED.
- Reason: PRD requires a clear error for large captures; NFR references 20,000 px as the performance threshold.
- Impact: Very large captures must be re-captured at smaller sizes to export.
- To confirm: The exact size limit and whether width/height/area thresholds should differ by format.
- Date: 2026-01-26
