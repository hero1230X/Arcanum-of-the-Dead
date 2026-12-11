#!/usr/bin/env python3
"""Build a Bedrock .mcaddon archive after the structural validator passes."""
from __future__ import annotations

import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACKS = [ROOT / "behavior_pack" / "Arcanum_BP", ROOT / "resource_pack" / "Arcanum_RP"]
OUTPUT = ROOT / "dist" / "arcanum_of_the_dead.mcaddon"


def main() -> int:
    validation = subprocess.run([sys.executable, str(ROOT / "tools" / "validate_project.py")], cwd=ROOT)
    if validation.returncode != 0:
        print("Packaging stopped because validation failed.", file=sys.stderr)
        return validation.returncode

    for pack in PACKS:
        if not (pack / "manifest.json").is_file():
            print(f"Missing pack manifest: {pack}", file=sys.stderr)
            return 1

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(OUTPUT, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for pack in PACKS:
            for path in sorted(pack.rglob("*")):
                if path.is_file():
                    archive.write(path, path.relative_to(ROOT))

    with zipfile.ZipFile(OUTPUT, "r") as archive:
        bad_member = archive.testzip()
        if bad_member is not None:
            print(f"ZIP integrity failure at {bad_member}", file=sys.stderr)
            return 1
        names = archive.namelist()
        if len(names) != len(set(names)):
            print("ZIP contains duplicate paths.", file=sys.stderr)
            return 1

    print(f"PASS: built {OUTPUT.relative_to(ROOT)} ({OUTPUT.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
