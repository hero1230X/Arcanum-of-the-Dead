import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class FoundationTests(unittest.TestCase):
    def test_pack_manifests_exist(self):
        self.assertTrue((ROOT / "behavior_pack/Arcanum_BP/manifest.json").is_file())
        self.assertTrue((ROOT / "resource_pack/Arcanum_RP/manifest.json").is_file())

    def test_behavior_pack_uses_pinned_stable_api(self):
        manifest = json.loads((ROOT / "behavior_pack/Arcanum_BP/manifest.json").read_text(encoding="utf-8"))
        dependencies = manifest.get("dependencies", [])
        server = [dep for dep in dependencies if dep.get("module_name") == "@minecraft/server"]
        self.assertEqual(len(server), 1)
        self.assertEqual(server[0]["version"], "2.12.0")

    def test_script_entry_exists(self):
        manifest = json.loads((ROOT / "behavior_pack/Arcanum_BP/manifest.json").read_text(encoding="utf-8"))
        scripts = [module for module in manifest["modules"] if module.get("type") == "script"]
        self.assertEqual(len(scripts), 1)
        self.assertTrue((ROOT / "behavior_pack/Arcanum_BP" / scripts[0]["entry"]).is_file())


    def test_grimoire_dossier_reads_shared_profile_and_army_registry(self):
        source = (ROOT / "behavior_pack/Arcanum_BP/scripts/systems/grimoire-system.js").read_text(encoding="utf-8")
        self.assertIn('import { getPlayerProgress } from "../core/economy.js";', source)
        self.assertIn('.button("Necromancer Dossier")', source)
        self.assertIn("async function showDossier(player, world)", source)
        self.assertIn("getPlayerProgress(player)", source)
        self.assertIn("countOwnedUndead(world, player.id)", source)
        self.assertIn("progress.soulEssence", source)
        self.assertIn("progress.necroticEnergy", source)
        self.assertIn('.title("Necromancer Dossier")', source)
        self.assertIn('.button("Back to Grimoire")', source)
        self.assertIn('import { getPlayerRankProgress, promotePlayerByMerit } from "../core/player-rank.js";', source)
        self.assertIn(' .button("Rank & Ascension")', source.replace('    .button("Rank & Ascension")', ' .button("Rank & Ascension")'))
        self.assertIn("Promotion is free", source)
        self.assertIn("Confirm Ascension", source)

    def test_resource_pack_localization_is_declared(self):
        base = ROOT / "resource_pack/Arcanum_RP/texts"
        languages = json.loads((base / "languages.json").read_text(encoding="utf-8"))
        self.assertIn("en_US", languages)
        self.assertTrue((base / "en_US.lang").is_file())


if __name__ == "__main__":
    unittest.main()
