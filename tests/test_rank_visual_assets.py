from __future__ import annotations
import json
import struct
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RP = ROOT / "resource_pack" / "Arcanum_RP"
BP = ROOT / "behavior_pack" / "Arcanum_BP"

def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))

class RankVisualAssetsTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.models = load_json(RP / "geometry" / "hero1230x" / "arcanum_of_the_dead" / "skeleton_warrior.geo.json")["minecraft:geometry"]
        cls.client = load_json(RP / "entity" / "skeleton_warrior.entity.json")["minecraft:client_entity"]["description"]
        cls.controller = load_json(RP / "render_controllers" / "skeleton_warrior.render_controllers.json")["render_controllers"]["controller.render.hero1230x_arcanum_of_the_dead.skeleton_warrior"]
        cls.entity = load_json(BP / "entities" / "skeleton_warrior.json")["minecraft:entity"]

    def test_model_ids_and_dimensions(self):
        models = {m["description"]["identifier"]: m for m in self.models}
        self.assertEqual(len(models), 7)
        self.assertNotIn("geometry.hero1230x_arcanum_of_the_dead.skeleton_warrior_champion", models)
        for rank in ("advanced", "elite"):
            desc = models[f"geometry.hero1230x_arcanum_of_the_dead.skeleton_warrior_{rank}"]["description"]
            self.assertEqual((desc["texture_width"], desc["texture_height"]), (128, 128))

    def test_branch_models_and_final_forms_are_distinct(self):
        models = {m["description"]["identifier"]: m for m in self.models}
        expected = {
            "champion_oathbound_bulwark": "geometry.hero1230x_arcanum_of_the_dead.skeleton_warrior_champion_oathbound_bulwark",
            "champion_grave_reaver": "geometry.hero1230x_arcanum_of_the_dead.skeleton_warrior_champion_grave_reaver",
            "legendary_sepulchral_warden": "geometry.hero1230x_arcanum_of_the_dead.skeleton_warrior_legendary_sepulchral_warden",
            "legendary_soulrender_knight": "geometry.hero1230x_arcanum_of_the_dead.skeleton_warrior_legendary_soulrender_knight",
        }
        counts = {}
        for key, identifier in expected.items():
            model = models[identifier]
            counts[key] = sum(len(b.get("cubes", [])) for b in model["bones"])
        self.assertEqual(counts["legendary_sepulchral_warden"], counts["champion_oathbound_bulwark"] + 4)
        self.assertEqual(counts["legendary_soulrender_knight"], counts["champion_grave_reaver"] + 5)

    def test_bone_hierarchy_cube_dimensions_and_uv_bounds(self):
        required = {"root", "body", "head", "left_arm", "right_arm", "left_leg", "right_leg", "shield", "sword"}
        for model in self.models:
            desc = model["description"]
            names = {bone["name"] for bone in model["bones"]}
            self.assertEqual(len(names), len(model["bones"]))
            self.assertTrue(required.issubset(names))
            for bone in model["bones"]:
                if "parent" in bone:
                    self.assertIn(bone["parent"], names)
                for cube in bone.get("cubes", []):
                    self.assertEqual(len(cube["origin"]), 3)
                    self.assertEqual(len(cube["size"]), 3)
                    self.assertTrue(all(value > 0 for value in cube["size"]))
                    if isinstance(cube.get("uv"), dict):
                        for face in cube["uv"].values():
                            u, v = face["uv"]
                            du, dv = face["uv_size"]
                            self.assertGreaterEqual(u, 0)
                            self.assertGreaterEqual(v, 0)
                            self.assertLessEqual(u + du, desc["texture_width"])
                            self.assertLessEqual(v + dv, desc["texture_height"])

    def test_client_and_render_controller_arrays(self):
        keys = ["default", "advanced", "elite", "champion_oathbound_bulwark", "champion_grave_reaver", "legendary_sepulchral_warden", "legendary_soulrender_knight"]
        for key in keys:
            self.assertIn(key, self.client["geometry"])
            self.assertIn(key, self.client["textures"])
        expected = [f"Geometry.{key}" for key in keys]
        self.assertEqual(self.controller["arrays"]["geometries"]["Array.geometries"], expected)
        self.assertEqual(self.controller["arrays"]["textures"]["Array.textures"], [f"Texture.{key}" for key in keys])

    def test_behavior_variant_events(self):
        groups = self.entity["component_groups"]
        events = self.entity["events"]
        variants = [
            ("standard", 0), ("advanced", 1), ("elite", 2),
            ("champion_oathbound_bulwark", 3), ("champion_grave_reaver", 4),
            ("legendary_sepulchral_warden", 5), ("legendary_soulrender_knight", 6),
        ]
        for rank, value in variants:
            key = f"arcanum:visual_rank_{rank}"
            self.assertEqual(groups[key]["minecraft:variant"]["value"], value)
            self.assertIn(key, events)
        self.assertIn("arcanum:visual_rank_standard", events["minecraft:entity_spawned"]["add"]["component_groups"])

    def test_rank_textures_are_valid_128px_pngs(self):
        for name in ("skeleton_warrior_advanced.png", "skeleton_warrior_elite.png"):
            raw = (RP / "textures" / "hero1230x" / "arcanum_of_the_dead" / "entities" / name).read_bytes()
            self.assertEqual(raw[:8], bytes((137, 80, 78, 71, 13, 10, 26, 10)))
            self.assertEqual(struct.unpack(">II", raw[16:24]), (128, 128))

if __name__ == "__main__":
    unittest.main()
