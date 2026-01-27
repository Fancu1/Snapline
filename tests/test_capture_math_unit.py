import unittest

from tools.capture_math import (
    build_scroll_plan,
    calculate_canvas_height,
    calculate_offsets,
)


class CaptureMathUnitTests(unittest.TestCase):
    def test_scroll_plan_includes_top_and_bottom(self) -> None:
        plan = build_scroll_plan(2500, 1000)
        self.assertEqual(plan[0], 0)
        self.assertEqual(plan[-1], 1500)

    def test_scroll_plan_no_gaps(self) -> None:
        plan = build_scroll_plan(2300, 1000)
        self.assertEqual(plan, [0, 1000, 1300])

    def test_offsets_scaled_by_device_pixel_ratio(self) -> None:
        offsets = calculate_offsets([0, 100, 200], 2)
        self.assertEqual(offsets, [0, 200, 400])

    def test_canvas_height_covers_full_page(self) -> None:
        positions = [0, 1000, 1300]
        height = calculate_canvas_height(2300, 1000, positions, 2)
        self.assertEqual(height, 4600)

    def test_invalid_inputs_return_empty(self) -> None:
        self.assertEqual(build_scroll_plan(-1, 500), [])
        self.assertEqual(calculate_offsets([0], "bad"), [])
        self.assertEqual(calculate_canvas_height(0, 0, [], 1), 0)


if __name__ == "__main__":
    unittest.main()
