"""Pagina 05: che cosa fa davvero la minimizzazione dell'energia.

   pymol -cq fig_minimizzazione.py -- <solv_ions.gro> <em.gro> <cartella_img>

Trova automaticamente il contatto acqua-proteina piu corto nel sistema appena
solvatato e lo confronta prima e dopo la minimizzazione:
  A. Prima della minimizzazione: urto sterico (1,74 A) e molecole d'acqua
     orientate in modo rigido e uniforme (illustrativo dell'orientamento non
     ancora adattato al campo elettrostatico locale).
  B. Dopo la minimizzazione: l'acqua si allontana a ~2,8 A, ruota e forma una
     rete di legami a idrogeno (tratteggio verde) con la proteina e con le
     acque vicine.
"""
import os
import sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(sys.argv[0])))
from pymol import cmd
import comune

prima, dopo, odir = sys.argv[1], sys.argv[2], sys.argv[3]


def trova_urto_peggiore(gro_prima, gro_dopo):
    cmd.delete("all")
    cmd.load(gro_prima, "pre")
    cmd.load(gro_dopo, "post")
    pairs = cmd.find_pairs("pre and resn SOL and name OW",
                           "pre and polymer and not hydro", cutoff=2.4)
    n_pre = len(pairs)
    pairs_post = cmd.find_pairs("post and resn SOL and name OW",
                                "post and polymer and not hydro", cutoff=2.4)
    n_post = len(pairs_post)
    migliore = None
    for (_, i1), (_, i2) in pairs:
        d = cmd.get_distance(f"pre and index {i1}", f"pre and index {i2}")
        if migliore is None or d < migliore[0]:
            a1 = cmd.get_model(f"pre and index {i1}").atom[0]
            a2 = cmd.get_model(f"pre and index {i2}").atom[0]
            migliore = (d, a1.resi, a2.resn, a2.resi, a2.name)
    cmd.delete("all")
    return migliore, n_pre, n_post


def allinea_acque_uniformi(sel_acque, direzione_h):
    """Ruota ogni molecola d'acqua attorno al proprio ossigeno OW affinche
    tutte abbiano esattamente la stessa orientazione (bisettrice H-O-H lungo
    direzione_h e piano H-O-H fisso), preservando la posizione reale degli OW."""
    u = np.array(direzione_h, dtype=float)
    u /= np.linalg.norm(u)
    ref = np.array([0.0, 0.0, 1.0]) if abs(u[2]) < 0.9 else np.array([1.0, 0.0, 0.0])
    v = np.cross(u, ref)
    v /= np.linalg.norm(v)
    # Geometria TIP3P: r_OH = 0.9572 A, angolo H-O-H = 104.52 deg
    r_oh = 0.9572
    half_ang = np.radians(104.52 / 2.0)
    dh1 = r_oh * (np.cos(half_ang) * u + np.sin(half_ang) * v)
    dh2 = r_oh * (np.cos(half_ang) * u - np.sin(half_ang) * v)

    resis = sorted({a.resi for a in cmd.get_model(f"({sel_acque}) and name OW").atom})
    for r in resis:
        sel_r = f"resn SOL and resi {r}"
        ow = np.array(cmd.get_atom_coords(f"{sel_r} and name OW"))
        h_atoms = cmd.get_model(f"{sel_r} and elem H").atom
        if len(h_atoms) >= 2:
            p1, p2 = ow + dh1, ow + dh2
            cmd.alter_state(1, f"{sel_r} and name {h_atoms[0].name}",
                            f"(x,y,z)=({p1[0]:.4f},{p1[1]:.4f},{p1[2]:.4f})")
            cmd.alter_state(1, f"{sel_r} and name {h_atoms[1].name}",
                            f"(x,y,z)=({p2[0]:.4f},{p2[1]:.4f},{p2[2]:.4f})")


def disegna_hbonds(sel_acque, sel_prot, sel_esclusa=None):
    """Trova e disegna i legami a idrogeno geometrici reali (O/N...O/N <= 3.25 A
    e distanza H...accettore <= 2.35 A, angolo D-H...A >= 130 deg)."""
    candidati = f"({sel_acque}) or ({sel_prot})"
    don_o = cmd.get_model(f"({candidati}) and (elem O or elem N)").atom
    # Costruisci lista (idx_D, coord_D, [(idx_H, coord_H), ...])
    # Per le acque e semplice: OW + HW1/HW2 nello stesso residuo
    donatori = []
    accettori = []
    # Mappa atomi per residuo per collegare H ai donatori
    mod = cmd.get_model(candidati)
    by_res = {}
    for a in mod.atom:
        by_res.setdefault((a.resn, a.resi), []).append(a)

    for (resn, resi), atoms in by_res.items():
        heavy = [a for a in atoms if a.symbol in ("O", "N")]
        hyds = [a for a in atoms if a.symbol == "H"]
        for h_at in heavy:
            c_d = np.array(h_at.coord)
            accettori.append((h_at.index, resn, resi, h_at.name, c_d))
            hs = []
            for hy in hyds:
                c_h = np.array(hy.coord)
                if np.linalg.norm(c_h - c_d) < 1.15:
                    hs.append((hy.index, c_h))
            if hs:
                donatori.append((h_at.index, resn, resi, h_at.name, c_d, hs))

    cont = 0
    visti = set()
    for idx_d, rn_d, ri_d, nm_d, c_d, hs in donatori:
        for idx_a, rn_a, ri_a, nm_a, c_a in accettori:
            if (rn_d, ri_d) == (rn_a, ri_a):
                continue
            key = tuple(sorted((idx_d, idx_a)))
            if key in visti:
                continue
            d_da = np.linalg.norm(c_a - c_d)
            if d_da > 3.25 or d_da < 2.35:
                continue
            # Evita di duplicare il legame principale gia disegnato
            if sel_esclusa and ((rn_d, ri_d) in sel_esclusa and (rn_a, ri_a) in sel_esclusa):
                continue
            ok = False
            best_h = None
            for idx_h, c_h in hs:
                d_ha = np.linalg.norm(c_a - c_h)
                if d_ha > 2.35:
                    continue
                v1 = c_d - c_h
                v2 = c_a - c_h
                cos_ang = np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2))
                if np.degrees(np.arccos(np.clip(cos_ang, -1.0, 1.0))) >= 130.0:
                    ok = True
                    best_h = idx_h
                    break
            if ok:
                visti.add(key)
                cont += 1
                nm = f"hb_{cont}"
                cmd.distance(nm, f"index {best_h}", f"index {idx_a}")
                cmd.color("c_acqua", nm)
                cmd.set("dash_radius", 0.036, nm)
                cmd.set("dash_gap", 0.30, nm)
                cmd.hide("labels", nm)
    return cont


(_, sol_resi, prot_resn, prot_resi, prot_atom), n_pre, n_post = trova_urto_peggiore(prima, dopo)
ACQUA = f"resi {sol_resi} and resn SOL"
OSSI = f"({ACQUA}) and name OW"
CARBONILE = f"resi {prot_resi} and resn {prot_resn} and name {prot_atom}"
print(f"Urto peggiore: SOL{sol_resi}:OW - {prot_resn}{prot_resi}:{prot_atom} (clashes {n_pre} -> {n_post})")


def pannello(gro, nome, uscita, vista=None, uniforme=False, mostra_hb=False):
    cmd.delete("all")
    comune.scena()
    cmd.set_color("c_ow", [0.28, 0.56, 0.85])
    cmd.set_color("c_ow_vic", [0.46, 0.70, 0.90])
    cmd.load(gro, nome)
    cmd.hide("everything")

    intorno = f"byres (polymer within 6.2 of ({OSSI}))"
    cmd.show("sticks", f"({intorno}) and not hydro")
    cmd.color("grey72", f"({intorno}) and elem C")
    cmd.color("c_rosso", f"({intorno}) and elem O")
    cmd.color("c_blu", f"({intorno}) and elem N")
    cmd.set("stick_radius", 0.11, intorno)

    # Il residuo colpito dall'urto, in evidenza.
    cmd.show("sticks", f"resi {prot_resi} and not hydro")
    cmd.color("c_blu", f"resi {prot_resi} and elem C")
    cmd.color("c_rosso", f"resi {prot_resi} and elem O")
    cmd.set("stick_radius", 0.16, f"resi {prot_resi}")

    # Seleziona le acque nella zona visibile (centrale + vicine)
    tutte_acque = f"byres (resn SOL within 5.6 of ({OSSI}))"
    altre = f"({tutte_acque}) and not ({ACQUA})"

    if uniforme:
        # Allinea tutte le acque nella stessa orientazione rigida (H che puntano
        # lontano dal carbonile: nessuna rete di legami a idrogeno ottimizzata)
        p_ow = np.array(cmd.get_atom_coords(OSSI))
        p_co = np.array(cmd.get_atom_coords(CARBONILE))
        via_dal_co = p_ow - p_co
        allinea_acque_uniformi(tutte_acque, via_dal_co)

    # La molecola d'acqua colpevole, in primo piano con sfere + bastoncini.
    cmd.show("sticks", ACQUA)
    cmd.show("spheres", ACQUA)
    cmd.set("sphere_scale", 0.25, f"({ACQUA}) and elem O")
    cmd.set("sphere_scale", 0.18, f"({ACQUA}) and elem H")
    cmd.color("c_ow", f"({ACQUA}) and elem O")
    cmd.color("grey96", f"({ACQUA}) and elem H")
    cmd.set("stick_radius", 0.10, ACQUA)

    # Le altre acque vicine: bastoncini sottili + piccole sfere cosi l'orientamento
    # di O (azzurro) e H (bianco) si legge subito a colpo d'occhio.
    cmd.show("sticks", altre)
    cmd.show("spheres", altre)
    cmd.set("sphere_scale", 0.17, f"({altre}) and elem O")
    cmd.set("sphere_scale", 0.11, f"({altre}) and elem H")
    cmd.color("c_ow_vic", f"({altre}) and elem O")
    cmd.color("grey94", f"({altre}) and elem H")
    cmd.set("stick_radius", 0.065, altre)

    d = cmd.get_distance(OSSI, CARBONILE)
    cmd.distance("contatto", OSSI, CARBONILE)
    cmd.color("c_rosso" if d < 2.4 else "c_acqua", "contatto")
    cmd.set("dash_radius", 0.075, "contatto")
    cmd.set("dash_gap", 0.22, "contatto")
    cmd.hide("labels", "contatto")

    if mostra_hb:
        nhb = disegna_hbonds(tutte_acque, intorno,
                             sel_esclusa={("SOL", sol_resi), (prot_resn, prot_resi)})
        print(f"Legami a idrogeno secondari disegnati in {nome}: {nhb}")

    if vista is None:
        cmd.orient(f"({OSSI}) or ({CARBONILE})")
        cmd.turn("z", -12)
        cmd.zoom(f"({OSSI}) or ({CARBONILE})", 5.2)
        cmd.clip("slab", 30)
        vista = cmd.get_view()
    else:
        cmd.set_view(vista)

    cmd.label(OSSI, f'"{d:.2f} Å"')
    cmd.set("label_position", (1.6, -2.1, 6.0), OSSI)
    cmd.set("label_size", 30)
    cmd.set("label_outline_color", "white", OSSI)
    cmd.set("label_color", "c_rosso" if d < 2.4 else "c_acqua", OSSI)

    comune.rendi(uscita, 1250, 1000)
    return vista, d


a = os.path.join(odir, "_em_a.png")
b = os.path.join(odir, "_em_b.png")
vista, d0 = pannello(prima, "prima", a, uniforme=True, mostra_hb=False)
_, d1 = pannello(dopo, "dopo", b, vista=vista, uniforme=False, mostra_hb=True)

comune.componi(
    [(a, "A. Prima della minimizzazione"), (b, "B. Dopo la minimizzazione")],
    os.path.join(odir, "05-minimizzazione.png"),
    didascalie=[
        f"Acqua a {d0:.2f} Å dal carbonile di {prot_resn.capitalize()}{prot_resi}: repulsione di Lennard-Jones\n"
        "enorme. Le acque (qui mostrate con orientazione uniforme) non sono\n"
        "ancora orientate per formare legami a idrogeno favorevoli.",
        f"La stessa coppia si assesta a {d1:.2f} Å: l'acqua ruota puntando un H\n"
        "verso il carbonile e si forma la rete di legami a idrogeno (tratteggio\n"
        f"verde). In tutta la scatola gli urti sotto 2,4 Å scendono da {n_pre} a {n_post}.",
    ],
    didascalia_h=118,
)
os.remove(a)
os.remove(b)
