PYTHON ?= python3

.PHONY: verify lint format format-check test typecheck

verify: lint format-check test typecheck
	@echo "Verify complete."

lint:
	$(PYTHON) scripts/lint.py

format:
	$(PYTHON) scripts/format.py

format-check:
	$(PYTHON) scripts/format.py --check

test:
	$(PYTHON) -m unittest discover -s tests

typecheck:
	$(PYTHON) scripts/typecheck.py
