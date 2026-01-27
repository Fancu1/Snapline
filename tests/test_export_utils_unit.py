import unittest

from tools.export_utils import (
    build_file_name,
    build_pdf_page_plan,
    sanitize_filename_segment,
)


class ExportUtilsUnitTests(unittest.TestCase):
    def test_build_file_name_title_template(self) -> None:
        name = build_file_name(
            "My Page",
            "https://example.com/path",
            "title_timestamp",
            "png",
            "20260126_103045",
        )
        self.assertEqual(name, "My_Page_20260126_103045.png")

    def test_build_file_name_fallback_to_host(self) -> None:
        name = build_file_name(
            "",
            "https://example.com/path",
            "title_timestamp",
            "pdf",
            "20260126_103045",
        )
        self.assertEqual(name, "example.com_20260126_103045.pdf")

    def test_sanitize_filename_segment(self) -> None:
        cleaned = sanitize_filename_segment("Report: Q1/2026")
        self.assertEqual(cleaned, "Report_Q1_2026")

    def test_build_pdf_page_plan_splits(self) -> None:
        plan = build_pdf_page_plan(1000, 2500, 500, 700)
        self.assertAlmostEqual(plan["scale"], 0.5)
        self.assertEqual(len(plan["pages"]), 2)
        self.assertEqual(plan["pages"][0]["start_px"], 0)
        self.assertEqual(plan["pages"][0]["height_px"], 1400)
        self.assertEqual(plan["pages"][1]["start_px"], 1400)
        self.assertEqual(plan["pages"][1]["height_px"], 1100)

    def test_build_pdf_page_plan_invalid(self) -> None:
        plan = build_pdf_page_plan(0, 100, 500, 700)
        self.assertEqual(plan["pages"], [])


if __name__ == "__main__":
    unittest.main()
