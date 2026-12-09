"""Pagina 02: i quattro tipi di termine che compongono una topologia.

   pymol -cq fig_topologia.py -- <complex.gro> <cartella_img>

Tutti e quattro i termini sono mostrati sulla stessa catena propilica del
ligando — C12–C13–C14–C4 — ruotata in modo che i quattro atomi siano ben
separati nello schermo e tutte le linee di misura (legame, angolo, diedro e
coppia 1-4) risultino completamente visibili.
"""
import os
import sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(sys.argv[0])))
from pymol import cmd
import comune

gro, odir = sys.argv[1], sys.argv[2]
A1, A2, A3, A4 = "C12", "C13", "C14", "C4"


def atomo(nome):
    return f"resn JZ4 and name {nome}"


comune.scena()
cmd.load(gro, "sys")
cmd.hide("everything")

# Solo il ligando: idrogeni piu sottili cosi non oscurano le misure.
cmd.show("sticks", "resn JZ4")
cmd.color("grey72", "resn JZ4 and elem C")
cmd.color("grey90", "resn JZ4 and elem H")
cmd.color("c_rosso", "resn JZ4 and elem O")
cmd.set("stick_radius", 0.12, "resn JZ4")
cmd.set("stick_h_scale", 0.60)

# I quattro atomi protagonisti in evidenza.
quattro = " or ".join(atomo(n) for n in (A1, A2, A3, A4))
cmd.show("spheres", quattro)
cmd.set("sphere_scale", 0.23, quattro)
cmd.color("c_blu", quattro)

# Calcola una vista ottimale partendo dal piano della catena C12-C13-C14-C4:
# asse x lungo C12 -> C4, normale z inclinata rispetto al piano zig-zag
# in modo che angolo, diedro e coppia 1-4 siano tutti aperti e leggibili.
p1 = np.array(cmd.get_atom_coords(atomo(A1)))
p2 = np.array(cmd.get_atom_coords(atomo(A2)))
p3 = np.array(cmd.get_atom_coords(atomo(A3)))
p4 = np.array(cmd.get_atom_coords(atomo(A4)))
# Riferimento dell'anello per orientare l'anello a sinistra in modo naturale
p_oh = np.array(cmd.get_atom_coords(atomo("OAB")))

x_ax = p4 - p1
x_ax /= np.linalg.norm(x_ax)
# Normale al piano C12-C13-C14
n_zig = np.cross(p2 - p1, p3 - p2)
n_zig /= np.linalg.norm(n_zig)
# Orientiamo y nel piano dello zig-zag, puntando approssimativamente verso OAB
y_raw = np.cross(n_zig, x_ax)
if np.dot(y_raw, p_oh - p1) < 0:
    n_zig = -n_zig
    y_raw = -y_raw
y_ax = y_raw / np.linalg.norm(y_raw)
z_ax = n_zig

# Applica questa base pulita (vista quasi frontale sullo zig-zag), poi inclina
# leggermente di 26° attorno a x e -22° attorno a y per aprire bene il diedro 3D.
R = np.vstack([x_ax, y_ax, z_ax])
cmd.orient("resn JZ4")
v = list(cmd.get_view())
v[0], v[1], v[2] = float(R[0, 0]), float(R[1, 0]), float(R[2, 0])
v[3], v[4], v[5] = float(R[0, 1]), float(R[1, 1]), float(R[2, 1])
v[6], v[7], v[8] = float(R[0, 2]), float(R[1, 2]), float(R[2, 2])
cmd.set_view(v)
cmd.turn("x", 26)
cmd.turn("y", -24)
cmd.zoom("resn JZ4", 0.55)
vista = cmd.get_view()

# Calcola le posizioni 2D sullo schermo per mettere le etichette sempre dal lato aperto
V = vista
def proj(p):
    return np.array([V[0] * p[0] + V[3] * p[1] + V[6] * p[2],
                     V[1] * p[0] + V[4] * p[1] + V[7] * p[2]])

q1, q2, q3, q4 = proj(p1), proj(p2), proj(p3), proj(p4)
ymid = 0.25 * (q1[1] + q2[1] + q3[1] + q4[1])
def lato_y(q, mag=1.6):
    return mag if q[1] >= ymid else -mag

etichette_pos = {
    A1: (-1.45, lato_y(q1, 1.55), 1.5),
    A2: (-0.55, lato_y(q2, 2.25), 1.5),
    A3: (0.15, lato_y(q3, 2.15), 1.5),
    A4: (1.95, lato_y(q4, 1.20), 1.5),
}
for n, dove in etichette_pos.items():
    cmd.label(atomo(n), f'"{n}"')
    cmd.set("label_position", dove, atomo(n))
cmd.set("label_size", 25)
cmd.set("label_color", "black")

pannelli = []
TERMINI = [
    ("legame", "[ bonds ]", [(A1, A2)], "distance"),
    ("angolo", "[ angles ]", [(A1, A2, A3)], "angle"),
    ("diedro", "[ dihedrals ]", [(A1, A2, A3, A4)], "dihedral"),
    ("coppia 1-4", "[ pairs ]", [(A1, A4)], "distance"),
]

cmd.set("angle_size", 1.15)
cmd.set("dihedral_size", 1.25)

for k, (nome, sezione, gruppi, tipo) in enumerate(TERMINI):
    cmd.delete("misura")
    cmd.set_view(vista)
    cmd.set_bond("stick_radius", 0.12, atomo(A1), atomo(A2))
    cmd.set_bond("stick_color", "default", atomo(A1), atomo(A2))
    cmd.set_bond("stick_radius", 0.12, atomo(A2), atomo(A3))
    cmd.set_bond("stick_color", "default", atomo(A2), atomo(A3))
    sel = [atomo(a) for a in gruppi[0]]

    if nome == "legame":
        cmd.set_bond("stick_radius", 0.30, sel[0], sel[1])
        cmd.set_bond("stick_color", "c_arancio", sel[0], sel[1])
    elif tipo == "angle":
        cmd.angle("misura", sel[0], sel[1], sel[2])
    elif tipo == "dihedral":
        # Evidenzia anche l'asse di rotazione C13-C14 leggermente in blu scuro
        cmd.set_bond("stick_radius", 0.20, atomo(A2), atomo(A3))
        cmd.set_bond("stick_color", "c_blu", atomo(A2), atomo(A3))
        cmd.dihedral("misura", sel[0], sel[1], sel[2], sel[3])
    else:
        cmd.distance("misura", sel[0], sel[1])

    if "misura" in cmd.get_names("objects"):
        cmd.color("c_acqua" if nome == "coppia 1-4" else "c_arancio", "misura")
        cmd.set("dash_radius", 0.085, "misura")
        cmd.set("dash_gap", 0.22 if nome == "coppia 1-4" else 0.0, "misura")
        cmd.hide("labels", "misura")

    p = os.path.join(odir, f"_topo_{k}.png")
    comune.rendi(p, 1050, 720)
    pannelli.append((p, f"{nome}   {sezione}"))

comune.componi(
    pannelli,
    os.path.join(odir, "02-termini.png"),
    colonne=2,
    didascalie=[
        "Due atomi legati: una molla fra C12 e C13.",
        "Tre atomi in fila: l'angolo di legame C12–C13–C14.",
        "Quattro atomi: la torsione attorno al legame centrale C13–C14.",
        "Primo e quarto atomo (1–4): interagiscono a forza ridotta.",
    ],
    didascalia_h=48,
)
for p, _ in pannelli:
    os.remove(p)
