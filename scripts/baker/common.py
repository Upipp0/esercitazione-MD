"""Shared helpers for the presentation data bakers (Python 3 + numpy only)."""
from __future__ import annotations

import base64
import json
import os

import numpy as np

AA3_TO_1: dict[str, str] = {
    "ALA": "A", "ARG": "R", "ASN": "N", "ASP": "D", "CYS": "C",
    "GLN": "Q", "GLU": "E", "GLY": "G", "HIS": "H", "ILE": "I",
    "LEU": "L", "LYS": "K", "MET": "M", "PHE": "F", "PRO": "P",
    "SER": "S", "THR": "T", "TRP": "W", "TYR": "Y", "VAL": "V",
    "HID": "H", "HIE": "H", "HIP": "H", "CYX": "C", "GLH": "E", "ASH": "D",
}

_ELEMS = ("C", "N", "O", "S", "P", "H")


def is_protein_res(resname: str) -> bool:
    """Standard residue, also accepting AMBER terminal names (NMET, CLEU...)."""
    rn = resname.upper()
    return rn in AA3_TO_1 or (len(rn) == 4 and rn[0] in "NC" and rn[1:] in AA3_TO_1)


def parse_gro(path: str) -> tuple[list[dict], list[float]]:
    """Atoms of a .gro file (coordinates in Å) and box vectors (Å)."""
    with open(path) as fh:
        lines = fh.read().splitlines()
    n = int(lines[1].strip())
    atoms = []
    for l in lines[2:2 + n]:
        atoms.append({
            "resnr": int(l[0:5]),
            "resname": l[5:10].strip(),
            "atom": l[10:15].strip(),
            "x": float(l[20:28]) * 10.0,
            "y": float(l[28:36]) * 10.0,
            "z": float(l[36:44]) * 10.0,
        })
    box = [float(v) * 10.0 for v in lines[2 + n].split()]
    return atoms, box


def infer_elem(atom_name: str, resname: str = "") -> str:
    """Element from an atom name: C, N, O, S, P, H, NA or CL."""
    rn, nm = resname.strip().upper(), atom_name.strip().upper()
    if rn in ("NA", "SOD") or nm in ("NA", "NA+", "SOD"):
        return "NA"
    if rn in ("CL", "CLA") or nm in ("CL", "CL-", "CLA"):
        return "CL"
    nm = nm.lstrip("0123456789")
    if nm[:1] in _ELEMS:
        return nm[0]
    return "C"


def kabsch(P: np.ndarray, Q: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Optimal proper rotation R and centroids so that (P - cP) @ R + cQ ≈ Q."""
    P, Q = np.asarray(P, float), np.asarray(Q, float)
    cP, cQ = P.mean(axis=0), Q.mean(axis=0)
    U, _, Vt = np.linalg.svd((P - cP).T @ (Q - cQ))
    d = np.sign(np.linalg.det(U @ Vt)) or 1.0
    R = U @ np.diag([1.0, 1.0, d]) @ Vt
    return R, cP, cQ


def find_bonds(coords: np.ndarray, elems: list[str], res_ids: list[int],
               atom_names: list[str]) -> list[int]:
    """Flat [i0, j0, i1, j1, ...] covalent bonds by distance.

    Only pairs inside the same residue, plus the peptide C(i)–N(i+1) bond.
    Cut-off 1.92 Å (2.15 Å if either atom is S); H–H pairs are ignored.
    """
    X = np.asarray(coords, float).reshape(-1, 3)
    groups: dict[int, list[int]] = {}
    for i, r in enumerate(res_ids):
        groups.setdefault(r, []).append(i)

    def ok(i: int, j: int, d: float) -> bool:
        ei, ej = elems[i], elems[j]
        if ei == "H" and ej == "H":
            return False
        return d < (2.15 if "S" in (ei, ej) else 1.92)

    bonds: list[int] = []
    for r, idx in groups.items():
        ia = np.array(idx)
        D = np.linalg.norm(X[ia, None, :] - X[None, ia, :], axis=-1)
        for a in range(len(ia)):
            for b in range(a + 1, len(ia)):
                if ok(ia[a], ia[b], D[a, b]):
                    bonds += [int(ia[a]), int(ia[b])]
        nxt = groups.get(r + 1)
        if nxt:
            for i in idx:
                if atom_names[i] != "C":
                    continue
                for j in nxt:
                    if atom_names[j] == "N" and ok(i, j, float(np.linalg.norm(X[i] - X[j]))):
                        bonds += [i, j]
    return bonds


def pack_int16_b64(arr: np.ndarray, scale: float = 0.01) -> str:
    q = np.clip(np.round(np.asarray(arr, float) / scale), -32768, 32767)
    return base64.b64encode(q.astype("<i2").tobytes()).decode("ascii")


def pack_uint16_b64(arr: np.ndarray) -> str:
    return base64.b64encode(np.asarray(arr, dtype="<u2").tobytes()).decode("ascii")


def round_flat(arr: np.ndarray, dec: int = 2) -> list[float]:
    return [float(v) for v in np.round(np.asarray(arr, float).ravel(), dec)]


def read_xvg(path: str) -> np.ndarray:
    """Numeric rows of a GROMACS .xvg file (skips '#', '@', '&' lines)."""
    rows = []
    with open(path) as fh:
        for line in fh:
            s = line.strip()
            if not s or s[0] in "#@&":
                continue
            try:
                rows.append([float(v) for v in s.split()])
            except ValueError:
                continue
    if not rows:
        raise ValueError(f"{path}: no numeric data")
    return np.array(rows)


def write_json(path: str, obj: object) -> int:
    """Write compact UTF-8 JSON; return its size in bytes."""
    data = json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path, "wb") as fh:
        fh.write(data)
    return len(data)
