"""Pagina 01: che cosa c'è nella struttura di partenza.

   pymol -cq fig_proteina.py -- <complex.gro> <3HTB.pdb> <cartella_img>

Produce due immagini:
  01-proteina.png   la proteina intera (senza taglio di clipping) e lo zoom sulla cavità
  01-altloc.png     i due conformeri alternativi della Gln102
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(sys.argv[0])))
from pymol import cmd
import comune

gro, pdb, odir = sys.argv[1], sys.argv[2], sys.argv[3]

# ==========================================================================
# 01-proteina.png
# ==========================================================================
comune.scena()
cmd.load(gro, "sys")
cmd.hide("everything")

cmd.show("cartoon", "polymer")
cmd.color("c_proteina", "polymer")
cmd.show("spheres", "resn JZ4")
cmd.color("c_arancio", "resn JZ4 and elem C")
cmd.color("c_rosso", "resn JZ4 and elem O")
cmd.set("sphere_scale", 1.0, "resn JZ4")

# I due residui che la mutagenesi ha cambiato.
mutati = "resi 99+102 and not hydro"
cmd.show("sticks", mutati)
cmd.color("c_blu", "resi 99+102 and elem C")
cmd.color("c_rosso", "resi 99+102 and elem O")
cmd.color("c_blu", "resi 99+102 and elem N")
cmd.set("stick_radius", 0.22, mutati)

# --- pannello A: la proteina intera, senza clipping sulla superficie -------
# Superficie semitrasparente intera + cartoon leggero all'interno: mostra
# chiaramente che il ligando è completamente racchiuso nel nucleo proteico
# e non tocca il solvente.
cmd.set("surface_quality", 2)
cmd.show("surface", "polymer")
cmd.set("transparency", 0.64, "polymer")
cmd.set("surface_color", "grey82", "polymer")
cmd.set("cartoon_transparency", 0.62, "polymer")
cmd.set("sphere_scale", 1.25, "resn JZ4")
cmd.orient("polymer")
cmd.turn("y", -95)
cmd.turn("z", 10)
cmd.zoom("polymer", 2.4)
cmd.clip("slab", 140)                    # evita qualunque taglio del piano frontale
a = os.path.join(odir, "_prot_a.png")
comune.rendi(a, 1250, 1250)

cmd.hide("surface")
cmd.set("cartoon_transparency", 0.0, "polymer")
cmd.set("sphere_scale", 1.0, "resn JZ4")

# --- pannello B: la cavità da vicino --------------------------------------
tasca = "byres (polymer within 4.5 of resn JZ4) and not resi 99+102"
cmd.show("sticks", f"({tasca}) and not hydro and not name N+C+O")
cmd.color("grey65", f"({tasca}) and elem C")
cmd.set("stick_radius", 0.10, tasca)
cmd.set("cartoon_transparency", 0.80, "polymer")

cmd.show("sticks", "resn JZ4")
cmd.hide("spheres", "resn JZ4")
cmd.set("stick_radius", 0.17, "resn JZ4")

# Il legame a idrogeno che l'esercitazione va a cercare.
cmd.distance("hb", "resn JZ4 and name OAB", "resi 102 and name OE1")
cmd.color("c_acqua", "hb")
cmd.set("dash_radius", 0.055, "hb")
cmd.set("dash_gap", 0.30, "hb")
cmd.hide("labels", "hb")

for sel, testo, dove, col in (
    ("resi 99 and name CB", "Ala99", (-2.2, 2.2, 1.5), "c_blu"),
    ("resi 102 and name CD", "Gln102", (2.6, 1.8, 1.5), "c_blu"),
    ("resn JZ4 and name C13", "JZ4", (0.2, -2.8, 1.5), "c_arancio"),
):
    cmd.label(sel, f'"{testo}"')
    cmd.set("label_position", dove, sel)
    cmd.set("label_color", col, sel)

cmd.orient("resn JZ4")
cmd.turn("y", 18)
cmd.zoom("resn JZ4", 4.6)
cmd.clip("slab", 100)
b = os.path.join(odir, "_prot_b.png")
comune.rendi(b, 1250, 1250)

comune.componi(
    [(a, "A. Il ligando è sepolto dentro la proteina"),
     (b, "B. La cavità, da vicino")],
    os.path.join(odir, "01-proteina.png"),
    didascalie=["Lisozima T4 (163 residui) in superficie semitrasparente;\n"
                "il ligando (arancione) è racchiuso all'interno, lontano dal solvente.",
                "In blu i due residui mutati per creare la cavità (Ala99, Gln102);\n"
                "tratteggio verde: il legame a idrogeno da verificare in MD."],
    didascalia_h=88,
)
os.remove(a)
os.remove(b)

# ==========================================================================
# 01-altloc.png -- i due conformeri alternativi
# ==========================================================================
cmd.delete("all")
comune.scena()
cmd.load(pdb, "xtal")
cmd.hide("everything")
cmd.show("cartoon", "polymer and resi 98-106")
cmd.color("c_proteina", "polymer")
cmd.set("cartoon_transparency", 0.55)

cmd.show("sticks", "resi 102 and not hydro")
cmd.color("c_blu", "resi 102 and alt A and elem C")
cmd.color("c_arancio", "resi 102 and alt B and elem C")
cmd.set("stick_radius", 0.17, "resi 102")

cmd.orient("resi 102")
cmd.zoom("resi 102", 2.0)

# Posiziona ogni etichetta accanto al proprio conformero in base alla y sullo schermo
V = cmd.get_view()
def screen_y(sel):
    x, y, z = cmd.get_atom_coords(sel)
    return V[1] * x + V[4] * y + V[7] * z

sel_a = "resi 102 and alt A and name NE2"
sel_b = "resi 102 and alt B and name NE2"
ya, yb = screen_y(sel_a), screen_y(sel_b)
off_a = (3.0, 1.4 if ya > yb else -1.4, 2.0)
off_b = (3.0, 1.4 if yb > ya else -1.4, 2.0)

cmd.label(sel_a, '"conformero A"')
cmd.set("label_position", off_a, sel_a)
cmd.set("label_color", "c_blu", sel_a)
cmd.label(sel_b, '"conformero B"')
cmd.set("label_position", off_b, sel_b)
cmd.set("label_color", "c_arancio", sel_b)

c = os.path.join(odir, "_alt.png")
comune.rendi(c, 1500, 900)
comune.componi(
    [(c, "La stessa Gln102, modellata in due posizioni")],
    os.path.join(odir, "01-altloc.png"),
    didascalie=["Nel cristallo questa catena laterale occupa due posizioni alternative. Una simulazione\n"
                "ne ammette una sola: la pulizia della pagina 01 mantiene il conformero A ed elimina B."],
    didascalia_h=88,
)
os.remove(c)
