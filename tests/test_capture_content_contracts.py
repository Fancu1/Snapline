import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]


class CaptureContentContractsTests(unittest.TestCase):
    def test_wait_for_scroll_measures_after_delay(self) -> None:
        script = (REPO_ROOT / "extension" / "content" / "capture_content.js").read_text(
            encoding="utf-8"
        )
        self.assertIn("const finalScrollY", script)
        self.assertIn("const finalHeight", script)
        self.assertIn("scrollY: finalScrollY", script)
        self.assertIn("totalHeight: finalHeight", script)


if __name__ == "__main__":
    unittest.main()
