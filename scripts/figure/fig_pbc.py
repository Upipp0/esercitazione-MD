"""Pagina 04: la scatola, le condizioni al contorno periodiche, il solvente.

   pymol -cq fig_pbc.py -- <box.gro> <compatto.gro> <cartella_img>

Produce due immagini:
  04-scatola.png   la scatola vuota e la stessa riempita d'acqua semitrasparente
  04-pbc.png       tassellazione periodica continua (senza vuoti) + singola scatola
                   con raggio di taglio e atomi complementari attraverso il bordo
"""
import os
import sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(sys.argv[0])))
from pymol import cmd
import comune

box, compatto, odir = sys.argv[1], sys.argv[2], sys.argv[3]


def soluto():
    cmd.show("cartoon", "polymer")
    cmd.color("grey45", "polymer")           # grigio piu deciso per emergere attraverso l'acqua
    cmd.show("spheres", "resn JZ4")
    cmd.color("c_arancio", "resn JZ4 and elem C")
    cmd.color("c_rosso", "resn JZ4 and elem O")
    cmd.set("sphere_scale", 1.15, "resn JZ4")


# ==========================================================================
# 04-scatola.png -- scatola vuota + scatola piena con solvente trasparente
# ==========================================================================
comune.scena()
cmd.set("transparency_mode", 2)
cmd.load(compatto, "piena")
cmd.hide("everything")
soluto()

# Solvente semitrasparente: si distingue il dodecaedro rombico ma la proteina
# e il ligando restano ben visibili al centro.
cmd.set_color("c_acqua_box", [0.54, 0.74, 0.92])
cmd.show("spheres", "resn SOL and name OW")
cmd.color("c_acqua_box", "resn SOL")
cmd.set("sphere_scale", 0.36, "resn SOL")
cmd.set("sphere_transparency", 0.70, "resn SOL")

cmd.show("spheres", "resn NA or resn CL")
cmd.color("c_viola", "resn NA")
cmd.color("c_acqua", "resn CL")
cmd.set("sphere_scale", 0.52, "resn NA or resn CL")
cmd.set("sphere_transparency", 0.15, "resn NA or resn CL")

cmd.orient("polymer")
cmd.turn("y", 15)
cmd.zoom("piena", 12.0)
cmd.clip("slab", 260)
vista = cmd.get_view()
b = os.path.join(odir, "_box_b.png")
comune.rendi(b, 1250, 1150)

# Estraiamo anche le coordinate CA della proteina e del ligando per 04-pbc.png
ca_coords = []
cmd.iterate_state(1, "polymer and name CA", "ca_coords.append((x, y, z))",
                  space={"ca_coords": ca_coords})
lig_coords = []
cmd.iterate_state(1, "resn JZ4 and not hydro", "lig_coords.append((x, y, z))",
                  space={"lig_coords": lig_coords})
ca_arr = np.array(ca_coords)
lig_arr = np.array(lig_coords)

cmd.delete("all")
comune.scena()
cmd.set_color("c_cella", [0.22, 0.56, 0.85])
cmd.set("cell_color", "c_cella")
cmd.load(box, "vuota")
cmd.hide("everything")
soluto()
cmd.show("cell")
# Usa esattamente la stessa vista (scala identica!) del pannello B, centrata
# sulla cella completa cosi nessun vertice viene tagliato fuori.
cmd.set_view(vista)
cmd.clip("slab", 280)
a = os.path.join(odir, "_box_a.png")
comune.rendi(a, 1250, 1150)

comune.componi(
    [(a, "A. Dopo gmx editconf"), (b, "B. Dopo gmx solvate e gmx genion")],
    os.path.join(odir, "04-scatola.png"),
    didascalie=[
        "2 636 atomi: proteina e ligando al centro della scatola vuota.\n"
        "Le linee mostrano la cella triclina memorizzata da GROMACS.",
        "33 382 atomi: l'acqua (semitrasparente) mostra la forma reale\n"
        "del dodecaedro rombico; al centro emergono proteina, ligando e ioni.",
    ],
    didascalia_h=88,
)
os.remove(a)
os.remove(b)

# ==========================================================================
# 04-pbc.png -- A: scatole connesse senza vuoti; B: raggio di taglio e atomi
#               complementari influenzati attraverso le PBC
# ==========================================================================
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Circle, Rectangle, FancyArrowPatch, Wedge
import grafici as g

# Proiezione 2D reale della nostra proteina (lisozima T4 + JZ4) scalata nella cella unitaria [0, 1] x [0, 1]
com = ca_arr.mean(axis=0)
# PCA per la proiezione piu leggibile della proteina
_, _, Vt = np.linalg.svd(ca_arr - com)
ca_2d = (ca_arr - com) @ Vt[:2].T
lig_2d = (lig_arr - com) @ Vt[:2].T
# Diametro proteina ~5.8 nm dentro una scatola ~7.85 nm -> scala su [0, 1]
scala = 1.0 / 78.5
ca_u = ca_2d * scala + np.array([0.5, 0.5])
lig_u = lig_2d * scala + np.array([0.5, 0.5])

fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(13.2, 6.2))
fig.patch.set_facecolor("white")

# --------------------------------------------------------------------------
# Pannello A: griglia periodica continua (3x3 scatole a contatto, zero vuoti)
# --------------------------------------------------------------------------
g.pulisci(ax1)
ax1.set_aspect("equal")
ax1.set_xlim(-0.08, 3.08)
ax1.set_ylim(-0.08, 3.08)
ax1.set_title("A. Scatole periodiche a contatto: nessun bordo",
              color=g.INCHIOSTRO, fontsize=12.5, fontweight="bold", loc="left", pad=10)

rng = np.random.default_rng(42)
# Genera molecole d'acqua nella cella unitaria fuori dalla sagoma della proteina
w_pts = []
while len(w_pts) < 42:
    pt = rng.uniform(0.05, 0.95, size=2)
    if np.min(np.linalg.norm(ca_u - pt, axis=1)) > 0.085:
        w_pts.append(pt)
w_pts = np.array(w_pts)

# Disegna le 9 celle connesse (confini condivisi)
for r in range(3):
    for c in range(3):
        is_c = (r == 1 and c == 1)
        bg = "#eef5fc" if is_c else "#f7f9fb"
        ax1.add_patch(Rectangle((c, r), 1.0, 1.0, facecolor=bg,
                                edgecolor="#b8c4d0", linewidth=1.1,
                                linestyle="--" if not is_c else "-", zorder=1))
        # Solvente nella cella (c, r)
        ax1.scatter(w_pts[:, 0] + c, w_pts[:, 1] + r, s=16,
                    color="#7ea9d6" if is_c else "#c4d4e4",
                    edgecolors="none", zorder=2)
        # Proteina + ligando
        ax1.plot(ca_u[:, 0] + c, ca_u[:, 1] + r,
                 color="#495462" if is_c else "#b5bec8",
                 linewidth=2.2 if is_c else 1.5, zorder=3)
        ax1.scatter(lig_u[:, 0] + c, lig_u[:, 1] + r, s=18 if is_c else 10,
                    color=g.ARANCIO if is_c else "#f0b99c",
                    edgecolors="none", zorder=4)

# Evidenzia la cella centrale
ax1.add_patch(Rectangle((1.0, 1.0), 1.0, 1.0, facecolor="none",
                        edgecolor=g.BLU, linewidth=2.6, zorder=6))
ax1.text(1.5, 2.04, "scatola simulata", ha="center", va="bottom",
         fontsize=9.5, fontweight="bold", color=g.BLU,
         bbox=dict(facecolor="white", edgecolor="none", pad=1.2), zorder=8)

# Particella che esce a destra ed entra identica da sinistra
p_exit = np.array([1.93, 1.76])
p_enter = np.array([1.07, 1.76])
ax1.scatter([p_exit[0], p_enter[0], p_exit[0] + 1.0 - 0.86],
            [p_exit[1], p_enter[1], p_exit[1]],
            s=0)
# Freccia uscita dal lato destro della cella centrale
ax1.plot(1.90, 1.78, "o", color=g.ROSSO, markersize=7.5, zorder=8)
ax1.add_patch(FancyArrowPatch((1.90, 1.78), (2.15, 1.78),
                              arrowstyle="-|>", mutation_scale=13,
                              color=g.ROSSO, linewidth=2.0, zorder=8))
# Freccia ingresso corrispondente dal lato sinistro della cella centrale
ax1.plot(0.90, 1.78, "o", color="#f2a6a6", markersize=6.5, zorder=7)
ax1.add_patch(FancyArrowPatch((0.90, 1.78), (1.15, 1.78),
                              arrowstyle="-|>", mutation_scale=13,
                              color=g.ROSSO, linewidth=2.0, zorder=8))
ax1.text(1.50, 1.86, "esce a destra → rientra a sinistra", ha="center", va="bottom",
         fontsize=8.2, color=g.ROSSO, fontweight="bold",
         bbox=dict(facecolor="white", edgecolor="none", alpha=0.90, pad=1.0), zorder=9)

# Distanza minima proteina - immagine (2d >= 2,0 nm)
x_p_max = ca_u[:, 0].max() + 1.0
x_p_next = ca_u[:, 0].min() + 2.0
y_mid = 1.24
ax1.add_patch(FancyArrowPatch((x_p_max, y_mid), (x_p_next, y_mid),
                              arrowstyle="<->", mutation_scale=11,
                              color=g.ACQUA, linewidth=1.8, zorder=9))
ax1.text(0.5 * (x_p_max + x_p_next), y_mid - 0.05, "2d ≥ 2,0 nm",
         ha="center", va="top", fontsize=8.5, fontweight="bold", color="#008a6e",
         bbox=dict(facecolor="white", edgecolor="none", alpha=0.88, pad=1.0), zorder=9)

# --------------------------------------------------------------------------
# Pannello B: una sola scatola — raggio di taglio e atomi complementari (PBC)
# --------------------------------------------------------------------------
g.pulisci(ax2)
ax2.set_aspect("equal")
ax2.set_xlim(-0.12, 1.32)
ax2.set_ylim(-0.08, 1.12)
ax2.set_title("B. Una sola scatola: interazioni attraverso il confine",
              color=g.INCHIOSTRO, fontsize=12.5, fontweight="bold", loc="left", pad=10)

# Scatola principale [0, 1] x [0, 1]
ax2.add_patch(Rectangle((0.0, 0.0), 1.0, 1.0, facecolor="#f4f8fd",
                        edgecolor=g.BLU, linewidth=2.5, zorder=1))
# Zona immagine fantasma appena oltre il bordo destro (per chiarire l'equivalenza)
ax2.add_patch(Rectangle((1.0, 0.0), 0.28, 1.0, facecolor="#fafafa",
                        edgecolor="#d2d8de", linewidth=1.0, linestyle=":", zorder=0))
ax2.text(1.14, 0.96, "immagine\nperiodica", ha="center", va="top",
         fontsize=8.2, color="#8c96a0", style="italic")

# Atomo di riferimento vicino al bordo destro e raggio di taglio
atomo_rif = np.array([0.89, 0.56])
R_CUT = 0.26

# Genera atomi nella scatola (piu densi vicino ai bordi sinistro e destro per chiarezza)
rng2 = np.random.default_rng(11)
atomi = []
# Qualche atomo garantito nella calotta destra e nella calotta complementare sinistra
garantiti = [
    [0.77, 0.68], [0.80, 0.44], [0.94, 0.72], [0.93, 0.40],   # vicini diretti a destra
    [0.04, 0.64], [0.06, 0.49], [0.10, 0.57], [0.03, 0.55],   # atomi complementari a sinistra!
    [0.09, 0.70], [0.05, 0.39],
]
for p in garantiti:
    atomi.append(p)
while len(atomi) < 75:
    pt = rng2.uniform(0.04, 0.96, size=2)
    if np.min(np.linalg.norm(ca_u - pt, axis=1)) > 0.075 and np.linalg.norm(pt - atomo_rif) > 0.06:
        atomi.append(pt)
atomi = np.array(atomi)

# Classifica gli atomi: diretti entro R_CUT, complementari via PBC (dx - 1), o fuori
d_dir = np.linalg.norm(atomi - atomo_rif, axis=1)
d_pbc = np.linalg.norm((atomi + np.array([1.0, 0.0])) - atomo_rif, axis=1)
diretti = d_dir <= R_CUT
complem = (d_pbc <= R_CUT) & (~diretti)
altri = (~diretti) & (~complem)

# Cerchio di taglio clippato alla scatola (lato destro)
clip_box = Rectangle((0.0, 0.0), 1.0, 1.0, transform=ax2.transData)
c_destra = Circle(atomo_rif, R_CUT, facecolor=g.ARANCIO, alpha=0.16,
                  edgecolor=g.ARANCIO, linewidth=2.0, zorder=2)
ax2.add_patch(c_destra)
c_destra.set_clip_path(clip_box)

# Parte che trabocca nell'immagine fantasma a destra (tratteggiata tenue)
clip_ghost = Rectangle((1.0, 0.0), 0.35, 1.0, transform=ax2.transData)
c_ghost = Circle(atomo_rif, R_CUT, facecolor=g.ACQUA, alpha=0.07,
                 edgecolor=g.ACQUA, linewidth=1.4, linestyle="--", zorder=2)
ax2.add_patch(c_ghost)
c_ghost.set_clip_path(clip_ghost)

# Calotta complementare avvolta sul lato SINISTRO della stessa scatola!
centro_wrap = atomo_rif - np.array([1.0, 0.0])
c_sinistra = Circle(centro_wrap, R_CUT, facecolor=g.ACQUA, alpha=0.22,
                    edgecolor=g.ACQUA, linewidth=2.1, linestyle="--", zorder=2)
ax2.add_patch(c_sinistra)
c_sinistra.set_clip_path(clip_box)

# Proteina e ligando al centro (leggermente attenuati per far risaltare le interazioni PBC)
ax2.plot(ca_u[:, 0], ca_u[:, 1], color="#9aa4b0", linewidth=2.0, zorder=3)
ax2.scatter(lig_u[:, 0], lig_u[:, 1], s=14, color="#f0a880", edgecolors="none", zorder=3)

# Disegna gli atomi
ax2.scatter(atomi[altri, 0], atomi[altri, 1], s=26, color="#c6d1dc", edgecolors="none", zorder=4)
ax2.scatter(atomi[diretti, 0], atomi[diretti, 1], s=44, color=g.ARANCIO,
            edgecolors="white", linewidths=0.7, zorder=5)
ax2.scatter(atomi[complem, 0], atomi[complem, 1], s=48, color=g.ACQUA,
            edgecolors="white", linewidths=0.8, zorder=6)

# Copie fantasma degli atomi complementari oltre il bordo destro
ax2.scatter(atomi[complem, 0] + 1.0, atomi[complem, 1], s=38, color=g.ACQUA,
            alpha=0.35, edgecolors="none", zorder=5)

# Atomo di riferimento
ax2.scatter([atomo_rif[0]], [atomo_rif[1]], s=135, color=g.ROSSO,
            edgecolors="white", linewidths=1.5, zorder=8)

# Raggio r_taglio disegnato nitidamente verso l'alto-sinistra (spazio libero)
ang = np.radians(138)
ax2.annotate("", xy=atomo_rif + R_CUT * np.array([np.cos(ang), np.sin(ang)]),
             xytext=atomo_rif,
             arrowprops=dict(arrowstyle="-|>", color=g.ROSSO, lw=1.6), zorder=8)
ax2.text(atomo_rif[0] - 0.10, atomo_rif[1] + 0.13, "$r_{taglio}$",
         fontsize=10.5, fontweight="bold", color=g.ROSSO, ha="right",
         bbox=dict(facecolor="#fdeee5", edgecolor="none", alpha=0.85, pad=0.8), zorder=9)

# Freccia curva verso l'alto (sopra la proteina!) dalla zona destra alla calotta sinistra
ax2.add_patch(FancyArrowPatch((1.09, 0.72), (0.08, 0.72),
                              arrowstyle="-|>", mutation_scale=13,
                              connectionstyle="arc3,rad=0.22",
                              color=g.ACQUA, linewidth=1.8, linestyle="--", zorder=8))
ax2.text(0.56, 0.91, "stessi atomi via PBC (lato opposto)",
         ha="center", va="bottom", fontsize=8.8, fontweight="bold", color="#008a6e",
         bbox=dict(facecolor="white", edgecolor="none", alpha=0.92, pad=1.5), zorder=9)

# Etichette pulite in basso/lati
ax2.annotate("atomo vicino\nal bordo", xy=atomo_rif, xytext=(0.64, 0.18),
             ha="center", va="top", fontsize=8.8, fontweight="bold", color=g.ROSSO,
             arrowprops=dict(arrowstyle="-|>", color=g.ROSSO, lw=1.2), zorder=9)
ax2.annotate("atomi complementari\ninfluenzati (PBC)", xy=(0.06, 0.49), xytext=(0.24, 0.18),
             ha="center", va="top", fontsize=8.8, fontweight="bold", color="#008a6e",
             arrowprops=dict(arrowstyle="-|>", color=g.ACQUA, lw=1.2), zorder=9)

# Legenda compatta in fondo alla figura
fig.suptitle("Condizioni al contorno periodiche (PBC) e convenzione dell'immagine minima",
             x=0.015, y=0.985, ha="left", color=g.INCHIOSTRO, fontsize=13.5, fontweight="bold")
fig.text(0.015, 0.015,
         "A: le celle si ripetono senza soluzione di continuità nello spazio; un atomo che esce da una faccia rientra da quella opposta, "
         "eliminando l'interfaccia col vuoto.\n"
         "B: un atomo vicino al bordo (rosso) interagisce entro r_taglio sia con i vicini sullo stesso lato (arancione) sia con gli atomi "
         "del lato complementare opposto (verde).",
         fontsize=9.6, color=g.ATTENUATO, va="bottom")
fig.tight_layout(rect=(0, 0.09, 1, 0.94))
g.salva(fig, os.path.join(odir, "04-pbc.png"), dpi=175)
