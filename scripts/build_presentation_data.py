#!/usr/bin/env python3
"""Bake every dataset of the 3D presentation into presentazione/src/data/.

    python3 scripts/build_presentation_data.py [--out DIR] [...]
"""
from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from baker.bake_dynamics import bake_box_dodeca, bake_mjl, bake_surfaces, bake_traj_5ns  # noqa: E402
from baker.bake_structures import bake_3htb, bake_analysis, bake_em_clash, bake_jz4  # noqa: E402

OUTPUTS = ["3htb_crystal.json", "jz4_full.json", "em_clash.json", "analysis_5ns.json",
           "box_dodeca_b64.ts", "traj_5ns_b64.ts", "mjl_closed_open.json", "surfaces_b64.ts"]


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--repo", type=Path, default=Path("/home/giove/Universita/Progetti/esercitazione-MD"))
    ap.add_argument("--md-work", type=Path, default=Path(
        "/home/giove/.gemini/antigravity-cli/brain/b5e26506-63e7-4e27-90be-37fc61d782a8/scratch/md_work"))
    ap.add_argument("--mjl-closed", type=Path, default=Path(
        "/home/giove/Universita/Progetti/Metadynamics/step_01/calv_cropped_swissmodel/swissmodel/"
        "calv_cropped/models/02/model.pdb"))
    ap.add_argument("--mjl-open", type=Path,
                    default=Path("/home/giove/Universita/Progetti/Metadynamics/step_01/docking/rec2_3220.pdb"))
    ap.add_argument("--pymol", type=Path, default=Path("/home/giove/Programmi/pymol/bin/pymol"))
    ap.add_argument("--gmx-pkg", type=Path,
                    default=Path("/home/giove/micromamba/pkgs/gromacs-2026.3-nompi_h26635d9_100"))
    ap.add_argument("--out", type=Path, default=None, help="default: <repo>/presentazione/src/data")
    a = ap.parse_args()
    out = a.out or a.repo / "presentazione" / "src" / "data"
    out.mkdir(parents=True, exist_ok=True)

    state: dict = {}

    def step(name: str, fn) -> None:
        t0 = time.time()
        print(f"  {name:<18}", end="", flush=True)
        state[name] = fn()
        print(f"ok  ({time.time() - t0:5.1f} s)")

    print(f"Baking into {out}")
    step("bake_3htb", lambda: bake_3htb(a.repo, a.md_work, out))
    center, ca = state["bake_3htb"]
    step("bake_jz4", lambda: bake_jz4(a.repo, center, out))
    step("bake_em_clash", lambda: bake_em_clash(a.md_work, out))
    step("bake_analysis", lambda: bake_analysis(a.repo, out))
    step("bake_box_dodeca", lambda: bake_box_dodeca(a.md_work, out))
    step("bake_traj_5ns", lambda: bake_traj_5ns(a.repo, a.gmx_pkg, ca, out))
    step("bake_mjl", lambda: bake_mjl(a.repo, a.mjl_closed, a.mjl_open, a.pymol, out))
    step("bake_surfaces", lambda: bake_surfaces(a.repo, a.mjl_closed, a.mjl_open, a.pymol, center,
                                                state["bake_mjl"], out))

    total = 0
    print(f"\n  {'file':<24}{'KB':>10}\n  {'-' * 34}")
    for name in OUTPUTS:
        p = out / name
        size = p.stat().st_size if p.exists() else 0
        total += size
        print(f"  {name:<24}{size / 1024:>10.1f}" + ("" if p.exists() else "  MANCANTE"))
    print(f"  {'-' * 34}\n  {'totale':<24}{total / 1024:>10.1f}")


if __name__ == "__main__":
    main()
