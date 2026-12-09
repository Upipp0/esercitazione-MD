"""Pagina 07: come avanza l'integratore leap-frog, e che cosa fa nstlist.

   python3 fig_integrazione.py <cartella_img>

Due schemi:
  07-integrazione.png  algoritmo leap-frog (archi posizioni/velocità) + stabilità
                       dell'energia totale al variare del passo temporale dt
  07-nstlist.png       lista dei vicini, margine di Verlet e atomi che entrano
                       nel raggio di taglio fra un aggiornamento e l'altro
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(sys.argv[0])))
import grafici as g
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.patches import Circle, FancyArrowPatch

odir = sys.argv[1]

# ==========================================================================
# 07-integrazione.png
# ==========================================================================
fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(13.2, 5.1))
fig.patch.set_facecolor("white")

# --- a sinistra: schema pulito dell'algoritmo leap-frog -------------------
g.pulisci(ax1)
ax1.set_xlim(-0.55, 3.85)
ax1.set_ylim(-1.68, 1.82)
ax1.set_title("A. Integratore leap-frog: posizioni e velocità sfalsate",
              color=g.INCHIOSTRO, fontsize=12.0, fontweight="bold", loc="left", pad=8)

# Linea del tempo al centro
ax1.annotate("", xy=(3.70, 0.0), xytext=(-0.40, 0.0),
             arrowprops=dict(arrowstyle="-|>", color="#b8bec5", lw=1.6), zorder=1)
ax1.text(3.72, -0.02, "$t$", fontsize=11, color=g.ATTENUATO, va="center", ha="left")

# Tacche dei passi interi e mezzi passi
for k in range(4):
    ax1.plot([k, k], [-0.08, 0.08], color="#9aa4b0", lw=1.3, zorder=2)
    lbl_t = "$t_0$" if k == 0 else (f"$t_0 + \\Delta t$" if k == 1 else f"$t_0 + {k}\\Delta t$")
    ax1.text(k, -0.18, lbl_t, ha="center", va="top", fontsize=8.8, color=g.ATTENUATO)

# Nodi posizioni x(t) e forze F(x) sopra
for k in range(4):
    ax1.plot([k, k], [0.08, 0.60], color="#d6e4f7", lw=1.1, linestyle=":", zorder=1)
    ax1.plot(k, 0.65, "o", color=g.BLU, markersize=12, markeredgecolor="white",
             markeredgewidth=1.2, zorder=5)
    ax1.text(k, 0.96, f"$x_{{{k}}}$", ha="center", va="bottom",
             fontsize=12.5, fontweight="bold", color=g.BLU)

# Nodi velocità v(t + dt/2) sotto
for k in range(3):
    xm = k + 0.5
    ax1.plot([xm, xm], [-0.08, -0.60], color="#fde0d0", lw=1.1, linestyle=":", zorder=1)
    ax1.plot(xm, -0.68, "o", color=g.ARANCIO, markersize=12, markeredgecolor="white",
             markeredgewidth=1.2, zorder=5)
    ax1.text(xm, -0.98, f"$v_{{{k}+\\frac{{1}}{{2}}}}$", ha="center", va="top",
             fontsize=11.5, fontweight="bold", color=g.ARANCIO)

# Archi leap-frog:
# 1) Posizioni avanzano da x_k a x_{k+1} grazie alla velocità intermedia v_{k+1/2}
for k in range(3):
    ax1.add_patch(FancyArrowPatch((k + 0.10, 0.72), (k + 0.90, 0.72),
                                  arrowstyle="-|>", mutation_scale=13,
                                  color=g.BLU, linewidth=1.8,
                                  connectionstyle="arc3,rad=-0.42", zorder=4))
# 2) Velocità avanzano da v_{k-1/2} a v_{k+1/2} grazie alla forza F(x_k)
for k in (1, 2):
    ax1.add_patch(FancyArrowPatch((k - 0.40, -0.75), (k + 0.40, -0.75),
                                  arrowstyle="-|>", mutation_scale=13,
                                  color=g.ARANCIO, linewidth=1.8,
                                  connectionstyle="arc3,rad=0.42", zorder=4))

# Annotazioni chiare (zero sovrapposizioni)
ax1.text(1.50, 1.54, "la velocità $v_{k+1/2}$ aggiorna la posizione:  $x_{k+1} = x_k + v_{k+1/2}\\,\\Delta t$",
         ha="center", va="center", fontsize=9.2, color=g.BLU, fontweight="bold",
         bbox=dict(facecolor="#f2f7fe", edgecolor="#d4e4fa", pad=4.0))
ax1.text(1.50, -1.52, "la forza $F(x_k)$ aggiorna la velocità:  $v_{k+1/2} = v_{k-1/2} + \\frac{F(x_k)}{m}\\,\\Delta t$",
         ha="center", va="center", fontsize=9.2, color=g.ARANCIO, fontweight="bold",
         bbox=dict(facecolor="#fff5ef", edgecolor="#fbd9c6", pad=4.0))

# --- a destra: stabilità numerica al variare di dt ------------------------
omega = 1.0
limite = 2.0 / omega
ax2.axhline(0.5, color="#b8bec5", linewidth=1.1, linestyle=":", zorder=1)

for frazione, colore, etichetta in (
        (0.20, g.ACQUA, "Δt = 0,20 × limite  (stabile)"),
        (0.70, g.BLU, "Δt = 0,70 × limite  (stabile, oscilla)"),
        (1.03, g.ROSSO, "Δt = 1,03 × limite  (esplode)")):
    dt = frazione * limite
    n = int(28.0 / dt)
    x, v = 1.0, 0.0
    tt, ee = [], []
    for k in range(n):
        v += -omega ** 2 * x * dt
        x += v * dt
        tt.append(k * dt)
        ee.append(0.5 * v ** 2 + 0.5 * omega ** 2 * x ** 2)
        if ee[-1] > 1e7:
            break
    ax2.semilogy(tt, ee, color=colore, linewidth=2.1, label=etichetta, zorder=3)

ax2.set_xlim(0, 28)
ax2.set_ylim(0.18, 2e7)
g.stile(ax2, "tempo (unità arbitrarie)", "energia totale (scala log)",
        "B. Perché il passo temporale ha un limite rigido")
ax2.legend(frameon=True, facecolor="white", edgecolor=g.TENUE,
           fontsize=9.3, labelcolor=g.INCHIOSTRO, loc="upper left")

ax2.annotate("crescita esponenziale\n(simulazione interrotta)",
             xy=(17.5, 4.5e4), xytext=(18.5, 3.0e2),
             fontsize=9.0, color=g.ROSSO, fontweight="bold", ha="center",
             arrowprops=dict(arrowstyle="-|>", color=g.ROSSO, lw=1.3))
ax2.annotate("energia conservata",
             xy=(22.0, 0.65), xytext=(21.5, 12.0),
             fontsize=9.0, color="#008a6e", fontweight="bold", ha="center",
             arrowprops=dict(arrowstyle="-|>", color=g.ACQUA, lw=1.3))

fig.text(0.015, 0.012,
         "Sopra il limite Δt_max = 2/ω (fissato dalla vibrazione più veloce, i legami X–H) l'energia cresce esponenzialmente a ogni passo.\n"
         "Congelare i legami con l'idrogeno (constraints = h-bonds) elimina quella vibrazione e porta il passo da 0,5 fs a 2 fs.",
         fontsize=9.5, color=g.ATTENUATO, va="bottom")
fig.tight_layout(rect=(0, 0.095, 1, 1.0))
g.salva(fig, os.path.join(odir, "07-integrazione.png"), dpi=175)

# ==========================================================================
# 07-nstlist.png
# ==========================================================================
rng = np.random.default_rng(14)
fig, assi = plt.subplots(1, 2, figsize=(12.2, 5.4))
fig.patch.set_facecolor("white")
R_TAGLIO, R_LISTA = 1.0, 1.25

punti = rng.uniform(-1.70, 1.70, size=(170, 2))
punti = punti[np.linalg.norm(punti, axis=1) > 0.24][:100]
spostamento = rng.normal(0, 0.11, size=punti.shape)

# Assicura che 3 atomi ben separati nel margine entrino chiaramente dentro r_taglio
d0 = np.linalg.norm(punti, axis=1)
in_buf = np.where((d0 > R_TAGLIO + 0.05) & (d0 <= R_LISTA - 0.03))[0]
# Seleziona fino a 3 atomi nel margine ben distanziati angolarmente e spingili verso l'interno
ang_buf = np.arctan2(punti[in_buf, 1], punti[in_buf, 0])
scelti = []
for idx_b in in_buf[np.argsort(ang_buf)]:
    a = np.arctan2(punti[idx_b, 1], punti[idx_b, 0])
    if all(abs(((a - np.arctan2(punti[s, 1], punti[s, 0]) + np.pi) % (2 * np.pi)) - np.pi) > 1.3
           for s in scelti):
        scelti.append(idx_b)
    if len(scelti) == 3:
        break
for idx_b in scelti:
    u_in = -punti[idx_b] / np.linalg.norm(punti[idx_b])
    spostamento[idx_b] = u_in * 0.24

pos1 = punti + spostamento
d1 = np.linalg.norm(pos1, axis=1)

# Atomi che erano nel margine (verde) e sono entrati dentro r_taglio dopo nstlist passi!
entrati = (d0 > R_TAGLIO) & (d0 <= R_LISTA) & (d1 <= R_TAGLIO)

for idx, (ax, pos, titolo) in enumerate((
        (assi[0], punti, "A. Quando la lista viene costruita (passo 0)"),
        (assi[1], pos1, "B. Dopo nstlist passi, prima di aggiornarla"))):
    g.pulisci(ax)
    ax.set_aspect("equal")
    ax.set_xlim(-1.82, 1.82)
    ax.set_ylim(-1.82, 1.82)
    ax.set_title(titolo, color=g.INCHIOSTRO, fontsize=11.8,
                 fontweight="bold", loc="left", pad=8)

    ax.add_patch(Circle((0, 0), R_LISTA, facecolor=g.ACQUA, alpha=0.11,
                        edgecolor=g.ACQUA, linewidth=1.7, linestyle=(0, (5, 4))))
    ax.add_patch(Circle((0, 0), R_TAGLIO, facecolor=g.BLU, alpha=0.11,
                        edgecolor=g.BLU, linewidth=1.9))

    d = np.linalg.norm(pos, axis=1)
    dentro = d <= R_TAGLIO
    margine = (d > R_TAGLIO) & (d <= R_LISTA)
    fuori = d > R_LISTA
    ax.plot(pos[fuori, 0], pos[fuori, 1], "o", color="#cfd5dc", markersize=5.5, zorder=2)
    ax.plot(pos[margine, 0], pos[margine, 1], "o", color=g.ACQUA, markersize=6.8,
            markeredgecolor="white", markeredgewidth=0.6, zorder=3)
    ax.plot(pos[dentro, 0], pos[dentro, 1], "o", color=g.BLU, markersize=6.8,
            markeredgecolor="white", markeredgewidth=0.6, zorder=4)

    # Nel pannello B evidenzia con una freccia gli atomi entrati dal margine dentro r_taglio
    if idx == 1:
        for i in np.where(entrati)[0]:
            ax.plot(punti[i, 0], punti[i, 1], "o", color=g.ACQUA, alpha=0.40, markersize=6.0, zorder=4)
            ax.annotate("", xy=pos1[i], xytext=punti[i],
                        arrowprops=dict(arrowstyle="-|>", color=g.ROSSO, lw=1.5), zorder=6)
            ax.plot(pos1[i, 0], pos1[i, 1], "o", color=g.ROSSO, markersize=7.5,
                    markeredgecolor="white", markeredgewidth=0.8, zorder=7)

    ax.plot(0, 0, "o", color=g.ARANCIO, markersize=13,
            markeredgecolor="white", markeredgewidth=1.2, zorder=8)

# Frecce esplicite per r_taglio e r_lista sul pannello A
a_cut = np.radians(35)
assi[0].annotate("", xy=(R_TAGLIO * np.cos(a_cut), R_TAGLIO * np.sin(a_cut)), xytext=(0, 0),
                 arrowprops=dict(arrowstyle="-|>", color=g.BLU, lw=1.6), zorder=7)
assi[0].text(0.55, 0.23, "$r_{taglio}$", fontsize=11.0, fontweight="bold", color=g.BLU,
             bbox=dict(facecolor="white", edgecolor="none", alpha=0.8, pad=1.0), zorder=9)

a_lst = np.radians(142)
assi[0].annotate("", xy=(R_LISTA * np.cos(a_lst), R_LISTA * np.sin(a_lst)), xytext=(0, 0),
                 arrowprops=dict(arrowstyle="-|>", color=g.ACQUA, lw=1.6, linestyle="--"), zorder=7)
assi[0].text(-0.98, 0.56, "$r_{lista}$", fontsize=11.0, fontweight="bold", color="#008a6e",
             bbox=dict(facecolor="white", edgecolor="none", alpha=0.85, pad=1.0), zorder=9)

assi[1].text(0.0, -1.72, "frecce rosse: atomi entrati dal margine dentro $r_{taglio}$ (già in lista!)",
             ha="center", va="center", fontsize=8.9, fontweight="bold", color=g.ROSSO,
             bbox=dict(facecolor="white", edgecolor="none", alpha=0.92, pad=2.0), zorder=9)

fig.suptitle("La lista dei vicini (Verlet) e il ruolo del margine di sicurezza",
             x=0.015, y=0.985, ha="left", color=g.INCHIOSTRO, fontsize=13.5, fontweight="bold")
fig.text(0.015, 0.012,
         "In blu gli atomi entro r_taglio, in verde quelli nel margine di sicurezza, in grigio quelli ignorati. "
         "Fra un aggiornamento e l'altro gli atomi diffondono:\n"
         "grazie al margine, gli atomi che entrano in r_taglio (evidenziati in rosso in B) erano già presenti nella lista e nessuna forza viene persa.",
         fontsize=9.5, color=g.ATTENUATO, va="bottom")
fig.tight_layout(rect=(0, 0.095, 1, 0.94))
g.salva(fig, os.path.join(odir, "07-nstlist.png"), dpi=175)
