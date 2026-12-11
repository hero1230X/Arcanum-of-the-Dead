#!/usr/bin/env python3
"""Stage the repository's split pack folders in Creator Tools' standard layout."""
from __future__ import annotations

import argparse
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    output = args.output.resolve()
    if output == ROOT or ROOT in output.parents:
        parser.error("Output directory must be outside the repository root")
    packs = {
        ROOT / "behavior_pack" / "Arcanum_BP": output / "behavior_packs" / "Arcanum_BP",
        ROOT / "resource_pack" / "Arcanum_RP": output / "resource_packs" / "Arcanum_RP",
    }
    if output.exists():
        shutil.rmtree(output)
    for source, destination in packs.items():
        if not (source / "manifest.json").is_file():
            raise FileNotFoundError(f"Missing pack manifest: {source / 'manifest.json'}")
        shutil.copytree(source, destination, symlinks=False)
    print(f"Staged Creator Tools project at {output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
