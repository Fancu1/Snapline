import tempfile
import unittest
from pathlib import Path

from tools.verify_tools import format_text, lint_file, load_config


class VerifyToolsUnitTests(unittest.TestCase):
    def test_format_text_strips_trailing_whitespace(self) -> None:
        sample = "line one  \nline two\t\n"
        formatted = format_text(sample, ensure_final_newline=True)
        self.assertEqual(formatted, "line one\nline two\n")

    def test_lint_file_detects_trailing_whitespace(self) -> None:
        config = load_config()
        with tempfile.TemporaryDirectory() as tmpdir:
            path = Path(tmpdir) / "sample.txt"
            path.write_text("bad line  \n", encoding="utf-8")
            issues = lint_file(path, config)
            self.assertTrue(any("trailing whitespace" in issue for issue in issues))


if __name__ == "__main__":
    unittest.main()
