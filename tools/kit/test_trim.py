import os
import tempfile
import unittest
import numpy as np
from PIL import Image
from tools.kit import trim


class TestTrimAtlas(unittest.TestCase):
    def test_14_canonical_slots_sum_1024(self):
        expected = [
            "coping", "slab_band", "sill", "tile_45x95", "tile_45x145",
            "mosaic_25", "brick_red", "brick_grey", "render", "corrugated",
            "shutter", "sign_band", "bars_011", "details",
        ]
        self.assertEqual([s[0] for s in trim.SLOTS], expected)
        self.assertEqual(sum(s[1] for s in trim.SLOTS), 1024)

    def test_generate_and_normal_unit_length(self):
        with tempfile.TemporaryDirectory() as td:
            m = trim.generate_trim_atlas(td, write_png=True)
            self.assertEqual(m["slot_count"], 14)
            self.assertEqual(m["size"], 1024)
            with Image.open(os.path.join(td, "trim_c.png")) as c_im, Image.open(os.path.join(td, "trim_n.png")) as n_im:
                self.assertEqual(c_im.size, (1024, 1024))
                self.assertEqual(n_im.size, (1024, 1024))
                self.assertTrue(os.path.exists(os.path.join(td, "trim_c.webp")))
                self.assertTrue(os.path.exists(os.path.join(td, "trim_n.webp")))
                # Check normal map vectors are valid tangent-space (+Z dominant)
                narr = np.asarray(n_im, dtype=np.float32) / 255.0 * 2.0 - 1.0
                lens = np.linalg.norm(narr, axis=-1)
                self.assertGreater(float(lens.min()), 0.95)
                self.assertLess(float(lens.max()), 1.05)
                self.assertGreater(float(narr[:, :, 2].mean()), 0.75)


if __name__ == "__main__":
    unittest.main()
