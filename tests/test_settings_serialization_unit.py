import unittest

from tools.settings_serialization import (
    DEFAULT_SETTINGS,
    deserialize_settings,
    normalize_settings,
    serialize_settings,
)


class SettingsSerializationUnitTests(unittest.TestCase):
    def test_defaults_on_empty(self) -> None:
        self.assertEqual(deserialize_settings(None), DEFAULT_SETTINGS)
        self.assertEqual(deserialize_settings(""), DEFAULT_SETTINGS)

    def test_normalize_invalid_values(self) -> None:
        raw = {
            "format": "bmp",
            "jpegQuality": -1,
            "scrollDelayMs": -5,
            "fileNameTemplate": "bad",
            "hideFixedElements": "nope",
        }
        self.assertEqual(normalize_settings(raw), DEFAULT_SETTINGS)

    def test_roundtrip_serialization(self) -> None:
        raw = {
            "format": "pdf",
            "jpegQuality": 80,
            "scrollDelayMs": 350,
            "fileNameTemplate": "url_timestamp",
            "hideFixedElements": True,
        }
        serialized = serialize_settings(raw)
        self.assertEqual(deserialize_settings(serialized), raw)


if __name__ == "__main__":
    unittest.main()
