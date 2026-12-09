"""Extra (modellazione molecolare): coperchio chiuso vs modello aperto di MJL.

   pymol -cq fig_mjl.py -- <SW02_closed.pdb> <SW03_open.pdb> <cartella_img>

Confronta nella stessa orientazione:
  A. Modello predefinito (SW02, stampo 1LGY): coperchio chiuso su Ser145
  B. Modello su stampo aperto (SW03, stampo 4TGL, rilassato): sito accessibile
  C. Sovrapposizione sul nucleo catalitico: spostamento del coperchio (6,7 A),
     triade catalitica e ponti disolfuro
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(sys.argv[0])))
from pymol import cmd
import comune

closed_pdb, open_pdb, odir = sys.argv[1], sys.argv[2], sys.argv[3]

CORE = "(resi 8-77 or resi 103-263) and name CA"
LID = "resi 83-97"
TRIAD = "resi 145+204+256 and not hydro"
DISULF = "resi 29+40+43+234+243+267 and (name SG+CB)"


def prepara_base():
    cmd.delete("all")
    comune.scena()
    cmd.load(closed_pdb, "chiuso")
    cmd.load(open_pdb, "aperto")
    cmd.alter("aperto", "chain='A'")
    cmd.sort("aperto")
    cmd.align(f"aperto and {CORE}", f"chiuso and {CORE}")
    cmd.hide("everything")


def imposta_vista_attiva():
    """Orienta la telecamera guardando la fessura del sito attivo (triade + lid)."""
    # Centra su nucleo + sito attivo, ruota per guardare direttamente sul lid e sulla triade.
    # Calcoliamo l'asse dal centro di massa della proteina verso Ser145 OG + lid aperto.
    import numpy as np
    com = np.array(cmd.centerofmass("aperto and polymer"))
    ser = np.array(cmd.get_atom_coords("aperto and resi 145 and name OG"))
    lid_c = np.array(cmd.centerofmass("chiuso and resi 83-97 and name CA"))
    lid_o = np.array(cmd.centerofmass("aperto and resi 83-97 and name CA"))
    # Direzione frontale: dal centro della proteina verso il punto medio tra Ser145 e i due lid
    z_ax = 0.5 * (lid_c + lid_o) - com
    z_ax /= np.linalg.norm(z_ax)
    # Direzione spostamento del coperchio come asse orizzontale x
    x_raw = lid_o - lid_c
    x_raw -= np.dot(x_raw, z_ax) * z_ax
    x_ax = x_raw / np.linalg.norm(x_raw)
    y_ax = np.cross(z_ax, x_ax)
    y_ax /= np.linalg.norm(y_ax)
    # Matrice rotazione righe = (x_ax, y_ax, z_ax); PyMOL view usa colonne (trasposta)
    R = np.vstack([x_ax, y_ax, z_ax])
    cmd.orient("aperto and polymer")
    v = list(cmd.get_view())
    # Set rotation matrix in column-major order
    v[0], v[1], v[2] = float(R[0, 0]), float(R[1, 0]), float(R[2, 0])
    v[3], v[4], v[5] = float(R[0, 1]), float(R[1, 1]), float(R[2, 1])
    v[6], v[7], v[8] = float(R[0, 2]), float(R[1, 2]), float(R[2, 2])
    cmd.set_view(v)
    cmd.zoom("aperto or chiuso", 2.0)
    cmd.clip("slab", 120)
    return cmd.get_view()


def stile_superficie(obj, col_lid):
    cmd.show("cartoon", f"{obj} and polymer")
    cmd.color("c_proteina", f"{obj} and polymer")
    cmd.color(col_lid, f"{obj} and {LID}")
    cmd.set("cartoon_transparency", 0.15, f"{obj} and polymer")
    cmd.set("cartoon_transparency", 0.0, f"{obj} and {LID}")

    cmd.set("surface_quality", 1)
    cmd.show("surface", f"{obj} and polymer")
    cmd.set("surface_color", "grey85", f"{obj} and polymer")
    cmd.set("surface_color", col_lid, f"{obj} and {LID}")
    cmd.set("transparency", 0.58, f"{obj} and polymer")
    cmd.set("transparency", 0.35, f"{obj} and {LID}")

    # Triade catalitica: Ser145 evidenziata in verde acqua, Asp204 e His256 in blu/rosso
    cmd.show("spheres", f"{obj} and resi 145 and name OG+CB")
    cmd.color("c_acqua", f"{obj} and resi 145")
    cmd.set("sphere_scale", 0.85, f"{obj} and resi 145")

    cmd.show("sticks", f"{obj} and {TRIAD}")
    cmd.color("c_acqua", f"{obj} and resi 145+204+256 and elem C")
    cmd.color("c_rosso", f"{obj} and {TRIAD} and elem O")
    cmd.color("c_blu", f"{obj} and {TRIAD} and elem N")
    cmd.set("stick_radius", 0.22, f"{obj} and {TRIAD}")


# --- Pannello A: chiuso (SW02) --------------------------------------------
prepara_base()
vista = imposta_vista_attiva()
stile_superficie("chiuso", "c_arancio")
cmd.disable("aperto")
cmd.set_view(vista)
a = os.path.join(odir, "_mjl_a.png")
comune.rendi(a, 1050, 1050)

# --- Pannello B: aperto (SW03 rilassato) ----------------------------------
prepara_base()
stile_superficie("aperto", "c_blu")
cmd.disable("chiuso")
cmd.set_view(vista)
b = os.path.join(odir, "_mjl_b.png")
comune.rendi(b, 1050, 1050)

# --- Pannello C: sovrapposizione ravvicinata (lid + triade + disolfuri) ---
prepara_base()
cmd.show("cartoon", "aperto and polymer")
cmd.color("c_proteina", "aperto and polymer")
cmd.set("cartoon_transparency", 0.72, "aperto and polymer")

# Solo il coperchio di entrambi i modelli, opaco e nitido
cmd.show("cartoon", f"chiuso and {LID}")
cmd.color("c_arancio", f"chiuso and {LID}")
cmd.set("cartoon_transparency", 0.0, f"chiuso and {LID}")

cmd.show("cartoon", f"aperto and {LID}")
cmd.color("c_blu", f"aperto and {LID}")
cmd.set("cartoon_transparency", 0.0, f"aperto and {LID}")

# Triade catalitica (modello aperto) + legami a idrogeno
cmd.show("sticks", f"aperto and {TRIAD}")
cmd.color("c_acqua", "aperto and resi 145+204+256 and elem C")
cmd.color("c_rosso", f"aperto and {TRIAD} and elem O")
cmd.color("c_blu", f"aperto and {TRIAD} and elem N")
cmd.set("stick_radius", 0.20, f"aperto and {TRIAD}")

cmd.distance("tr1", "aperto and resi 145 and name OG", "aperto and resi 256 and name NE2")
cmd.distance("tr2", "aperto and resi 256 and name ND1", "aperto and resi 204 and name OD1")
for nm in ("tr1", "tr2"):
    cmd.color("c_acqua", nm)
    cmd.set("dash_radius", 0.07, nm)
    cmd.set("dash_gap", 0.24, nm)
    cmd.hide("labels", nm)

# I tre ponti disolfuro in giallo
cmd.show("sticks", f"aperto and {DISULF}")
cmd.color("c_giallo", f"aperto and {DISULF}")
cmd.set("stick_radius", 0.18, f"aperto and {DISULF}")

cmd.set_view(vista)
cmd.zoom(f"(aperto and {TRIAD}) or (chiuso and {LID}) or (aperto and {LID})", 6.5)
cmd.clip("slab", 100)

# Etichette collocate a mano in spazi puliti, senza sovrapposizioni
cmd.set("label_size", 22)
cmd.set("label_outline_color", "white")
etichette_c = [
    ("chiuso and resi 95 and name CA", "lid chiuso", (-4.8, 1.8, 3.0), "c_arancio"),
    ("aperto and resi 90 and name CA", "lid aperto", (5.2, 1.0, 3.0), "c_blu"),
    ("aperto and resi 204 and name CG", "Asp204", (-1.5, 2.6, 3.0), "black"),
    ("aperto and resi 256 and name CE1", "His256", (-5.2, -1.6, 3.0), "black"),
    ("aperto and resi 145 and name OG", "Ser145", (-1.2, -5.0, 3.0), "c_acqua"),
    ("aperto and resi 40 and name SG", "S–S", (2.6, 0.8, 3.0), "c_giallo"),
]
for sel, testo, pos, col in etichette_c:
    cmd.label(sel, f'"{testo}"')
    cmd.set("label_position", pos, sel)
    cmd.set("label_color", col, sel)

c = os.path.join(odir, "_mjl_c.png")
comune.rendi(c, 1050, 1050)

comune.componi(
    [(a, "A. Modello base: coperchio chiuso"),
     (b, "B. Stampo 4TGL: coperchio aperto"),
     (c, "C. Spostamento del lid e triade")],
    os.path.join(odir, "m02-mjl-coperchio.png"),
    colonne=3,
    didascalie=[
        "SW02 (stampo 1LGY, 71,5% id.): il coperchio\n"
        "(arancione) sigilla la tasca sopra Ser145\n"
        "(verde, SASA ≈ 0,6 Å²).",
        "SW03 (stampo 4TGL, rilassato): il coperchio\n"
        "(blu) si apre esponendo la fessura catalitica\n"
        "al solvente e al substrato.",
        "Sovrapposizione sul nucleo: il coperchio\n"
        "ruota di ~6,7 Å; in verde la triade catalitica,\n"
        "in giallo i ponti disolfuro conservati.",
    ],
    didascalia_h=112,
)
for p in (a, b, c):
    os.remove(p)
