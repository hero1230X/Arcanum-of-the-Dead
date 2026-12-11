#!/usr/bin/env python3
"""Validate the Arcanum of the Dead foundation using only Python's standard library."""
from __future__ import annotations

import json
import sys
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BP = ROOT / "behavior_pack" / "Arcanum_BP"
RP = ROOT / "resource_pack" / "Arcanum_RP"


def load_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as exc:
        raise ValueError(f"Required JSON file is missing: {path.relative_to(ROOT)}") from exc
    except json.JSONDecodeError as exc:
        raise ValueError(f"Invalid JSON in {path.relative_to(ROOT)}: {exc}") from exc


def valid_uuid(value: str, label: str) -> str:
    try:
        parsed = uuid.UUID(value)
    except (ValueError, TypeError, AttributeError) as exc:
        raise ValueError(f"Invalid UUID for {label}: {value!r}") from exc
    return str(parsed)


def validate() -> list[str]:
    messages: list[str] = []
    bp = load_json(BP / "manifest.json")
    rp = load_json(RP / "manifest.json")
    config = load_json(ROOT / "project.config.json")

    if bp.get("format_version") != 2 or rp.get("format_version") != 2:
        raise ValueError("Both pack manifests must use format_version 2")

    all_uuids: dict[str, str] = {}
    for pack_name, manifest in (("Behavior Pack", bp), ("Resource Pack", rp)):
        header = manifest.get("header")
        if not isinstance(header, dict):
            raise ValueError(f"{pack_name} is missing its header")
        if header.get("min_engine_version") != [1, 26, 70]:
            raise ValueError(f"{pack_name} min_engine_version must match the declared 1.26.70 target")
        entries = [("header", header.get("uuid"))]
        modules = manifest.get("modules")
        if not isinstance(modules, list) or not modules:
            raise ValueError(f"{pack_name} must declare at least one module")
        entries.extend((f"module[{index}]", module.get("uuid")) for index, module in enumerate(modules))
        for label, raw_value in entries:
            normalized = valid_uuid(raw_value, f"{pack_name} {label}")
            if normalized in all_uuids:
                raise ValueError(f"Duplicate UUID: {normalized} ({all_uuids[normalized]} and {pack_name} {label})")
            all_uuids[normalized] = f"{pack_name} {label}"

    bp_header = bp["header"]
    rp_header = rp["header"]
    bp_dependencies = bp.get("dependencies", [])
    rp_dependencies = rp.get("dependencies", [])

    server_dependencies = [dep for dep in bp_dependencies if dep.get("module_name") == "@minecraft/server"]
    if len(server_dependencies) != 1 or server_dependencies[0].get("version") != "2.12.0":
        raise ValueError("Behavior Pack must pin exactly one stable @minecraft/server 2.12.0 dependency")
    ui_dependencies = [dep for dep in bp_dependencies if dep.get("module_name") == "@minecraft/server-ui"]
    if len(ui_dependencies) != 1 or ui_dependencies[0].get("version") != "2.4.0":
        raise ValueError("Behavior Pack must pin exactly one stable @minecraft/server-ui 2.4.0 dependency")
    if any("beta" in str(dep.get("version", "")).lower() or "preview" in str(dep.get("version", "")).lower() for dep in bp_dependencies):
        raise ValueError("Preview/beta dependencies are not allowed in the foundation")

    bp_to_rp = [dep for dep in bp_dependencies if dep.get("uuid") == rp_header.get("uuid")]
    rp_to_bp = [dep for dep in rp_dependencies if dep.get("uuid") == bp_header.get("uuid")]
    if len(bp_to_rp) != 1 or bp_to_rp[0].get("version") != rp_header.get("version"):
        raise ValueError("Behavior Pack must depend on the matching Resource Pack header UUID and version")
    if len(rp_to_bp) != 1 or rp_to_bp[0].get("version") != bp_header.get("version"):
        raise ValueError("Resource Pack must depend on the matching Behavior Pack header UUID and version")

    script_modules = [module for module in bp["modules"] if module.get("type") == "script"]
    if len(script_modules) != 1:
        raise ValueError("Behavior Pack must declare exactly one script module")
    entry = script_modules[0].get("entry")
    if not isinstance(entry, str) or not (BP / entry).is_file():
        raise ValueError(f"Behavior Pack script entry does not exist: {entry!r}")

    if config.get("project_name") != "Arcanum of the Dead":
        raise ValueError("Project configuration name does not match the repository")
    if config.get("stable_script_api") != {"module": "@minecraft/server", "version": "2.12.0"}:
        raise ValueError("Project configuration and Behavior Pack API dependency do not match")

    json_files = sorted(ROOT.rglob("*.json"))
    for path in json_files:
        load_json(path)
    messages.append(f"Parsed {len(json_files)} JSON files")
    messages.append(f"Validated {len(all_uuids)} unique pack header/module UUIDs")
    messages.append("Verified reciprocal BP/RP dependency UUIDs and versions")
    messages.append("Verified stable @minecraft/server 2.12.0, @minecraft/server-ui 2.4.0, and script entry path")
    messages.append("Verified target baseline 1.26.70 and project configuration")
    return messages


if __name__ == "__main__":
    try:
        for result in validate():
            print(f"PASS: {result}")
    except Exception as error:  # noqa: BLE001 - validation should print one actionable failure
        print(f"FAIL: {error}", file=sys.stderr)
        raise SystemExit(1)
