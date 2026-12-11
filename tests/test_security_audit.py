import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

from security_audit import (  # noqa: E402
    DuplicateKeyError,
    audit,
    is_action_sha,
    parse_json_strict,
    scan_javascript,
    secret_findings,
)


class SecurityAuditTests(unittest.TestCase):
    def test_duplicate_json_keys_are_rejected(self):
        with self.assertRaises(DuplicateKeyError):
            parse_json_strict('{"role":"player","role":"admin"}')

    def test_non_standard_json_numbers_are_rejected(self):
        with self.assertRaises(ValueError):
            parse_json_strict('{"amount":NaN}')

    def test_action_reference_requires_full_sha(self):
        self.assertTrue(is_action_sha("a" * 40))
        self.assertFalse(is_action_sha("a" * 39))
        self.assertFalse(is_action_sha("v4"))

    def test_dynamic_code_is_flagged(self):
        result = scan_javascript("const x = eval(userValue);")
        self.assertIn("SEC-JS-001", {item[1] for item in result})

    def test_node_builtin_is_flagged(self):
        result = scan_javascript('import fs from "node:fs";')
        self.assertIn("SEC-JS-005", {item[1] for item in result})

    def test_preview_only_block_is_solid_property_is_flagged(self):
        result = scan_javascript("const safe = support.isSolid;")
        self.assertIn("API-JS-011", {item[1] for item in result})

    def test_command_api_requires_review_warning(self):
        result = scan_javascript('player.runCommand("say hi");')
        self.assertIn("SEC-JS-010", {item[1] for item in result})
        self.assertEqual(result[0][0], "WARNING")

    def test_known_secret_shapes_are_detected(self):
        self.assertTrue(secret_findings("test ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890"))

    def test_full_audit_catches_dangerous_script_in_project_copy(self):
        with tempfile.TemporaryDirectory() as temp:
            copied = Path(temp) / "project"
            shutil.copytree(ROOT, copied, ignore=shutil.ignore_patterns(".git", "__pycache__"))
            target = copied / "behavior_pack/Arcanum_BP/scripts/main.js"
            target.write_text(target.read_text(encoding="utf-8") + '\neval("unsafe");\n', encoding="utf-8")
            findings = audit(copied)
            self.assertIn("SEC-JS-001", {item.code for item in findings})

    def test_full_audit_catches_mismatched_pack_dependency(self):
        with tempfile.TemporaryDirectory() as temp:
            copied = Path(temp) / "project"
            shutil.copytree(ROOT, copied, ignore=shutil.ignore_patterns(".git", "__pycache__"))
            manifest_path = copied / "behavior_pack/Arcanum_BP/manifest.json"
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            for dependency in manifest["dependencies"]:
                if "uuid" in dependency:
                    dependency["uuid"] = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
                    break
            manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
            findings = audit(copied)
            self.assertIn("MAN-011", {item.code for item in findings})

    def test_clean_pack_script_has_no_forbidden_pattern(self):
        source = 'import { system } from "@minecraft/server";\\nsystem.run(() => {});'
        self.assertEqual(scan_javascript(source), [])


if __name__ == "__main__":
    unittest.main()
