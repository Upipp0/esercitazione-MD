"""Pagina 08: i pannelli molecolari dell'analisi.

   pymol -cq fig_analisi_mol.py -- <primo.pdb> <ultimo.pdb> <rmsf_residue.xvg> <cartella_img>

Produce:
  _an_rmsd.png     primo e ultimo fotogramma sovrapposti
  _an_rmsf.png     la proteina ingrossata dove si muove di più
  08-contatti.png  vista 3D pulita della tasca + mappa 2D dei contatti del ligando
"""
import math
import os
import sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(sys.argv[0])))
from pymol import cmd
import comune

primo, ultimo, rmsf_xvg, odir = sys.argv[1:5]

# ==========================================================================
# _an_rmsd.png -- che cosa misura l'RMSD
# ==========================================================================
comune.scena()
cmd.load(primo, "primo")
cmd.load(ultimo, "ultimo")
cmd.hide("everything")

cmd.align("ultimo and name CA", "primo and name CA")

for og, col in (("primo", "c_proteina"), ("ultimo", "c_blu")):
    cmd.show("cartoon", f"{og} and polymer")
    cmd.color(col, f"{og} and polymer")
    cmd.show("sticks", f"{og} and resn JZ4 and not hydro")
cmd.color("grey70", "primo and resn JZ4 and elem C")
cmd.color("c_arancio", "ultimo and resn JZ4 and elem C")
cmd.set("stick_radius", 0.17, "resn JZ4")
cmd.show("spheres", "resn JZ4")
cmd.set("sphere_scale", 0.55, "resn JZ4")
cmd.set("cartoon_transparency", 0.35, "primo")

cmd.orient("primo and polymer")
cmd.turn("y", -95)
cmd.zoom("primo and polymer", 1.5)
comune.rendi(os.path.join(odir, "_an_rmsd.png"), 1150, 1050)

# ==========================================================================
# _an_rmsf.png -- dove si muove
# ==========================================================================
cmd.delete("all")
comune.scena()
cmd.load(ultimo, "prot")
cmd.hide("everything")

rmsf = {}
for riga in open(rmsf_xvg):
    riga = riga.strip()
    if not riga or riga[0] in "#@&":
        continue
    try:
        res, val = riga.split()[:2]
        rmsf[int(float(res))] = float(val)
    except ValueError:
        continue
print("letti", len(rmsf), "residui dal file RMSF")

cmd.alter("prot and polymer", "b = rmsf.get(int(resi), 0.0)", space={"rmsf": rmsf})
cmd.show("cartoon", "prot and polymer")
cmd.cartoon("putty", "prot and polymer")
cmd.set("cartoon_putty_scale_min", 0.5)
cmd.set("cartoon_putty_scale_max", 3.5)
cmd.set("cartoon_putty_radius", 0.35)
cmd.set("cartoon_putty_transform", 0)
cmd.spectrum("b", "blue_white_orange", "prot and polymer and name CA")
cmd.show("spheres", "prot and resn JZ4")
cmd.color("c_acqua", "prot and resn JZ4")
cmd.set("sphere_scale", 0.8, "prot and resn JZ4")

cmd.orient("prot and polymer")
cmd.turn("y", -95)
cmd.zoom("prot and polymer", 1.5)
comune.rendi(os.path.join(odir, "_an_rmsf.png"), 1150, 1050)

# ==========================================================================
# 08-contatti.png -- vista 3D pulita (A) + schema 2D dei contatti (B)
# ==========================================================================
cmd.delete("all")
comune.scena()
cmd.set_color("c_idrof", [0.80, 0.58, 0.14])    # ocra caldo per contatti idrofobici
cmd.load(ultimo, "f")
cmd.hide("everything")

# Trova i contatti idrofobici C...C entro 4.2 A (senza C legati a N/O)
tasca = "byres (polymer within 4.5 of resn JZ4)"
lig_c = "resn JZ4 and elem C and not (neighbor elem O)"
prot_c = f"({tasca}) and elem C and not (neighbor (elem N+O))"
coppie = cmd.find_pairs(lig_c, prot_c, cutoff=4.2)

# Per ogni residuo idrofobico teniamo la coppia C...C piu corta (pulita, zero grovigli!)
miglior_per_res = {}
conteggio_res = {}
for (_, i1), (_, i2) in coppie:
    d = cmd.get_distance(f"index {i1}", f"index {i2}")
    a2 = cmd.get_model(f"index {i2}").atom[0]
    a1 = cmd.get_model(f"index {i1}").atom[0]
    key = (a2.resn, int(a2.resi))
    conteggio_res[key] = conteggio_res.get(key, 0) + 1
    if key not in miglior_per_res or d < miglior_per_res[key][0]:
        miglior_per_res[key] = (d, i1, i2, a1.name, a2.name)

residui_idrof = sorted(miglior_per_res.keys(), key=lambda k: miglior_per_res[k][0])
resi_str = "+".join(str(r) for _, r in residui_idrof if r not in (99, 102))

# Sfondo: cartoon molto tenue per il contesto delle eliche
cmd.show("cartoon", "polymer")
cmd.set("cartoon_transparency", 0.87)
cmd.color("c_proteina", "polymer")

# Solo le CATENE LATERALI (+ CA) dei residui idrofobici realmente a contatto:
# elimina il groviglio dello scheletro peptidico!
if resi_str:
    sel_idrof = f"resi {resi_str} and not hydro and not name N+C+O"
    cmd.show("sticks", sel_idrof)
    cmd.color("grey62", f"({sel_idrof}) and elem C")
    cmd.set("stick_radius", 0.12, sel_idrof)

# I due siti mutati (Gln102 e Ala99) in blu deciso; per Ala99 mostriamo anche
# il carbonile di backbone (C=O) che puo accettare un legame a idrogeno.
cmd.show("sticks", "resi 102 and not hydro and not name N+C+O")
cmd.show("sticks", "resi 99 and not hydro")
cmd.color("c_blu", "resi 99+102 and elem C")
cmd.color("c_rosso", "resi 99+102 and elem O")
cmd.color("c_blu", "resi 99+102 and elem N")
cmd.set("stick_radius", 0.18, "resi 99+102")

# Il ligando JZ4 in arancione vivo al centro
cmd.show("sticks", "resn JZ4 and (not hydro or name H11)")
cmd.color("c_arancio", "resn JZ4 and elem C")
cmd.color("c_rosso", "resn JZ4 and elem O")
cmd.color("grey96", "resn JZ4 and name H11")
cmd.set("stick_radius", 0.21, "resn JZ4")

# Legame a idrogeno principale (attivo in questo frame: OAB -> Gln102 OE1)
d_gln = cmd.get_distance("resn JZ4 and name OAB", "resi 102 and name OE1")
d_ala = cmd.get_distance("resn JZ4 and name OAB", "resi 99 and name O")
cmd.distance("hb_gln", "resn JZ4 and name OAB", "resi 102 and name OE1")
cmd.color("c_acqua", "hb_gln")
cmd.set("dash_radius", 0.085, "hb_gln")
cmd.set("dash_gap", 0.22, "hb_gln")
cmd.hide("labels", "hb_gln")

# Accettore secondario (Ala99 O): tratteggio piu fine
cmd.distance("hb_ala", "resn JZ4 and name OAB", "resi 99 and name O")
cmd.color("c_acqua_pale", "hb_ala")
cmd.set("dash_radius", 0.045, "hb_ala")
cmd.set("dash_gap", 0.34, "hb_ala")
cmd.hide("labels", "hb_ala")

# Un tratteggio idrofobico nitido (ocra) per ogni residuo apolare a contatto
for n, (key, (d, i1, i2, _, _)) in enumerate(miglior_per_res.items()):
    if key[1] == 99:
        continue
    cmd.distance(f"ph{n}", f"index {i1}", f"index {i2}")
    cmd.color("c_idrof", f"ph{n}")
    cmd.set("dash_radius", 0.055, f"ph{n}")
    cmd.set("dash_gap", 0.30, f"ph{n}")
    cmd.hide("labels", f"ph{n}")

# Vista pulita di faccia sull'anello del ligando (margine ampio per le etichette)
cmd.orient("resn JZ4 and name C7+C8+C9+C10+C11+C12")
cmd.turn("y", 18)
cmd.turn("x", -10)
cmd.zoom("resn JZ4", 9.6)
cmd.clip("slab", 65)

# Etichette periferiche collocate con precisione nello spazio bianco attorno ai residui
cmd.set("label_size", 21)
cmd.set("label_outline_color", "white")
etichette_fisse = {
    102: ("resi 102 and name CB", "Gln102", (-2.2, -2.5, 5.0), "c_blu"),
    99:  ("resi 99 and name CB",  "Ala99",  (3.6, -1.0, 5.0),  "c_blu"),
    114: ("resi 114 and name CZ", "Phe114", (-0.2, 2.6, 5.0),  "grey25"),
    153: ("resi 153 and name CZ", "Phe153", (-2.8, 2.2, 5.0),  "grey25"),
    121: ("resi 121 and name CD2","Leu121", (2.8, 1.8, 5.0),   "grey25"),
    118: ("resi 118 and name CG", "Leu118", (5.2, 1.5, 5.0),   "grey25"),
    78:  ("resi 78 and name CG1", "Ile78",  (2.8, -2.4, 5.0),  "grey25"),
    84:  ("resi 84 and name CD2", "Leu84",  (-3.2, -1.2, 5.0), "grey25"),
}
for r_id, (sel, testo, pos, col) in etichette_fisse.items():
    if cmd.count_atoms(sel):
        cmd.label(sel, f'"{testo}"')
        cmd.set("label_position", pos, sel)
        cmd.set("label_color", col, sel)

a_3d = os.path.join(odir, "_contatti_3d.png")
comune.rendi(a_3d, 1300, 1150)

# ==========================================================================
# Pannello B: mappa 2D pulita dei contatti (LigPlot-style) calcolata dal PDB
# ==========================================================================
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch
import grafici as g

# Proietta il ligando sul proprio piano dell'anello aromatico
anello_nomi = ["C7", "C8", "C9", "C10", "C12", "C11"]
anello_c = np.array([cmd.get_atom_coords(f"resn JZ4 and name {n}") for n in anello_nomi])
centro_an = anello_c.mean(axis=0)
# Base 2D nel piano dell'anello: x verso C12-C13, y verso C10-OAB
p_c10 = np.array(cmd.get_atom_coords("resn JZ4 and name C10"))
p_oab = np.array(cmd.get_atom_coords("resn JZ4 and name OAB"))
p_c12 = np.array(cmd.get_atom_coords("resn JZ4 and name C12"))
p_c13 = np.array(cmd.get_atom_coords("resn JZ4 and name C13"))

u_x = p_c13 - p_c12
u_x /= np.linalg.norm(u_x)
v_tmp = p_oab - p_c10
n_ring = np.cross(u_x, v_tmp)
n_ring /= np.linalg.norm(n_ring)
u_y = np.cross(n_ring, u_x)
u_y /= np.linalg.norm(u_y)

def to_2d(p3):
    v = np.asarray(p3) - centro_an
    return np.array([np.dot(v, u_x), np.dot(v, u_y)])

# Struttura 2D pulita e idealizzata del 2-propilfenolo (JZ4) al centro:
# anello benzenico regolare a sinistra, catena propilica zig-zag a destra, -OH in alto.
R_HEX = 1.28
cx_r, cy_r = -1.05, -0.15
def v_hex(deg):
    rad = math.radians(deg)
    return np.array([cx_r + R_HEX * math.cos(rad), cy_r + R_HEX * math.sin(rad)])

lig_atoms = {
    "C12": v_hex(0),
    "C10": v_hex(60),
    "C9":  v_hex(120),
    "C8":  v_hex(180),
    "C7":  v_hex(240),
    "C11": v_hex(300),
}
lig_atoms["OAB"] = lig_atoms["C10"] + 1.15 * np.array([math.cos(math.radians(60)),
                                                      math.sin(math.radians(60))])
lig_atoms["C13"] = lig_atoms["C12"] + np.array([1.22, 0.0])
lig_atoms["C14"] = lig_atoms["C13"] + 1.22 * np.array([math.cos(math.radians(52)),
                                                       math.sin(math.radians(52))])
lig_atoms["C4"]  = lig_atoms["C14"] + 1.22 * np.array([math.cos(math.radians(-42)),
                                                       math.sin(math.radians(-42))])

shift = np.mean([to_2d(cmd.get_atom_coords(f"resn JZ4 and name {n}")) for n in anello_nomi], axis=0)

fig, ax = plt.subplots(figsize=(7.0, 6.1))
fig.patch.set_facecolor("white")
g.pulisci(ax)
ax.set_aspect("equal")
ax.set_xlim(-7.8, 7.8)
ax.set_ylim(-6.9, 6.9)

# Disegna i legami del 2-propilfenolo (JZ4) al centro
LEGAMI_JZ4 = [
    ("C7", "C8"), ("C8", "C9"), ("C9", "C10"), ("C10", "C12"),
    ("C12", "C11"), ("C11", "C7"),
    ("C10", "OAB"),
    ("C12", "C13"), ("C13", "C14"), ("C14", "C4"),
]
for a1, a2 in LEGAMI_JZ4:
    p1, p2 = lig_atoms[a1], lig_atoms[a2]
    col = g.ROSSO if "OAB" in (a1, a2) else g.ARANCIO
    ax.plot([p1[0], p2[0]], [p1[1], p2[1]], color=col, linewidth=3.4,
            solid_capstyle="round", zorder=4)

# Cerchio aromatico tratteggiato dentro l'anello + nome "JZ4" nitido al centro
rc = np.array([cx_r, cy_r])
ax.add_patch(plt.Circle(rc, 0.80, facecolor="white", edgecolor=g.ARANCIO,
                        linewidth=1.6, linestyle="--", zorder=4))
ax.text(rc[0], rc[1], "JZ4", ha="center", va="center",
        fontsize=9.5, fontweight="bold", color=g.ARANCIO, zorder=6)

# Nodi atomici del ligando
for nm, pos in lig_atoms.items():
    if nm == "OAB":
        ax.plot(pos[0], pos[1], "o", color=g.ROSSO, markersize=14,
                markeredgecolor="white", markeredgewidth=1.2, zorder=6)
        ax.text(pos[0], pos[1], "OH", ha="center", va="center",
                fontsize=7.4, fontweight="bold", color="white", zorder=7)
    else:
        ax.plot(pos[0], pos[1], "o", color=g.ARANCIO, markersize=6.5,
                markeredgecolor="white", markeredgewidth=0.7, zorder=5)

# Prepara i nodi dei residui attorno al ligando con angoli reali ben spaziati
nodi = []
# 1) Gln102 (H-bond principale)
p_gln = to_2d(cmd.get_atom_coords("resi 102 and name OE1")) - shift
nodi.append({
    "label": "Gln102\n(mut. M102Q)",
    "tipo": "hbond",
    "ang": math.atan2(p_gln[1], p_gln[0]),
    "target": lig_atoms["OAB"],
    "dist": f"{d_gln:.2f} Å",
})
# 2) Ala99 (accettore secondario C=O + contatto idrofobico)
p_ala = to_2d(cmd.get_atom_coords("resi 99 and name CB")) - shift
nodi.append({
    "label": "Ala99\n(mut. L99A)",
    "tipo": "hbond_sec",
    "ang": math.atan2(p_ala[1], p_ala[0]),
    "target": lig_atoms["OAB"],
    "dist": "C=O / CH₃",
})
# 3) Residui idrofobici (fino a 6)
for (resn, resi) in residui_idrof:
    if resi in (99, 102):
        continue
    d_min, i1, i2, nm_lig, nm_prot = miglior_per_res[(resn, resi)]
    p_r = to_2d(cmd.get_atom_coords(f"index {i2}")) - shift
    nodi.append({
        "label": f"{resn.capitalize()}{resi}\n({d_min:.1f} Å)",
        "tipo": "idrof",
        "ang": math.atan2(p_r[1], p_r[0]),
        "target": lig_atoms.get(nm_lig, rc),
        "dist": f"{d_min:.1f} Å",
    })
    if len(nodi) >= 8:
        break

# Ordina i nodi per angolo reale attorno a JZ4 e distribuiscili uniformemente
# sull'ellisse partendo da Gln102 vicino all'OH (in alto): zero sovrapposizioni!
nodi.sort(key=lambda d: d["ang"])
N = len(nodi)
# Ruota la lista cosi Gln102 e il primo (posizionato a +75 deg, proprio sopra -OH)
i_gln = next((i for i, d in enumerate(nodi) if d["tipo"] == "hbond"), 0)
nodi = nodi[i_gln:] + nodi[:i_gln]
angs = np.linspace(math.radians(72), math.radians(72) + 2.0 * math.pi, N, endpoint=False)

R_BADGE_X, R_BADGE_Y = 5.45, 4.75
for nd, th in zip(nodi, angs):
    bx, by = R_BADGE_X * math.cos(th), R_BADGE_Y * math.sin(th)
    tx, ty = nd["target"]
    if nd["tipo"] == "hbond":
        ax.plot([tx, bx], [ty, by], color=g.ACQUA, linewidth=2.4,
                linestyle="--", zorder=2)
        mx, my = 0.48 * tx + 0.52 * bx, 0.48 * ty + 0.52 * by
        ax.text(mx, my, nd["dist"], ha="center", va="center",
                fontsize=8.6, fontweight="bold", color="#008a6e",
                bbox=dict(facecolor="white", edgecolor=g.ACQUA, lw=0.9, pad=1.8), zorder=8)
        bg, ec, tc = "#e8f2fd", g.BLU, g.BLU
    elif nd["tipo"] == "hbond_sec":
        ax.plot([tx, bx], [ty, by], color=g.ACQUA, linewidth=1.4,
                linestyle=":", zorder=2)
        bg, ec, tc = "#e8f2fd", g.BLU, g.BLU
    else:
        ax.plot([tx, bx], [ty, by], color="#c98e1e", linewidth=1.5,
                linestyle=":", zorder=2)
        bg, ec, tc = "#faf6ee", "#c98e1e", "#5a4618"

    bw, bh = 2.95, 1.24
    ax.add_patch(FancyBboxPatch((bx - bw / 2, by - bh / 2), bw, bh,
                                boxstyle="round,pad=0.06,rounding_size=0.25",
                                facecolor=bg, edgecolor=ec, linewidth=1.5, zorder=6))
    ax.text(bx, by, nd["label"], ha="center", va="center",
            fontsize=8.6, fontweight="bold", color=tc, linespacing=1.18, zorder=7)

# Legenda compatta in fondo al pannello 2D
ax.plot([-6.8, -5.7], [-6.25, -6.25], color=g.ACQUA, lw=2.4, ls="--")
ax.text(-5.5, -6.25, "legame a idrogeno (61% sui 5 ns)", va="center", ha="left",
        fontsize=8.4, color=g.INCHIOSTRO)
ax.plot([0.9, 2.0], [-6.25, -6.25], color="#c98e1e", lw=1.8, ls=":")
ax.text(2.2, -6.25, "contatti idrofobici C···C (< 4,2 Å)", va="center", ha="left",
        fontsize=8.4, color=g.INCHIOSTRO)

b_2d = os.path.join(odir, "_contatti_2d.png")
g.salva(fig, b_2d, dpi=185)

# Componi i due pannelli (3D a sinistra, schema 2D a destra) con la stessa altezza
from PIL import Image
im_a = Image.open(a_3d).convert("RGB")
im_b = Image.open(b_2d).convert("RGB")
im_b = im_b.resize((int(im_b.width * im_a.height / im_b.height), im_a.height), Image.LANCZOS)
im_b.save(b_2d)

comune.componi(
    [(a_3d, "A. La tasca di legame in 3D"),
     (b_2d, "B. Mappa 2D delle interazioni")],
    os.path.join(odir, "08-contatti.png"),
    colonne=2,
    didascalie=[
        "Solo le catene laterali a contatto diretto: ligando (arancione), residui mutati\n"
        "(blu) e corona idrofobica (grigio) con legame a idrogeno (verde) e contatti C···C (ocra).",
        "Riassunto schematico del sito: l'ossidrile forma il legame a idrogeno con Gln102\n"
        "(e talvolta Ala99), mentre sei residui apolari intrappolano stabilmente il ligando.",
    ],
    didascalia_h=88,
)
os.remove(a_3d)
os.remove(b_2d)
