import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

from security_audit import (  # noqa: E402
    DuplicateKeyError,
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

    def test_command_api_requires_review_warning(self):
        result = scan_javascript('player.runCommand("say hi");')
        self.assertIn("SEC-JS-010", {item[1] for item in result})
        self.assertEqual(result[0][0], "WARNING")

    def test_known_secret_shapes_are_detected(self):
        self.assertTrue(secret_findings("test ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890"))

    def test_clean_pack_script_has_no_forbidden_pattern(self):
        source = 'import { system } from "@minecraft/server";\\nsystem.run(() => {});'
        self.assertEqual(scan_javascript(source), [])


if __name__ == "__main__":
    unittest.main()
