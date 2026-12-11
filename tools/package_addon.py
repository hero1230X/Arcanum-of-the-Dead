#!/usr/bin/env python3
"""Build a deterministic, root-correct Bedrock .mcaddon archive."""
from __future__ import annotations

import hashlib
import subprocess
import sys
import zipfile
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[1]
PACKS = [ROOT / "behavior_pack" / "Arcanum_BP", ROOT / "resource_pack" / "Arcanum_RP"]
OUTPUT = ROOT / "dist" / "arcanum_of_the_dead.mcaddon"
FIXED_ZIP_TIME = (2020, 1, 1, 0, 0, 0)


def write_package(output: Path, packs: list[Path]) -> str:
    """Write only the two pack roots; reject symlinks and unsafe/duplicate paths."""
    if len(packs) != 2 or {pack.name for pack in packs} != {"Arcanum_BP", "Arcanum_RP"}:
        raise ValueError("Package must contain exactly Arcanum_BP and Arcanum_RP")

    entries: list[tuple[Path, str]] = []
    seen: set[str] = set()
    for pack in packs:
        if not (pack / "manifest.json").is_file():
            raise FileNotFoundError(f"Missing pack manifest: {pack / 'manifest.json'}")
        root = pack.resolve()
        for path in sorted(pack.rglob("*")):
            if path.is_symlink():
                raise ValueError(f"Symlinks are not allowed in a release package: {path}")
            if not path.is_file() or path.name == ".gitkeep":
                continue
            resolved = path.resolve()
            if root not in resolved.parents:
                raise ValueError(f"Pack path escapes its root: {path}")
            relative = path.relative_to(pack).as_posix()
            member = PurePosixPath(pack.name, relative).as_posix()
            parsed = PurePosixPath(member)
            if parsed.is_absolute() or ".." in parsed.parts or member in seen:
                raise ValueError(f"Unsafe or duplicate archive path: {member}")
            seen.add(member)
            entries.append((path, member))

    output.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(output, "w") as archive:
        for path, member in sorted(entries, key=lambda item: item[1]):
            info = zipfile.ZipInfo(member, date_time=FIXED_ZIP_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            archive.writestr(info, path.read_bytes())

    with zipfile.ZipFile(output, "r") as archive:
        bad_member = archive.testzip()
        names = archive.namelist()
        if bad_member is not None:
            raise ValueError(f"ZIP integrity failure at {bad_member}")
        if len(names) != len(set(names)):
            raise ValueError("ZIP contains duplicate paths")
        required = {"Arcanum_BP/manifest.json", "Arcanum_RP/manifest.json"}
        if not required.issubset(names):
            raise ValueError("Archive is missing a pack manifest at the expected root")
        if any(not name.startswith(("Arcanum_BP/", "Arcanum_RP/")) for name in names):
            raise ValueError("Archive contains files outside the two pack roots")

    digest = hashlib.sha256(output.read_bytes()).hexdigest()
    return digest


def main() -> int:
    validation = subprocess.run([sys.executable, str(ROOT / "tools" / "validate_project.py")], cwd=ROOT)
    if validation.returncode != 0:
        print("Packaging stopped because structural validation failed.", file=sys.stderr)
        return validation.returncode
    try:
        digest = write_package(OUTPUT, PACKS)
    except (OSError, ValueError) as error:
        print(f"Packaging failed: {error}", file=sys.stderr)
        return 1
    print(f"PASS: built {OUTPUT.relative_to(ROOT)} ({OUTPUT.stat().st_size} bytes)")
    print(f"SHA-256: {digest}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
