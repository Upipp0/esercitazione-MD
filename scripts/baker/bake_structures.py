"""Static structure bakers: 3HTB crystal, JZ4 topology, EM clash, 5 ns analysis.

All coordinates are written in Å. Analysis curves keep GROMACS units (nm, ns).
"""
from __future__ import annotations

from pathlib import Path

import numpy as np

try:
    from .common import (AA3_TO_1, find_bonds, infer_elem, is_protein_res, kabsch,
                         parse_gro, read_xvg, round_flat, write_json)
except ImportError:  # executed with scripts/baker on sys.path
    from common import (AA3_TO_1, find_bonds, infer_elem, is_protein_res, kabsch,
                        parse_gro, read_xvg, round_flat, write_json)

N_PROT_ATOMS = 2614          # protein atoms (with H) at the head of complex.gro
MUTATIONS = {99: ("L", "A", "L99A: Leu→Ala svuota il nucleo idrofobico e apre la cavità che ospita il ligando."),
             102: ("M", "Q", "M102Q: Met→Gln introduce un gruppo polare che lega l'OH del fenolo con un legame a idrogeno.")}


# ----------------------------------------------------------------------------- parsing
def _read_pdb(path: Path) -> tuple[list[dict], list[dict]]:
    """ATOM/HETATM records and HELIX/SHEET ranges of a PDB file."""
    atoms, ss = [], []
    for l in path.read_text().splitlines():
        rec = l[:6].strip()
        if rec == "HELIX":
            ss.append({"type": "H", "start": int(l[21:25]), "end": int(l[33:37])})
        elif rec == "SHEET":
            ss.append({"type": "E", "start": int(l[22:26]), "end": int(l[33:37])})
        elif rec in ("ATOM", "HETATM"):
            name, resn = l[12:16].strip(), l[17:20].strip()
            el = l[76:78].strip().upper() if len(l) >= 78 else ""
            atoms.append({"rec": rec, "name": name, "alt": l[16], "resn": resn, "chain": l[21],
                          "resi": int(l[22:26]), "b": float(l[60:66].strip() or 0.0),
                          "xyz": [float(l[30:38]), float(l[38:46]), float(l[46:54])],
                          "elem": el or infer_elem(name, resn)})
    return atoms, ss


def _xyz(atoms: list[dict]) -> np.ndarray:
    if atoms and "xyz" in atoms[0]:
        return np.array([a["xyz"] for a in atoms], float).reshape(-1, 3)
    return np.array([[a["x"], a["y"], a["z"]] for a in atoms], float).reshape(-1, 3)


def _group(atoms: list[dict], center: np.ndarray) -> dict:
    """coords/elem/bonds block for a small set of PDB atoms."""
    X = _xyz(atoms) - center
    el = [a["elem"] for a in atoms]
    return {"names": [a["name"] for a in atoms], "elem": el, "coords": round_flat(X, 3),
            "bonds": find_bonds(X, el, [a["resi"] for a in atoms], [a["name"] for a in atoms])}


def _itp_sections(path: Path) -> list[tuple[str, str, list[str], list[list[str]]]]:
    """[(directive, header comment, raw lines, data rows)] in file order."""
    out: list = []
    for raw in path.read_text().splitlines():
        s = raw.strip()
        if s.startswith("["):
            name, _, comment = s.partition("]")
            out.append((name.strip("[ ").strip(), comment.strip("; ").strip(), [raw], []))
        elif out:
            out[-1][2].append(raw)
            data = s.split(";")[0].split()
            if data:
                out[-1][3].append(data)
    return out


def _snippet(raw: list[str], n: int = 3) -> str:
    """Directive header, its column comment and the first n data lines."""
    lines = [l for l in raw if l.strip()]
    head = lines[:1] + [l for l in lines[1:] if l.strip().startswith(";")][-1:]
    body = [l for l in lines[1:] if not l.strip().startswith(";")]
    return "\n".join(head + body[:n] + (["   ..."] if len(body) > n else []))


# ----------------------------------------------------------------------------- 3HTB
def bake_3htb(repo: Path, md_work: Path, out_dir: Path) -> tuple[np.ndarray, np.ndarray]:
    recs, ss_ranges = _read_pdb(repo / "input" / "3HTB.pdb")
    ss: dict[int, str] = {}
    for r in ss_ranges:
        for k in range(r["start"], r["end"] + 1):
            ss[k] = r["type"]
    chain = [a for a in recs if a["chain"] == "A"]
    clean = [a for a in chain if a["rec"] == "ATOM" and a["alt"] in (" ", "A") and a["elem"] != "H"]
    X = _xyz(clean)
    center = X.mean(axis=0)
    Xc = X - center

    ana = repo / "reference" / "analysis"
    rmsf = {int(r): float(v) * 10.0 for r, v in read_xvg(str(ana / "rmsf_residue.xvg"))[:, :2]}
    pocket = {int(float(t)) for t in (ana / "pocket.txt").read_text().split()}

    res_ids = [a["resi"] for a in clean]
    by_res: dict[int, list[int]] = {}
    for i, r in enumerate(res_ids):
        by_res.setdefault(r, []).append(i)
    residues, ca = [], []
    for r, idx in by_res.items():
        ca_i = [i for i in idx if clean[i]["name"] == "CA"]
        p = Xc[ca_i[0]] if ca_i else Xc[idx].mean(axis=0)
        ca.append(p)
        rn = clean[idx[0]]["resn"]
        residues.append({"id": r, "name": rn, "code1": AA3_TO_1.get(rn, "X"), "ss": ss.get(r, "C"),
                         "bfactor": round(float(np.mean([clean[i]["b"] for i in idx])), 2),
                         "rmsf": round(rmsf[r], 3) if r in rmsf else None,
                         "inPocket": r in pocket, "isMutated": r in MUTATIONS,
                         "note": MUTATIONS[r][2] if r in MUTATIONS else "",
                         "ca": round_flat(p, 3)})
    names = [a["name"] for a in clean]
    elems = [a["elem"] for a in clean]

    # Hydrogens from the pdb2gmx protein (aligned onto the crystal only if needed).
    gro = parse_gro(str(md_work / "complex.gro"))[0][:N_PROT_ATOMS]
    G = _xyz(gro)
    key = {(a["resi"], a["name"]): i for i, a in enumerate(clean)}
    pairs = [(i, key[(a["resnr"], a["atom"])]) for i, a in enumerate(gro)
             if (a["resnr"], a["atom"]) in key]
    if len(pairs) >= 3:
        gi, ci = (np.array(v) for v in zip(*pairs))
        if np.sqrt(((G[gi] - X[ci]) ** 2).sum(axis=1).mean()) > 0.5:
            R, cP, cQ = kabsch(G[gi], X[ci])
            G = (G - cP) @ R + cQ
    G -= center
    all_idx = np.arange(len(clean))
    hydrogens = []
    for i, a in enumerate(gro):
        if infer_elem(a["atom"], a["resname"]) != "H":
            continue
        cand = np.array(by_res.get(a["resnr"], all_idx))
        j = int(cand[np.argmin(np.linalg.norm(Xc[cand] - G[i], axis=1))])
        hydrogens.append(round_flat(G[i], 3) + [j])

    alt_b = [a for a in chain if a["rec"] == "ATOM" and a["alt"] == "B"]
    gln = [a for a in chain if a["rec"] == "ATOM" and a["resi"] == 102 and a["elem"] != "H"]
    alt_loc = {"gln102A": _group([a for a in gln if a["alt"] in (" ", "A")], center),
               "gln102B": _group([a for a in gln if a["alt"] in (" ", "B")], center),
               "totalAltB": len(alt_b),
               "residuesWithAltB": sorted({a["resi"] for a in alt_b})}

    het = [a for a in recs if a["rec"] == "HETATM" and a["alt"] in (" ", "A")]
    hoh = [a for a in het if a["resn"] in ("HOH", "WAT") and a["elem"] == "O"]
    extras = {"hoh": round_flat(_xyz(hoh) - center, 3),
              "po4": _group([a for a in het if a["resn"] == "PO4"], center),
              "bme": _group([a for a in het if a["resn"] == "BME"], center)}

    out = {"meta": {"pdb": "3HTB", "chain": "A", "units": "Å", "rmsfUnits": "Å",
                    "center": round_flat(center, 3), "nAtoms": len(clean), "nResidues": len(residues)},
           "mutations": [{"id": r, "from": f, "to": t, "label": f"{f}{r}{t}"}
                         for r, (f, t, _) in MUTATIONS.items()],
           "ssRanges": ss_ranges, "residues": residues,
           "atoms": {"resId": res_ids, "name": names, "elem": elems, "coords": round_flat(Xc, 3)},
           "bonds": find_bonds(Xc, elems, res_ids, names),
           "hydrogens": hydrogens, "altLoc": alt_loc, "crystalExtras": extras}
    write_json(str(out_dir / "3htb_crystal.json"), out)
    return center, np.array(ca)


# ----------------------------------------------------------------------------- JZ4
def bake_jz4(repo: Path, htb3_center: np.ndarray, out_dir: Path) -> None:
    inp = repo / "input"
    secs = _itp_sections(inp / "jz4.itp")
    first = {n: (raw, rows) for n, _, raw, rows in reversed(secs)}
    types = {r[0]: r for r in _itp_sections(inp / "jz4_atomtypes.itp")[0][3]}
    z2el = {1: "H", 6: "C", 7: "N", 8: "O", 15: "P", 16: "S"}

    itp_atoms = first["atoms"][1]
    pdb = {a["name"]: a["xyz"] for a in _read_pdb(inp / "jz4.pdb")[0]}
    if all(r[4] in pdb for r in itp_atoms):
        X = np.array([pdb[r[4]] for r in itp_atoms], float)
    else:  # acpype keeps the input order
        X = np.array(list(pdb.values()), float)[:len(itp_atoms)]
    local = X - X.mean(axis=0)
    inprot = X - np.asarray(htb3_center, float)

    atoms = [{"i": k, "name": r[4], "type": r[1], "elem": z2el.get(int(types[r[1]][2]), "C"),
              "charge": float(r[6]), "mass": float(r[7]),
              "local": round_flat(local[k], 3), "inProt": round_flat(inprot[k], 3)}
             for k, r in enumerate(itp_atoms)]
    ix = lambda row, n: [int(v) - 1 for v in row[:n]]  # noqa: E731
    bonds = [{"a": ix(r, 2), "funct": int(r[2]), "r0": float(r[3]), "k": float(r[4])}
             for r in first["bonds"][1]]
    angles = [{"a": ix(r, 3), "funct": int(r[3]), "theta0": float(r[4]), "k": float(r[5])}
              for r in first["angles"][1]]
    dihedrals = []
    for name, comment, _, rows in secs:
        if name != "dihedrals":
            continue
        for r in rows:
            dihedrals.append({"a": ix(r, 4), "funct": int(r[4]), "phase": float(r[5]),
                              "kd": float(r[6]), "pn": int(r[7]),
                              "isImproper": "improper" in comment.lower() or int(r[4]) == 4})
    pairs = [ix(r, 2) for r in first["pairs"][1]]
    atomtypes = [{"name": r[0], "atnum": int(r[2]), "elem": z2el.get(int(r[2]), "C"), "mass": float(r[3]),
                  "sigma": float(r[6]), "epsilon": float(r[7])} for r in types.values()]

    dih_snip = "\n".join(_snippet(raw, 2) for n, _, raw, _ in secs if n == "dihedrals")
    sections = [
        ("include", "#include", 0, "Inclusioni del campo di forze",
         "Le direttive #include importano amber99sb-ildn e, subito dopo, i tipi atomici GAFF2 del "
         "ligando (jz4_atomtypes.itp): devono precedere ogni [ moleculetype ].",
         '#include "amber99sb-ildn.ff/forcefield.itp"\n#include "jz4_atomtypes.itp"\n...\n#include "jz4.itp"'),
        ("moleculetype", "[ moleculetype ]", 0, "Tipo molecolare",
         "Dichiara la molecola JZ4; nrexcl = 3 esclude le interazioni non legate tra atomi separati "
         "da al massimo tre legami.", _snippet(first["moleculetype"][0], 1)),
        ("atoms", "[ atoms ]", 1, "Atomi",
         "Un atomo per riga: tipo GAFF2, carica parziale AM1-BCC e massa. Seleziona un atomo per "
         "leggerne la riga.", _snippet(first["atoms"][0])),
        ("bonds", "[ bonds ]", 2, "Legami",
         "Legami covalenti come molle armoniche: lunghezza di equilibrio r₀ (nm) e costante k_b. "
         "Seleziona due atomi legati.", _snippet(first["bonds"][0])),
        ("angles", "[ angles ]", 3, "Angoli di valenza",
         "Tre atomi consecutivi: angolo di equilibrio θ₀ (gradi) e costante k_θ. Seleziona tre atomi.",
         _snippet(first["angles"][0])),
        ("dihedrals", "[ dihedrals ]", 4, "Diedri propri e impropri",
         "Quattro atomi: i diedri propri (funzione 9) descrivono le torsioni, gli impropri (funzione 4) "
         "mantengono planari l'anello e i sostituenti. Seleziona quattro atomi.", dih_snip),
        ("pairs", "[ pairs ]", 2, "Coppie 1-4",
         "Atomi separati da tre legami: le loro interazioni di Lennard-Jones e di Coulomb sono scalate "
         "(fudgeLJ 0,5 e fudgeQQ 0,8333 in AMBER). Seleziona due atomi.", _snippet(first["pairs"][0])),
        ("molecules", "[ molecules ]", 0, "Inventario del sistema",
         "Quante molecole di ogni tipo, nello stesso ordine degli atomi nel file .gro: prima la "
         "proteina, poi il ligando, infine acqua e ioni.",
         "[ molecules ]\n; Compound        #mols\nProtein_chain_A     1\nJZ4                 1\n"
         "SOL             10226\nNA                 31\nCL                 37"),
    ]
    topol = [{"key": k, "directive": d, "clicksRequired": c, "title": t, "description": desc,
              "snippet": snip} for k, d, c, t, desc, snip in sections]

    out = {"meta": {"name": "JZ4", "description": "2-propilfenolo", "units": "Å",
                    "forceField": "GAFF2 / AM1-BCC", "nHeavy": sum(a["elem"] != "H" for a in atoms)},
           "atoms": atoms, "bonds": bonds, "angles": angles, "dihedrals": dihedrals,
           "pairs": pairs, "atomtypes": atomtypes, "topolSections": topol}
    write_json(str(out_dir / "jz4_full.json"), out)


# ----------------------------------------------------------------------------- EM clash
CLASH, PROT_R, WAT_R = 2.4, 6.2, 5.6
R_OH, HOH_DEG = 0.9572, 104.52


def _unit(v: np.ndarray) -> np.ndarray:
    return v / np.linalg.norm(v)


def _clashes(X: np.ndarray, ow: np.ndarray, heavy: np.ndarray) -> tuple[int, float, int, int]:
    count, best = 0, (np.inf, -1, -1)
    P = X[heavy]
    for s in range(0, len(ow), 1000):
        blk = ow[s:s + 1000]
        D = np.linalg.norm(X[blk, None, :] - P[None, :, :], axis=-1)
        count += int((D < CLASH).sum())
        k = int(np.argmin(D))
        if D.flat[k] < best[0]:
            best = (float(D.flat[k]), int(blk[k // len(heavy)]), int(heavy[k % len(heavy)]))
    return (count, *best)


def bake_em_clash(md_work: Path, out_dir: Path) -> None:
    pre = parse_gro(str(md_work / "solv_ions.gro"))[0]
    Xpre, Xpost = _xyz(pre), _xyz(parse_gro(str(md_work / "em.gro"))[0])
    elems = np.array([infer_elem(a["atom"], a["resname"]) for a in pre])
    prot = np.array([is_protein_res(a["resname"]) for a in pre])
    heavy = np.where(prot & (elems != "H"))[0]
    ow = np.array([i for i, a in enumerate(pre) if a["atom"] == "OW"])

    n_pre, d_min, w, t = _clashes(Xpre, ow, heavy)
    n_post = _clashes(Xpost, ow, heavy)[0]
    if d_min >= CLASH:
        raise RuntimeError(f"no water–protein clash < {CLASH} Å in solv_ions.gro (min {d_min:.2f})")
    center = (Xpre[w] + Xpre[t]) / 2.0
    t_res = pre[t]["resnr"]

    near = {pre[i]["resnr"] for i in heavy[np.linalg.norm(Xpre[heavy] - Xpre[w], axis=1) < PROT_R]}
    pidx = [i for i in np.where(prot)[0] if pre[i]["resnr"] in near]
    loc = {g: k for k, g in enumerate(pidx)}
    p_names = [pre[i]["atom"] for i in pidx]
    p_res = [pre[i]["resnr"] for i in pidx]
    p_el = [str(elems[i]) for i in pidx]
    residues = []
    for i in pidx:
        if not residues or residues[-1]["id"] != pre[i]["resnr"]:
            residues.append({"id": pre[i]["resnr"], "name": pre[i]["resname"],
                             "isTarget": pre[i]["resnr"] == t_res})

    wsel = ow[np.linalg.norm(Xpre[ow] - Xpre[w], axis=1) < WAT_R]
    w_atoms = np.array([[o, o + 1, o + 2] for o in wsel]).ravel()
    # Pre-EM: real OW, all waters with the same orientation (bisector away from the carbonyl).
    c_idx = next((i for i in pidx if pre[i]["resnr"] == t_res and pre[i]["atom"] == "C"), None)
    u = _unit(Xpre[w] - Xpre[t])
    co = Xpre[t] - Xpre[c_idx] if c_idx is not None else np.array([1.0, 0.0, 0.0])
    v = np.cross(u, co)
    v = _unit(v if np.linalg.norm(v) > 1e-6 else np.cross(u, [0.0, 0.0, 1.0]))
    half = np.radians(HOH_DEG / 2.0)
    h1, h2 = R_OH * (np.cos(half) * u + np.sin(half) * v), R_OH * (np.cos(half) * u - np.sin(half) * v)
    W_pre = np.array([[Xpre[o], Xpre[o] + h1, Xpre[o] + h2] for o in wsel]).reshape(-1, 3)

    # Post-EM hydrogen bonds involving at least one water (all coordinates from em.gro).
    wpos = {int(g): k for k, g in enumerate(w_atoms)}
    ref = lambda g: ["w", wpos[g]] if g in wpos else ["p", loc[g]]  # noqa: E731
    donors = [(o, o + d) for o in wsel for d in (1, 2)]
    for i in pidx:
        if elems[i] != "H":
            continue
        cand = [j for j in pidx if pre[j]["resnr"] == pre[i]["resnr"] and elems[j] != "H"]
        j = min(cand, key=lambda j: np.linalg.norm(Xpost[j] - Xpost[i]))
        if elems[j] in ("N", "O") and np.linalg.norm(Xpost[j] - Xpost[i]) < 1.25:
            donors.append((j, i))
    acceptors = list(wsel) + [i for i in pidx if elems[i] in ("N", "O")]
    mol = lambda g: ("w", wpos[g] // 3) if g in wpos else ("p", int(g))  # noqa: E731
    hbonds = []
    for D, H in donors:
        for A in acceptors:
            if mol(A) == mol(D) or (D not in wpos and A not in wpos):
                continue
            dDA, dHA = np.linalg.norm(Xpost[A] - Xpost[D]), np.linalg.norm(Xpost[A] - Xpost[H])
            if not (2.35 <= dDA <= 3.25 and dHA <= 2.35):
                continue
            a, b = Xpost[D] - Xpost[H], Xpost[A] - Xpost[H]
            ang = np.degrees(np.arccos(np.clip(a @ b / (np.linalg.norm(a) * np.linalg.norm(b)), -1, 1)))
            if ang >= 130.0:
                hbonds.append({"donor": ref(D), "h": ref(H), "acceptor": ref(A),
                               "dDA": round(float(dDA), 2), "dHA": round(float(dHA), 2),
                               "angle": round(float(ang), 1), "isPrimary": bool(D == w and A == t)})

    out = {"meta": {"units": "Å", "center": round_flat(center, 3), "clashCutoff": CLASH,
                    "proteinRadius": PROT_R, "waterRadius": WAT_R,
                    "waterGeometry": {"rOH": R_OH, "angleHOH": HOH_DEG},
                    "hbondCriteria": {"dDA": [2.35, 3.25], "dHAmax": 2.35, "angleMin": 130.0}},
           "target": {"resId": t_res, "resName": pre[t]["resname"], "atom": pre[t]["atom"], "index": loc[t]},
           "clashWater": {"resId": pre[w]["resnr"], "index": int(np.where(wsel == w)[0][0])},
           "clashDistPre": round(d_min, 2),
           "distPost": round(float(np.linalg.norm(Xpost[w] - Xpost[t])), 2),
           "clashCountPre": n_pre, "clashCountPost": n_post,
           "proteinResidues": residues,
           "proteinAtoms": {"resId": p_res, "name": p_names, "elem": p_el,
                            "coordsPre": round_flat(Xpre[pidx] - center, 3),
                            "coordsPost": round_flat(Xpost[pidx] - center, 3)},
           "proteinBonds": find_bonds(Xpre[pidx], p_el, p_res, p_names),
           "waterResIds": [pre[o]["resnr"] for o in wsel],
           "watersPre": round_flat(W_pre - center, 3),
           "watersPost": round_flat(Xpost[w_atoms] - center, 3),
           "hbondsPost": hbonds}
    write_json(str(out_dir / "em_clash.json"), out)


# ----------------------------------------------------------------------------- analysis
SUMMARY_250PS = {  # guida/08-analisi.md, tabella di confronto
    "rmsdBackboneMean": 0.073, "rmsdBackboneSecondHalf": [0.075, 0.009],
    "rmsdJz4Mean": 0.114, "rmsdJz4SecondHalf": [0.118, 0.033],
    "rmsfPocket": 0.057, "rmsfRest": 0.077, "hbOccupancyPct": 38.0,
    "hbDistMean": 0.306, "pocketCount": 20, "frames": 125}


def _sub(a: np.ndarray, n: int = 126) -> np.ndarray:
    return a[np.unique(np.linspace(0, len(a) - 1, min(n, len(a))).round().astype(int))]


def bake_analysis(repo: Path, out_dir: Path) -> None:
    ana = repo / "reference" / "analysis"
    rb = read_xvg(str(ana / "rmsd_backbone.xvg"))
    rj = read_xvg(str(ana / "rmsd_jz4.xvg"))
    rf = read_xvg(str(ana / "rmsf_residue.xvg"))
    hn = read_xvg(str(ana / "hbnum.xvg"))
    hd = read_xvg(str(ana / "hbdist.xvg"))
    pocket = sorted({int(float(t)) for t in (ana / "pocket.txt").read_text().split()})

    sel = np.isin(rf[:, 0].astype(int), pocket)
    half = lambda y: [round(float(y[len(y) // 2:].mean()), 3), round(float(y[len(y) // 2:].std()), 3)]  # noqa: E731
    nz = hd[hd[:, 1] > 0]
    summary5ns = {
        "rmsdBackboneMean": round(float(rb[:, 1].mean()), 3), "rmsdBackboneSecondHalf": half(rb[:, 1]),
        "rmsdJz4Mean": round(float(rj[:, 1].mean()), 3), "rmsdJz4SecondHalf": half(rj[:, 1]),
        "rmsfPocket": round(float(rf[sel, 1].mean()), 3), "rmsfRest": round(float(rf[~sel, 1].mean()), 3),
        "hbOccupancyPct": round(float(100.0 * (hn[:, 1] > 0).mean()), 1),
        "hbDistMean": round(float((hd[:, 0] * hd[:, 1]).sum() / hd[:, 1].sum()), 3),
        "pocketCount": len(pocket), "frames": len(hn)}

    s_rb, s_rj, s_hn = _sub(rb), _sub(rj), _sub(hn)
    out = {"meta": {"units": {"distance": "nm", "time": "ns"}, "source": "reference/analysis"},
           "rmsdBackbone": {"t": round_flat(s_rb[:, 0], 3), "y": round_flat(s_rb[:, 1], 4)},
           "rmsdJz4": {"t": round_flat(s_rj[:, 0], 3), "y": round_flat(s_rj[:, 1], 4)},
           "hbnum": {"t": round_flat(s_hn[:, 0] / 1000.0, 3), "y": [int(v) for v in s_hn[:, 1]]},
           "rmsf": {"resId": [int(v) for v in rf[:, 0]], "y": round_flat(rf[:, 1], 4)},
           "hbdist": {"r": round_flat(nz[:, 0], 4), "p": round_flat(nz[:, 1], 5)},
           "pocketResidues": pocket, "summary250ps": SUMMARY_250PS, "summary5ns": summary5ns}
    write_json(str(out_dir / "analysis_5ns.json"), out)
