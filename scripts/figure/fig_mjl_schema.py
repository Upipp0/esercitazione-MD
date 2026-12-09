"""Parte 1: architettura della sequenza di MJL e flusso di lavoro della modellazione.

   python3 fig_mjl_schema.py <cartella_img>

Produce:
  m01-sequenza-flusso.png   precursore vs dominio maturo + flusso in 7 passi
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import grafici as g
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch, Rectangle, Arc

odir = sys.argv[1]

fig = plt.figure(figsize=(13.0, 7.0))
fig.patch.set_facecolor("white")

# ==========================================================================
# Pannello A: architettura di sequenza (precursore 395 aa -> maturo 268 aa)
# ==========================================================================
ax1 = fig.add_axes([0.03, 0.56, 0.94, 0.37])
g.pulisci(ax1)
ax1.set_xlim(-12, 418)
ax1.set_ylim(-1.75, 2.75)
ax1.set_title("A. Verifica della sequenza e ritaglio del dominio maturo (MJL, 395 → 268 aa)",
              color=g.INCHIOSTRO, fontsize=12.5, fontweight="bold", loc="left", pad=6)

# Precursore: 1-127 (segnale + propeptide)
pro = Rectangle((1, 0.0), 126, 0.72, facecolor="#eceeef",
                edgecolor="#9fa6ad", linewidth=1.4, hatch="///")
ax1.add_patch(pro)
ax1.text(64, 0.36, "Peptide segnale + propeptide\n(residui 1–127, rimossi in vivo)",
         ha="center", va="center", fontsize=9.2, color=g.ATTENUATO,
         bbox=dict(facecolor="#eceeef", edgecolor="none", pad=2.0))

# Catena catalitica matura: 128-395 (numerazione matura 1-268)
mat = Rectangle((128, 0.0), 267, 0.72, facecolor="#e6f0fc",
                edgecolor=g.BLU, linewidth=1.8)
ax1.add_patch(mat)

# Elica del coperchio (lid): maturi 83-97 -> precursore 210-224
lid_x0, lid_w = 127 + 83, 97 - 83 + 1
lid = Rectangle((lid_x0, 0.03), lid_w, 0.66, facecolor=g.ARANCIO,
                edgecolor="#c45018", linewidth=1.3, zorder=3)
ax1.add_patch(lid)
ax1.annotate("Coperchio (lid)\nmat. 83–97", xy=(lid_x0 + lid_w / 2, 0.0),
             xytext=(lid_x0 + lid_w / 2 - 4, -0.78), ha="center", va="top",
             fontsize=9.0, fontweight="bold", color=g.ARANCIO,
             arrowprops=dict(arrowstyle="-|>", color=g.ARANCIO, lw=1.3))

# Taglio proteolitico a 127/128
ax1.plot([127.5, 127.5], [-0.42, 1.12], color=g.ROSSO, linewidth=1.8, linestyle="--", zorder=4)
ax1.text(127.5, 1.22, "taglio (127|128)", ha="center", va="bottom",
         fontsize=9.0, fontweight="bold", color=g.ROSSO)

# Triade catalitica: Ser145 (272), Asp204 (331), His256 (383)
for mat_r, nome, dx in ((145, "Ser145\n(prec. 272)", 0),
                        (204, "Asp204\n(prec. 331)", 0),
                        (256, "His256\n(prec. 383)", -8)):
    px = 127 + mat_r
    ax1.plot([px, px], [0.0, 0.72], color=g.ACQUA, linewidth=2.4, zorder=4)
    ax1.plot(px, 0.36, "o", color=g.ACQUA, markersize=7, markeredgecolor="white",
             markeredgewidth=0.9, zorder=5)
    ax1.annotate(nome, xy=(px, 0.0), xytext=(px + dx, -0.78),
                 ha="center", va="top", fontsize=8.8, fontweight="bold",
                 color="#008a6e",
                 arrowprops=dict(arrowstyle="-|>", color=g.ACQUA, lw=1.2))

# Ponti disolfuro conservati: Cys29-267, Cys40-43, Cys234-243
ss_color = "#c98500"
for c1, c2, h, ly, lab, dx in (
        (29, 267, 1.55, 2.34, "ponte S–S: Cys29–Cys267", 0),
        (40, 43, 0.55, 1.32, "Cys40–43", 12),
        (234, 243, 0.55, 1.32, "Cys234–243", -14)):
    x1, x2 = 127 + c1, 127 + c2
    xm = 0.5 * (x1 + x2)
    arc = Arc((xm, 0.72), width=max(x2 - x1, 9), height=2 * h,
              theta1=0, theta2=180, color=ss_color, linewidth=1.6)
    ax1.add_patch(arc)
    ax1.plot([x1, x2], [0.72, 0.72], "o", color=g.GIALLO,
             markeredgecolor=ss_color, markersize=5.5, zorder=5)
    ax1.text(xm + dx, ly, lab, ha="center", va="bottom", fontsize=8.6,
             color="#9a6400", fontweight="bold")

# Etichette estremi e numerazione
ax1.text(1, -0.18, "1", ha="center", va="top", fontsize=8.5, color=g.ATTENUATO)
ax1.text(128, -0.50, "128 (mat. 1)", ha="center", va="top", fontsize=8.5, color=g.BLU)
ax1.text(398, 0.36, "395\n(mat. 268)", ha="left", va="center", fontsize=8.5, color=g.BLU)
ax1.text(200, -1.62, "Catena catalitica matura (268 aa): coperchio in arancione, triade catalitica in verde, ponti disolfuro in giallo",
         ha="center", va="center", fontsize=9.1, color=g.ATTENUATO)

# ==========================================================================
# Pannello B: flusso di lavoro in 7 passi e punti critici
# ==========================================================================
ax2 = fig.add_axes([0.03, 0.04, 0.94, 0.47])
g.pulisci(ax2)
ax2.set_xlim(0, 100)
ax2.set_ylim(0, 100)
ax2.set_title("B. Flusso operativo: dalla sequenza al modello validato (con gli errori più frequenti)",
              color=g.INCHIOSTRO, fontsize=12.5, fontweight="bold", loc="left", pad=4)

PASSI = [
    (1.5, 55, 22.0, 35, "1. Sequenza e ritaglio",
     "Verifica 395 aa (EC 3.1.1.3)\nRitaglio maturo: 268 aa",
     "Attenzione: la coda 1–127\ngonfia la scatola MD", g.BLU),
    (26.5, 55, 22.0, 35, "2. Predizione di base",
     "AlphaFold / SWISS-MODEL\n(stampo 1LGY, 71,5% id.)",
     "Trappola: coperchio chiuso\n(Ser145 SASA ≈ 0,6 Å²)", g.ROSSO),
    (51.5, 55, 22.0, 35, "3. Omologia su aperto",
     "SWISS-MODEL User-Template\nsu 4TGL (55,6% id., 2,6 Å)",
     "Controllo: tutti gli atomi\npesanti (no soli Cα come 5TGL)", g.BLU),
    (76.5, 55, 22.0, 35, "4. Chimica e topologia",
     "amber99sb-ildn + TIP3P\n3 ponti S–S (CYX) verificati",
     "Trappola: auto-protonazione\nHis144 → fissare tautomeri", g.ROSSO),
    (8.0, 7, 25.5, 35, "5. Rilassamento MD a stadi",
     "Dodecaedro, 0,1 M NaCl, EM\n323 K / 1 bar; vincoli 1000→100→0",
     "Vincolo flat-bottom sulla triade\n(3 ns) + 5 ns liberi → frame 3,2 ns", g.ACQUA),
    (38.0, 7, 26.5, 35, "6. Controllo template bias",
     "MD apo 3×100 ns: chiuso vs aperto\nApertura guidata da 1LGY (PLUMED)",
     "Converge allo stesso stato:\nnessun artefatto da 4TGL", g.ACQUA),
    (69.0, 7, 25.5, 35, "7. Applicazioni a valle",
     "Docking (AutoDock Vina, 22 Å)\nMD olo & 2D WT-MetaD",
     "Estrazione gocce per\nQM/MM DFT (ORCA 6)", g.VIOLA),
]

for x, y, w, h, tit, body, nota, col in PASSI:
    bg = "#fff4f4" if col == g.ROSSO else ("#f3f8ff" if col == g.BLU else ("#eefaf6" if col == g.ACQUA else "#f5f2fd"))
    box = FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.3,rounding_size=2.0",
                         facecolor=bg, edgecolor=col, linewidth=1.6)
    ax2.add_patch(box)
    ax2.text(x + 1.0, y + h - 3.8, tit, ha="left", va="top",
             fontsize=9.6, fontweight="bold", color=col)
    ax2.text(x + 1.0, y + h - 12.8, body, ha="left", va="top",
             fontsize=8.4, color=g.INCHIOSTRO, linespacing=1.28)
    nota_col = g.ROSSO if col == g.ROSSO else g.ATTENUATO
    ax2.text(x + 1.0, y + 2.4, nota, ha="left", va="bottom",
             fontsize=8.0, color=nota_col, style="italic", linespacing=1.22)

for x1, x2 in ((23.8, 26.2), (48.8, 51.2), (73.8, 76.2)):
    ax2.add_patch(FancyArrowPatch((x1, 72.5), (x2, 72.5),
                                  arrowstyle="-|>", mutation_scale=14,
                                  color=g.ATTENUATO, linewidth=1.5))

ax2.plot([87.5, 87.5, 20.5, 20.5], [54.5, 48.0, 48.0, 43.2],
         color=g.ATTENUATO, linewidth=1.4)
ax2.add_patch(FancyArrowPatch((20.5, 45.0), (20.5, 42.3),
                              arrowstyle="-|>", mutation_scale=14,
                              color=g.ATTENUATO, linewidth=1.5))

for x1, x2 in ((33.8, 37.7), (64.8, 68.7)):
    ax2.add_patch(FancyArrowPatch((x1, 24.5), (x2, 24.5),
                                  arrowstyle="-|>", mutation_scale=14,
                                  color=g.ATTENUATO, linewidth=1.5))

g.salva(fig, os.path.join(odir, "m01-sequenza-flusso.png"), dpi=175)
