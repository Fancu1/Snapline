import subprocess
import tempfile
import unittest
from pathlib import Path


class VerifyToolsIntegrationTests(unittest.TestCase):
    def test_lint_cli_passes_on_clean_dir(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            root = Path(tmpdir)
            (root / "clean.md").write_text("# Title\n", encoding="utf-8")
            result = subprocess.run(
                ["python3", "scripts/lint.py", str(root)],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)


if __name__ == "__main__":
    unittest.main()
