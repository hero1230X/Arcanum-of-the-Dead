#!/usr/bin/env python3
"""Project-specific static security and asset-reference audit (Python stdlib only).

Complements Minecraft Creator Tools and CodeQL; it is not a full schema validator.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
import uuid
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BP = ROOT / "behavior_pack" / "Arcanum_BP"
RP = ROOT / "resource_pack" / "Arcanum_RP"
MAX_JSON_BYTES = 8 * 1024 * 1024
MAX_SOURCE_BYTES = 2 * 1024 * 1024


class DuplicateKeyError(ValueError):
    pass


@dataclass(frozen=True)
class Finding:
    severity: str
    code: str
    message: str
    path: str = ""

    def render(self) -> str:
        suffix = f" [{self.path}]" if self.path else ""
        return f"{self.severity}: {self.code}{suffix}: {self.message}"


def parse_json_strict(text: str):
    def pairs_hook(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise DuplicateKeyError(f"duplicate JSON key: {key!r}")
            result[key] = value
        return result

    def reject_constant(value):
        raise ValueError(f"non-standard JSON numeric constant: {value}")

    return json.loads(text, object_pairs_hook=pairs_hook, parse_constant=reject_constant)


def is_action_sha(reference: str) -> bool:
    return bool(re.fullmatch(r"[0-9a-fA-F]{40}", reference))


def scan_javascript(source: str):
    findings = []
    rules = [
        (r"\beval\s*\(", "SEC-JS-001", "eval() is forbidden"),
        (r"\bnew\s+Function\s*\(", "SEC-JS-002", "dynamic Function construction is forbidden"),
        (r"\bimport\s*\(", "SEC-JS-003", "dynamic import is forbidden; use reviewed static imports"),
        (r"\brequire\s*\(", "SEC-JS-004", "CommonJS require() is forbidden"),
        (r"""(?:from|import)\s*['"]node:""", "SEC-JS-005", "Node.js built-in modules are forbidden"),
        (r"""(?:from|import)\s*['"](?:fs|net|http|https|child_process|worker_threads|vm|process)['"]""",
         "SEC-JS-005", "Node.js built-in modules are forbidden"),
        (r"\bprocess\s*\.", "SEC-JS-006", "Node.js process access is forbidden"),
        (r"\b(?:fetch|XMLHttpRequest|WebSocket)\s*\(", "SEC-JS-007", "Unreviewed network access is forbidden"),
    ]
    for pattern, code, message in rules:
        if re.search(pattern, source, flags=re.IGNORECASE):
            findings.append(("ERROR", code, message))
    if re.search(r"\.\s*isSolid\b", source):
        findings.append(("ERROR", "API-JS-011", "Block.isSolid is pre-release; use stable block APIs"))
    if re.search(r"\.\s*runCommand(?:Async)?\s*\(", source):
        findings.append(("WARNING", "SEC-JS-010",
                         "Command API detected; justify typed-API exception and test every argument"))
    return findings


def secret_findings(text: str):
    patterns = [
        (r"\bgh[pousr]_[A-Za-z0-9]{20,}\b", "GitHub token-like value"),
        (r"\bgithub_pat_[A-Za-z0-9_]{20,}\b", "GitHub fine-grained token-like value"),
        (r"\bAKIA[0-9A-Z]{16}\b", "AWS access key ID"),
        (r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----", "private key material"),
    ]
    return [(label, re.search(pattern, text)) for pattern, label in patterns if re.search(pattern, text)]


def walk_regular_files(folder: Path, root: Path, findings: list[Finding]):
    results = []
    if not folder.exists():
        return results
    for path in sorted(folder.rglob("*")):
        relative = path.relative_to(root).as_posix()
        if path.is_symlink():
            findings.append(Finding("ERROR", "FS-001", "Symlinks are forbidden in pack trees", relative))
            continue
        if path.is_file():
            if unicodedata.normalize("NFC", path.name) != path.name:
                findings.append(Finding("ERROR", "FS-002", "Filename is not Unicode NFC-normalized", relative))
            if len(relative) > 180:
                findings.append(Finding("WARNING", "FS-003", "Long path should be reviewed for platform compatibility", relative))
            results.append(path)
    return results


def load_json(path: Path, root: Path, findings: list[Finding]):
    relative = path.relative_to(root).as_posix()
    try:
        raw = path.read_bytes()
        if len(raw) > MAX_JSON_BYTES:
            findings.append(Finding("ERROR", "JSON-001", f"JSON exceeds {MAX_JSON_BYTES} bytes", relative))
            return None
        if raw.startswith(b"\xef\xbb\xbf"):
            findings.append(Finding("ERROR", "JSON-002", "UTF-8 BOM is forbidden", relative))
        return parse_json_strict(raw.decode("utf-8", errors="strict"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError, DuplicateKeyError, ValueError) as exc:
        findings.append(Finding("ERROR", "JSON-003", str(exc), relative))
        return None


def validate_manifests(root: Path, bp: Path, rp: Path, config: dict, findings: list[Finding]):
    bp_path, rp_path = bp / "manifest.json", rp / "manifest.json"
    b = load_json(bp_path, root, findings)
    r = load_json(rp_path, root, findings)
    if not isinstance(b, dict) or not isinstance(r, dict):
        findings.append(Finding("ERROR", "MAN-001", "Both pack manifests must be valid JSON objects"))
        return None, None
    expected_api = config.get("stable_script_api", {})
    ids = {}
    for label, manifest in (("BP", b), ("RP", r)):
        header = manifest.get("header")
        if not isinstance(header, dict):
            findings.append(Finding("ERROR", "MAN-002", f"{label} header must be an object"))
            continue
        if header.get("min_engine_version") != [1, 26, 70] or config.get("target_minecraft_bedrock") != "26.70":
            findings.append(Finding("ERROR", "MAN-003", f"{label} engine target does not match 26.70"))
        version = header.get("version")
        if not (isinstance(version, list) and len(version) == 3 and all(type(x) is int and x >= 0 for x in version)):
            findings.append(Finding("ERROR", "MAN-004", f"{label} header version must be three non-negative integers"))
        modules = manifest.get("modules")
        if not isinstance(modules, list) or not modules:
            findings.append(Finding("ERROR", "MAN-005", f"{label} modules must be a non-empty array"))
            modules = []
        entries = [("header.uuid", header.get("uuid"))]
        for i, module in enumerate(modules):
            if not isinstance(module, dict):
                findings.append(Finding("ERROR", "MAN-006", f"{label} module {i} must be an object"))
                continue
            if module.get("version") != version:
                findings.append(Finding("ERROR", "MAN-007", f"{label} module {i} version differs from header"))
            entries.append((f"modules[{i}].uuid", module.get("uuid")))
        for entry, value in entries:
            try:
                normalized = str(uuid.UUID(value))
            except (ValueError, TypeError, AttributeError):
                findings.append(Finding("ERROR", "MAN-008", f"Invalid UUID in {label} {entry}"))
                continue
            if normalized in ids:
                findings.append(Finding("ERROR", "MAN-009", f"UUID duplicated with {ids[normalized]}"))
            ids[normalized] = f"{label} {entry}"

    bp_deps = b.get("dependencies", [])
    rp_deps = r.get("dependencies", [])
    if not isinstance(bp_deps, list) or not isinstance(rp_deps, list):
        findings.append(Finding("ERROR", "MAN-010", "Dependencies must be arrays"))
        return b, r
    bp_to_rp = [d for d in bp_deps if isinstance(d, dict) and d.get("uuid") == r["header"].get("uuid")]
    rp_to_bp = [d for d in rp_deps if isinstance(d, dict) and d.get("uuid") == b["header"].get("uuid")]
    if len(bp_to_rp) != 1 or bp_to_rp[0].get("version") != r["header"].get("version"):
        findings.append(Finding("ERROR", "MAN-011", "BP must depend on exact RP header UUID and version"))
    if len(rp_to_bp) != 1 or rp_to_bp[0].get("version") != b["header"].get("version"):
        findings.append(Finding("ERROR", "MAN-012", "RP must depend on exact BP header UUID and version"))
    server = [d for d in bp_deps if isinstance(d, dict) and d.get("module_name") == "@minecraft/server"]
    if len(server) != 1 or server[0].get("version") != expected_api.get("version") or expected_api.get("module") != "@minecraft/server":
        findings.append(Finding("ERROR", "MAN-013", "Stable @minecraft/server pin differs from project configuration"))
    for dep in bp_deps:
        if isinstance(dep, dict) and any(x in str(dep.get("version", "")).lower() for x in ("beta", "preview")):
            findings.append(Finding("ERROR", "MAN-014", "Preview/beta Script API dependency is not allowed"))
    script_modules = [m for m in b.get("modules", []) if isinstance(m, dict) and m.get("type") == "script"]
    if len(script_modules) != 1:
        findings.append(Finding("ERROR", "MAN-015", "BP must declare exactly one script module"))
    else:
        entry = script_modules[0].get("entry")
        target = (bp / str(entry)).resolve()
        if not entry or bp.resolve() not in target.parents or not target.is_file():
            findings.append(Finding("ERROR", "MAN-016", "Script entry must resolve inside BP"))
    return b, r


def resource_reference_audit(root: Path, rp: Path, rp_files, bp_files, findings: list[Finding]):
    geometry, animations, animation_controllers, render_controllers = {}, set(), set(), set()
    resource_json = {}
    for path in rp_files:
        if path.suffix.lower() != ".json":
            continue
        data = load_json(path, root, findings)
        if not isinstance(data, dict):
            continue
        resource_json[path] = data
        for item in data.get("minecraft:geometry", []) if isinstance(data.get("minecraft:geometry"), list) else []:
            if not isinstance(item, dict):
                continue
            desc = item.get("description", {})
            identifier = desc.get("identifier") if isinstance(desc, dict) else None
            if identifier:
                if identifier in geometry:
                    findings.append(Finding("ERROR", "GEO-001", f"Duplicate geometry identifier {identifier}", path.relative_to(root).as_posix()))
                geometry[identifier] = (path, item)
        for key, registry in (("animations", animations), ("animation_controllers", animation_controllers), ("render_controllers", render_controllers)):
            entries = data.get(key)
            if isinstance(entries, dict):
                for identifier in entries:
                    if identifier in registry:
                        findings.append(Finding("ERROR", "REF-001", f"Duplicate {key} identifier {identifier}", path.relative_to(root).as_posix()))
                    registry.add(identifier)

    for identifier, (path, model) in geometry.items():
        relative = path.relative_to(root).as_posix()
        bones = model.get("bones", [])
        if not isinstance(bones, list):
            findings.append(Finding("ERROR", "GEO-002", f"{identifier} bones must be an array", relative))
            continue
        names = set()
        for bone in bones:
            if not isinstance(bone, dict) or not isinstance(bone.get("name"), str) or not bone["name"]:
                findings.append(Finding("ERROR", "GEO-003", f"{identifier} has a bone without a name", relative))
                continue
            if bone["name"] in names:
                findings.append(Finding("ERROR", "GEO-004", f"Duplicate bone {bone['name']} in {identifier}", relative))
            names.add(bone["name"])
        for bone in bones:
            if isinstance(bone, dict) and bone.get("parent") and bone["parent"] not in names:
                findings.append(Finding("ERROR", "GEO-005", f"Bone {bone.get('name')} references missing parent {bone['parent']}", relative))

    texture_ids = {
        p.relative_to(rp).with_suffix("").as_posix()
        for p in rp_files if p.suffix.lower() in {".png", ".tga", ".jpg", ".jpeg"}
    }
    bp_ids = set()
    for path in bp_files:
        if path.suffix.lower() != ".json":
            continue
        data = load_json(path, root, findings)
        entity = data.get("minecraft:entity") if isinstance(data, dict) else None
        desc = entity.get("description") if isinstance(entity, dict) else None
        identifier = desc.get("identifier") if isinstance(desc, dict) else None
        if identifier:
            if identifier in bp_ids:
                findings.append(Finding("ERROR", "ENT-001", f"Duplicate BP entity ID {identifier}", path.relative_to(root).as_posix()))
            bp_ids.add(identifier)

    client_ids = set()
    for path, data in resource_json.items():
        client = data.get("minecraft:client_entity")
        desc = client.get("description") if isinstance(client, dict) else None
        if not isinstance(desc, dict):
            continue
        identifier = desc.get("identifier")
        relative = path.relative_to(root).as_posix()
        if not identifier:
            findings.append(Finding("ERROR", "ENT-002", "Client entity missing description.identifier", relative))
            continue
        if identifier in client_ids:
            findings.append(Finding("ERROR", "ENT-003", f"Duplicate client entity ID {identifier}", relative))
        client_ids.add(identifier)
        if identifier.startswith("arcanum:") and identifier not in bp_ids:
            findings.append(Finding("ERROR", "ENT-004", f"Client ID {identifier} has no BP entity definition", relative))

        geometries = desc.get("geometry")
        if isinstance(geometries, dict):
            for geometry_id in geometries.values():
                if isinstance(geometry_id, str) and geometry_id.startswith("geometry.") and geometry_id not in geometry:
                    if not geometry_id.startswith(("geometry.humanoid.", "geometry.player", "geometry.cape")):
                        findings.append(Finding("ERROR", "REF-002", f"Missing geometry {geometry_id}", relative))
        textures = desc.get("textures")
        if isinstance(textures, dict):
            for alias, texture in textures.items():
                if isinstance(texture, str) and texture.startswith("textures/"):
                    if texture not in texture_ids:
                        findings.append(Finding("ERROR", "REF-003", f"Texture {alias} points to missing file {texture}", relative))
        anims = desc.get("animations")
        if isinstance(anims, dict):
            for alias, animation_id in anims.items():
                if isinstance(animation_id, str) and animation_id.startswith("animation.") and animation_id not in animations:
                    findings.append(Finding("ERROR", "REF-004", f"Animation {alias} points to missing {animation_id}", relative))
        for key, registry, prefix, code in (
            ("render_controllers", render_controllers, "controller.render.", "REF-005"),
            ("animation_controllers", animation_controllers, "controller.animation.", "REF-006"),
        ):
            items = desc.get(key, [])
            if isinstance(items, list):
                for entry in items:
                    ref = entry if isinstance(entry, str) else next(iter(entry), None) if isinstance(entry, dict) and entry else None
                    if isinstance(ref, str) and ref.startswith(prefix) and ref not in registry:
                        findings.append(Finding("ERROR", code, f"Missing controller {ref}", relative))

    for identifier in sorted(bp_ids - client_ids):
        if identifier.startswith("arcanum:"):
            findings.append(Finding("ERROR", "ENT-005", f"BP entity {identifier} has no client entity"))


def script_audit(root: Path, bp: Path, bp_files, manifest: dict, findings: list[Finding]):
    dependencies = {
        item.get("module_name") for item in manifest.get("dependencies", [])
        if isinstance(item, dict) and isinstance(item.get("module_name"), str)
    }
    script_root = bp / "scripts"
    scripts = [p for p in bp_files if p.suffix.lower() in {".js", ".mjs"} and script_root in p.parents]
    imports = re.compile(r"""(?:\bimport\s+(?:[^'"]*?\s+from\s*)?|\bexport\s+[^'"]*?\s+from\s*)['"]([^'"]+)['"]""")
    for path in scripts:
        relative = path.relative_to(root).as_posix()
        try:
            source = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError) as exc:
            findings.append(Finding("ERROR", "SRC-001", f"Cannot read script: {exc}", relative))
            continue
        if len(source.encode("utf-8")) > MAX_SOURCE_BYTES:
            findings.append(Finding("ERROR", "SRC-002", "Script exceeds source size limit", relative))
        for severity, code, message in scan_javascript(source):
            findings.append(Finding(severity, code, message, relative))
        for specifier in imports.findall(source):
            if specifier.startswith("."):
                target = (path.parent / specifier).resolve()
                if bp.resolve() not in target.parents or not target.is_file():
                    findings.append(Finding("ERROR", "SRC-003", f"Local import does not resolve inside BP: {specifier}", relative))
            elif specifier not in dependencies:
                findings.append(Finding("ERROR", "SRC-004", f"External import not declared in BP manifest: {specifier}", relative))
        for _, _match in secret_findings(source):
            findings.append(Finding("ERROR", "SEC-SECRET", "Possible hard-coded secret in pack script", relative))


def workflow_audit(root: Path, findings: list[Finding]):
    folder = root / ".github" / "workflows"
    workflows = list(folder.glob("*.yml")) + list(folder.glob("*.yaml")) if folder.exists() else []
    if not workflows:
        findings.append(Finding("ERROR", "CI-001", "No GitHub Actions workflows found"))
    for path in workflows:
        relative = path.relative_to(root).as_posix()
        source = path.read_text(encoding="utf-8")
        if re.search(r"^\s*pull_request_target\s*:", source, re.MULTILINE):
            findings.append(Finding("ERROR", "CI-002", "pull_request_target is not permitted", relative))
        if not re.search(r"^\s*permissions\s*:", source, re.MULTILINE):
            findings.append(Finding("ERROR", "CI-003", "Explicit workflow permissions are required", relative))
        if re.search(r"^\s*permissions\s*:\s*write-all\b", source, re.MULTILINE):
            findings.append(Finding("ERROR", "CI-004", "permissions: write-all is forbidden", relative))
        for match in re.finditer(r"^\s*uses:\s*([^\s#]+)", source, re.MULTILINE):
            ref = match.group(1)
            if not ref.startswith("./") and ("@" not in ref or not is_action_sha(ref.rsplit("@", 1)[-1])):
                findings.append(Finding("ERROR", "CI-005", f"Action must be pinned to full SHA: {ref}", relative))
        for _, _match in secret_findings(source):
            findings.append(Finding("ERROR", "CI-SECRET", "Possible hard-coded secret in workflow", relative))


def audit(root: Path = ROOT) -> list[Finding]:
    root = root.resolve()
    bp = root / "behavior_pack" / "Arcanum_BP"
    rp = root / "resource_pack" / "Arcanum_RP"
    findings: list[Finding] = []
    try:
        config = parse_json_strict((root / "project.config.json").read_text(encoding="utf-8"))
        if not isinstance(config, dict):
            raise ValueError("configuration root must be an object")
    except (OSError, UnicodeDecodeError, json.JSONDecodeError, DuplicateKeyError, ValueError) as exc:
        findings.append(Finding("ERROR", "CFG-001", f"Cannot read project.config.json: {exc}"))
        config = {}

    bp_files = walk_regular_files(bp, root, findings)
    rp_files = walk_regular_files(rp, root, findings)
    for path in root.rglob("*.json"):
        if ".git" not in path.parts:
            load_json(path, root, findings)

    bp_manifest, _rp_manifest = validate_manifests(root, bp, rp, config, findings)
    if bp_manifest:
        resource_reference_audit(root, rp, rp_files, bp_files, findings)
        script_audit(root, bp, bp_files, bp_manifest, findings)
    workflow_audit(root, findings)
    return findings


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()
    findings = audit()
    counts = {level: sum(1 for item in findings if item.severity == level) for level in ("ERROR", "WARNING", "INFO")}
    if args.json:
        print(json.dumps({"result": "fail" if counts["ERROR"] else "pass", "counts": counts,
                          "findings": [item.__dict__ for item in findings]}, indent=2))
    else:
        for finding in findings:
            print(finding.render())
        print(f"Security audit: {counts['ERROR']} error(s), {counts['WARNING']} warning(s)")
    return 1 if counts["ERROR"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
