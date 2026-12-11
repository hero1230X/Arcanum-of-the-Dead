import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

from package_addon import write_package  # noqa: E402


class PackageSecurityTests(unittest.TestCase):
    def make_packs(self, root: Path):
        bp = root / "Arcanum_BP"
        rp = root / "Arcanum_RP"
        (bp / "scripts").mkdir(parents=True)
        (rp / "textures" / "arcanum" / "dead").mkdir(parents=True)
        (bp / "manifest.json").write_text('{"pack":"bp"}', encoding="utf-8")
        (bp / "scripts" / "main.js").write_text("void 0;", encoding="utf-8")
        (bp / "scripts" / ".gitkeep").write_text("marker", encoding="utf-8")
        (rp / "manifest.json").write_text('{"pack":"rp"}', encoding="utf-8")
        (rp / "textures" / "arcanum" / "dead" / "test.png").write_bytes(b"test")
        return bp, rp

    def test_archive_has_exact_pack_roots_and_excludes_markers(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            bp, rp = self.make_packs(root)
            output = root / "dist" / "test.mcaddon"
            write_package(output, [bp, rp])
            with zipfile.ZipFile(output) as archive:
                names = set(archive.namelist())
            self.assertIn("Arcanum_BP/manifest.json", names)
            self.assertIn("Arcanum_RP/manifest.json", names)
            self.assertIn("Arcanum_BP/scripts/main.js", names)
            self.assertNotIn("Arcanum_BP/scripts/.gitkeep", names)
            self.assertTrue(all(n.startswith(("Arcanum_BP/", "Arcanum_RP/")) for n in names))

    def test_archive_is_byte_reproducible(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            bp, rp = self.make_packs(root)
            first = root / "first.mcaddon"
            second = root / "second.mcaddon"
            hash_one = write_package(first, [bp, rp])
            hash_two = write_package(second, [bp, rp])
            self.assertEqual(hash_one, hash_two)
            self.assertEqual(first.read_bytes(), second.read_bytes())

    def test_symlinks_are_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            bp, rp = self.make_packs(root)
            outside = root / "outside.txt"
            outside.write_text("outside", encoding="utf-8")
            (bp / "scripts" / "escape.txt").symlink_to(outside)
            with self.assertRaisesRegex(ValueError, "Symlinks"):
                write_package(root / "test.mcaddon", [bp, rp])

    def test_wrong_pack_set_is_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            bp, rp = self.make_packs(root)
            wrong = root / "Other_BP"
            wrong.mkdir()
            with self.assertRaisesRegex(ValueError, "exactly"):
                write_package(root / "test.mcaddon", [bp, wrong])


if __name__ == "__main__":
    unittest.main()
