"""Dynamic / large-asset bakers: solvated box, 5 ns trajectory, MJL lid, surfaces.

Coordinates in Å. Large arrays are emitted as base64 strings inside .ts modules.
"""
from __future__ import annotations

import glob
import json
import os
import re
import subprocess
import tempfile
from pathlib import Path

import numpy as np

try:
    from .common import (AA3_TO_1, find_bonds, infer_elem, is_protein_res, kabsch,
                         pack_int16_b64, pack_uint16_b64, parse_gro, round_flat, write_json)
    from .bake_structures import _read_pdb
except ImportError:  # executed with scripts/baker on sys.path
    from common import (AA3_TO_1, find_bonds, infer_elem, is_protein_res, kabsch,
                        pack_int16_b64, pack_uint16_b64, parse_gro, round_flat, write_json)
    from bake_structures import _read_pdb

MASS = {"H": 1.008, "C": 12.011, "N": 14.007, "O": 15.999, "S": 32.06, "P": 30.974}


def _write_ts(path: Path, consts: dict[str, object]) -> int:
    """Write `export const NAME = <json>;` lines; return size in bytes."""
    lines = ["// Generato da scripts/build_presentation_data.py: non modificare a mano.\n"]
    for k, v in consts.items():
        ann = ": string" if isinstance(v, str) else ""
        lines.append(f"export const {k}{ann} = "
                     f"{json.dumps(v, separators=(',', ':'), ensure_ascii=False)};\n")
    data = "".join(lines).encode("utf-8")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return len(data)


def _run_pymol(pymol_bin: Path, script: str, tmp: str) -> None:
    p = Path(tmp) / "job.py"
    p.write_text(script)
    env = os.environ.copy()
    env["PYTHONNOUSERSITE"] = "1"
    subprocess.run([str(pymol_bin), "-cq", str(p)], cwd=tmp, env=env,
                   check=True, capture_output=True, text=True)


# ----------------------------------------------------------------------------- box
def bake_box_dodeca(md_work: Path, out_dir: Path) -> None:
    atoms, box = parse_gro(str(md_work / "compatto.gro"))
    X = np.array([[a["x"], a["y"], a["z"]] for a in atoms])
    prot = [i for i, a in enumerate(atoms) if is_protein_res(a["resname"])]
    m = np.array([MASS.get(infer_elem(atoms[i]["atom"], atoms[i]["resname"]), 12.011) for i in prot])
    com = (X[prot] * m[:, None]).sum(axis=0) / m.sum()
    pick = lambda f: X[[i for i, a in enumerate(atoms) if f(a)]] - com  # noqa: E731
    ow = pick(lambda a: a["atom"] == "OW")
    na = pick(lambda a: infer_elem(a["atom"], a["resname"]) == "NA")
    cl = pick(lambda a: infer_elem(a["atom"], a["resname"]) == "CL")
    _write_ts(out_dir / "box_dodeca_b64.ts", {
        "BOX_INFO": {"dodecaVolNm3": 341.95, "cubeVolNm3": 483.56, "waterCount": len(ow),
                     "naCount": len(na), "clCount": len(cl), "boxVectorsA": round_flat(box, 3),
                     "scale": 0.01},
        "WATER_OW_B64": pack_int16_b64(ow, scale=0.01),
        "NA_IONS_B64": pack_int16_b64(na, scale=0.01),
        "CL_IONS_B64": pack_int16_b64(cl, scale=0.01)})


# ----------------------------------------------------------------------------- trajectory
def _gmx_env(gmx_pkg: Path) -> dict[str, str]:
    libs = [str(gmx_pkg / "lib.AVX2_256")] + sorted(glob.glob("/home/giove/micromamba/pkgs/*/lib"))
    env = dict(os.environ)
    env["LD_LIBRARY_PATH"] = ":".join(libs + ([env["LD_LIBRARY_PATH"]] if env.get("LD_LIBRARY_PATH") else []))
    env["GMXDATA"] = str(gmx_pkg / "share" / "gromacs")
    return env


def _pdb_frames(path: Path) -> tuple[list[float], list[list[dict]]]:
    """Times (ns) and per-model atom lists of a multi-model PDB written by trjconv."""
    times, frames, cur, t = [], [], None, 0.0
    for l in path.read_text().splitlines():
        if l.startswith("TITLE"):
            m = re.search(r"t=\s*([-+\d.eE]+)", l)
            t = float(m.group(1)) / 1000.0 if m else t
        elif l.startswith("MODEL"):
            cur = []
        elif l.startswith(("ATOM", "HETATM")) and cur is not None:
            name, resn = l[12:16].strip(), l[17:20].strip()
            el = l[76:78].strip().upper() if len(l) >= 78 else ""
            cur.append({"name": name, "resn": resn, "resi": int(l[22:26]),
                        "elem": el or infer_elem(name, resn),
                        "xyz": (float(l[30:38]), float(l[38:46]), float(l[46:54]))})
        elif l.startswith("ENDMDL") and cur is not None:
            frames.append(cur)
            times.append(t)
            cur = None
    return times, frames


def bake_traj_5ns(repo: Path, gmx_pkg: Path, htb3_ca: np.ndarray, out_dir: Path) -> None:
    ref = repo / "reference"
    with tempfile.TemporaryDirectory() as tmp:
        cmd = [str(gmx_pkg / "bin.AVX2_256" / "gmx"), "trjconv", "-s", str(ref / "md_ref.tpr"),
               "-f", str(ref / "md_ref.xtc"), "-o", str(Path(tmp) / "traj.pdb"), "-skip", "6"]
        subprocess.run(cmd, input="System\n", text=True, env=_gmx_env(gmx_pkg), cwd=tmp,
                       check=True, capture_output=True)
        times, frames = _pdb_frames(Path(tmp) / "traj.pdb")

    pocket = {int(float(t)) for t in (ref / "analysis" / "pocket.txt").read_text().split()}
    f0 = frames[0]
    keep, roles = [], []
    for i, a in enumerate(f0):
        prot = is_protein_res(a["resn"])
        if prot and a["name"] == "CA":
            role = "ca"
        elif prot and a["resi"] in pocket and a["elem"] != "H":
            role = "pocket"
        elif a["resn"] == "JZ4" and (a["elem"] != "H" or a["name"] == "H11"):
            role = "jz4"
        else:
            continue
        keep.append(i)
        roles.append(role)

    ca_idx = [k for k, r in enumerate(roles) if r == "ca"]
    if not len(ca_idx) == len(htb3_ca) == 163:
        raise RuntimeError(f"CA mismatch: traj {len(ca_idx)}, 3HTB {len(htb3_ca)} (expected 163)")
    F = np.array([[fr[i]["xyz"] for i in keep] for fr in frames], float)
    R, cP, cQ = kabsch(F[0, ca_idx], htb3_ca)
    F[0] = (F[0] - cP) @ R + cQ
    for k in range(1, len(F)):
        R, cP, cQ = kabsch(F[k, ca_idx], F[0, ca_idx])
        F[k] = (F[k] - cP) @ R + cQ

    atoms = [f0[i] for i in keep]
    names = [a["name"] for a in atoms]
    elems = [a["elem"] for a in atoms]
    res = [a["resi"] for a in atoms]

    def bonds_of(sel: list[int]) -> list[int]:
        loc = find_bonds(F[0, sel], [elems[i] for i in sel], [res[i] for i in sel], [names[i] for i in sel])
        return [sel[j] for j in loc]

    pocket_sel = [k for k, a in enumerate(atoms) if roles[k] != "jz4" and a["resi"] in pocket]
    jz4_idx = [k for k, r in enumerate(roles) if r == "jz4"]

    def find(resi: int | None, resn: str | None, name: str) -> int:
        return next(i for i, a in enumerate(f0) if a["name"] == name and
                    (resi is None or a["resi"] == resi) and (resn is None or a["resn"] == resn))
    oab, oe1, o99 = find(None, "JZ4", "OAB"), find(102, None, "OE1"), find(99, None, "O")
    dist = lambda i, j: [round(float(np.linalg.norm(np.subtract(fr[i]["xyz"], fr[j]["xyz"]))), 2)  # noqa: E731
                         for fr in frames]

    _write_ts(out_dir / "traj_5ns_b64.ts", {
        "TRAJ_META": {"nFrames": len(F), "nAtoms": len(keep), "scale": 0.01,
                      "timesNs": [round(t, 3) for t in times], "atomResId": res, "atomName": names,
                      "atomElem": elems, "atomRole": roles, "caIndices": ca_idx,
                      "pocketBonds": bonds_of(pocket_sel), "jz4Indices": jz4_idx,
                      "jz4Bonds": bonds_of(jz4_idx), "hbondGlnDistA": dist(oab, oe1),
                      "hbondAlaDistA": dist(oab, o99)},
        "TRAJ_5NS_B64": pack_int16_b64(F, scale=0.01)})


# ----------------------------------------------------------------------------- MJL
HIS_MAP = {109: "HIE", 144: "HID", 208: "HIE", 218: "HIE", 256: "HID"}
LID = range(83, 98)
TRIAD = {145, 204, 256}
DISULF = {29, 40, 43, 234, 243, 267}
SS_PAIRS = [(29, 267), (40, 43), (234, 243)]


def _fasta(path: Path) -> str:
    return "".join(l.strip() for l in path.read_text().splitlines() if l.strip() and not l.startswith(">"))


def _heavy(path: Path) -> list[dict]:
    return [a for a in _read_pdb(path)[0] if a["rec"] == "ATOM" and a["elem"] != "H"
            and a["alt"] in (" ", "A") and 5 <= a["resi"] <= 268]


def _dss(pymol_bin: Path, closed: Path, opened: Path) -> dict[str, dict[int, str]]:
    script = f"""
import json
from pymol import cmd
out = {{}}
for tag, path in (("closed", {str(closed)!r}), ("open", {str(opened)!r})):
    cmd.load(path, tag)
    cmd.dss(tag)
    m = {{}}
    cmd.iterate(tag + " and name CA", "m[int(resv)] = ss", space={{"m": m}})
    out[tag] = {{k: {{"H": "H", "S": "E"}}.get(v, "C") for k, v in m.items()}}
json.dump(out, open("dss.json", "w"))
"""
    with tempfile.TemporaryDirectory() as tmp:
        _run_pymol(pymol_bin, script, tmp)
        raw = json.loads((Path(tmp) / "dss.json").read_text())
    return {t: {int(k): v for k, v in d.items()} for t, d in raw.items()}


def bake_mjl(repo: Path, mjl_closed: Path, mjl_open: Path, pymol_bin: Path,
             out_dir: Path) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    pre, mat = _fasta(repo / "input" / "mjl_precursor.fasta"), _fasta(repo / "input" / "mjl_mature.fasta")
    closed, opened = _heavy(mjl_closed), _heavy(mjl_open)
    ca_c = {a["resi"]: a["xyz"] for a in closed if a["name"] == "CA"}
    ca_o = {a["resi"]: a["xyz"] for a in opened if a["name"] == "CA"}
    core = sorted(r for r in set(ca_c) & set(ca_o) if 8 <= r <= 77 or 103 <= r <= 263)
    closed_core = np.array([ca_c[r] for r in core])
    R_open, cP_open, cQ_closed = kabsch(np.array([ca_o[r] for r in core]), closed_core)
    center = closed_core.mean(axis=0)
    xf_c = lambda X: np.asarray(X, float) - center  # noqa: E731
    xf_o = lambda X: (np.asarray(X, float) - cP_open) @ R_open + cQ_closed - center  # noqa: E731

    lid = [r for r in LID if r in ca_c and r in ca_o]
    lid_rmsd = float(np.sqrt(((xf_c([ca_c[r] for r in lid]) - xf_o([ca_o[r] for r in lid])) ** 2)
                             .sum(axis=1).mean()))
    dss = _dss(pymol_bin, mjl_closed, mjl_open)

    names = {a["resi"]: a["resn"] for a in opened} | {a["resi"]: a["resn"] for a in closed}
    residues = []
    for r in range(5, 269):
        rn = names.get(r, "UNK")
        residues.append({"id": r, "name": rn, "code1": AA3_TO_1.get(rn, "X"),
                         "ssClosed": dss["closed"].get(r, "C"), "ssOpen": dss["open"].get(r, "C"),
                         "caClosed": round_flat(xf_c(ca_c[r]), 3) if r in ca_c else None,
                         "caOpen": round_flat(xf_o(ca_o[r]), 3) if r in ca_o else None,
                         "isLid": r in LID, "isTriad": r in TRIAD, "isDisulfide": r in DISULF,
                         "isHis": r in HIS_MAP or rn in ("HIS", "HID", "HIE", "HIP"),
                         "hisTautomer": HIS_MAP.get(r)})

    o_map = {(a["resi"], a["name"]): a for a in opened}

    def group(ids: set[int], ss_bonds: bool = False) -> dict:
        sel = [a for a in closed if a["resi"] in ids and (a["resi"], a["name"]) in o_map]
        Xc = xf_c([a["xyz"] for a in sel])
        el, rs, nm = [a["elem"] for a in sel], [a["resi"] for a in sel], [a["name"] for a in sel]
        bonds = find_bonds(Xc, el, rs, nm)
        if ss_bonds:
            sg = {a["resi"]: k for k, a in enumerate(sel) if a["name"] == "SG"}
            bonds += [x for i, j in SS_PAIRS if i in sg and j in sg for x in (sg[i], sg[j])]
        return {"resId": rs, "name": nm, "elem": el, "closed": round_flat(Xc, 3),
                "open": round_flat(xf_o([o_map[(a["resi"], a["name"])]["xyz"] for a in sel]), 3),
                "bonds": bonds}

    out = {"meta": {"units": "Å", "closedModel": "SW02", "openModel": "SW03", "residueRange": [5, 268],
                    "coreResidues": len(core), "lidRange": [83, 97], "lidRmsdA": round(lid_rmsd, 2),
                    "triad": sorted(TRIAD), "disulfidePairs": [list(p) for p in SS_PAIRS],
                    "hisTautomers": {str(k): v for k, v in HIS_MAP.items()}, "matureOffset": 127},
           "sequences": {"precursor": pre, "mature": mat, "precursorLen": len(pre), "matureLen": len(mat)},
           "residues": residues,
           "keyAtoms": {"triad": group(TRIAD), "disulfides": group(DISULF, ss_bonds=True),
                        "his144": group({144}), "lid": group(set(LID))}}
    write_json(str(out_dir / "mjl_closed_open.json"), out)
    return center, R_open, cP_open, cQ_closed


# ----------------------------------------------------------------------------- surfaces
def _read_obj(path: Path) -> tuple[np.ndarray, np.ndarray]:
    V, T = [], []
    for l in path.read_text().splitlines():
        p = l.split()
        if not p:
            continue
        if p[0] == "v":
            V.append([float(x) for x in p[1:4]])
        elif p[0] == "f":
            f = [int(x.split("/")[0]) - 1 for x in p[1:]]
            T += [[f[0], f[k], f[k + 1]] for k in range(1, len(f) - 1)]
    return np.array(V, float).reshape(-1, 3), np.array(T, int).reshape(-1, 3)


def _weld(V: np.ndarray, T: np.ndarray, tol: float = 0.02) -> tuple[np.ndarray, np.ndarray]:
    _, inv, cnt = np.unique(np.round(V / tol).astype(np.int64), axis=0, return_inverse=True, return_counts=True)
    inv = inv.ravel()
    W = np.zeros((len(cnt), 3))
    np.add.at(W, inv, V)
    W /= cnt[:, None]
    T = inv[T]
    T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
    return W, T


def bake_surfaces(repo: Path, mjl_closed: Path, mjl_open: Path, pymol_bin: Path, htb3_center: np.ndarray,
                  mjl_xform: tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray], out_dir: Path) -> None:
    mjl_center, R_open, cP_open, cQ_closed = mjl_xform
    jobs = (("3htb", str(repo / "input" / "3HTB.pdb")), ("mjl_closed", str(mjl_closed)),
            ("mjl_open", str(mjl_open)))
    script = f"""
import json
from pymol import cmd
info = {{}}
cmd.set("surface_quality", -1)
for name, path in {jobs!r}:
    cmd.delete("all")
    cmd.load(path, name)
    if name == "3htb":
        cmd.remove("alt B")
        cmd.remove("not (polymer and chain A)")
    cmd.hide("everything")
    cmd.show("surface", "all" if name == "3htb" else "polymer")
    cmd.set_view((1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, -500, 500, -20))
    cmd.save(name + ".obj")
"""
    xforms = {"3htb": lambda V: V - htb3_center,
              "mjl_closed": lambda V: V - mjl_center,
              "mjl_open": lambda V: (V - cP_open) @ R_open + cQ_closed - mjl_center}
    keys = {"3htb": "htb3", "mjl_closed": "mjlClosed", "mjl_open": "mjlOpen"}
    surfaces = {}
    with tempfile.TemporaryDirectory() as tmp:
        _run_pymol(pymol_bin, script, tmp)
        for name, _ in jobs:
            V, T = _read_obj(Path(tmp) / f"{name}.obj")
            W, T = _weld(xforms[name](V), T)
            assert len(W) < 65535, f"{name}: {len(W)} vertices do not fit in uint16"
            surfaces[keys[name]] = {"vB64": pack_int16_b64(W, scale=0.01), "iB64": pack_uint16_b64(T),
                                    "scale": 0.01, "nVerts": len(W), "nTris": len(T)}
    _write_ts(out_dir / "surfaces_b64.ts", {"SURFACES": surfaces})
