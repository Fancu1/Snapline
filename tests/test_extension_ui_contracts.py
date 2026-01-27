import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]


class ExtensionUIContractsTests(unittest.TestCase):
    def test_popup_has_capture_button_and_format(self) -> None:
        html = (REPO_ROOT / "extension" / "popup" / "popup.html").read_text(
            encoding="utf-8"
        )
        self.assertIn("id=\"captureBtn\"", html)
        self.assertIn("id=\"downloadBtn\"", html)
        self.assertIn("id=\"copyBtn\"", html)
        self.assertIn("id=\"captureSize\"", html)
        self.assertIn("id=\"previewWrap\"", html)
        self.assertIn("id=\"format\"", html)
        self.assertIn("id=\"progress\"", html)

    def test_options_has_settings_fields(self) -> None:
        html = (REPO_ROOT / "extension" / "options" / "options.html").read_text(
            encoding="utf-8"
        )
        self.assertIn("id=\"format\"", html)
        self.assertIn("id=\"scrollDelayMs\"", html)
        self.assertIn("id=\"fileNameTemplate\"", html)
        self.assertIn("id=\"hideFixedElements\"", html)

    def test_popup_error_messages_present(self) -> None:
        script = (REPO_ROOT / "extension" / "popup" / "popup.js").read_text(
            encoding="utf-8"
        )
        self.assertIn("No active tab available", script)
        self.assertIn("Cannot capture this page", script)

    def test_capture_request_message_wired(self) -> None:
        popup_script = (REPO_ROOT / "extension" / "popup" / "popup.js").read_text(
            encoding="utf-8"
        )
        worker_script = (
            REPO_ROOT / "extension" / "background" / "service_worker.js"
        ).read_text(encoding="utf-8")
        self.assertIn("CAPTURE_REQUEST", popup_script)
        self.assertIn("CAPTURE_REQUEST", worker_script)

    def test_offscreen_message_contracts(self) -> None:
        script = (REPO_ROOT / "extension" / "offscreen" / "offscreen.js").read_text(
            encoding="utf-8"
        )
        self.assertIn("OFFSCREEN_DOWNLOAD", script)
        self.assertIn("OFFSCREEN_STORE_CAPTURE", script)
        self.assertIn("OFFSCREEN_FETCH_CAPTURE", script)
        self.assertIn("OFFSCREEN_DOWNLOAD_CAPTURE", script)
        self.assertIn("OFFSCREEN_RELEASE_CAPTURE", script)


if __name__ == "__main__":
    unittest.main()
