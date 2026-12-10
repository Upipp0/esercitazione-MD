# La traiettoria di riferimento

Simulazione già completata dello stesso sistema (lisozima T4 L99A/M102Q +
2-propilfenolo), venti volte più lunga della corsa didattica da 250 ps. Permette
di eseguire l'analisi della [pagina 08](../guida/08-analisi.md) anche in caso
di imprevisti o per confrontare la statistica su tempi più lunghi.

## Specifiche della simulazione

| parametro | valore |
|---|---|
| sistema | lisozima T4 L99A/M102Q + 2-propilfenolo (`JZ4`), PDB `3HTB` |
| preparazione | comandi identici alle pagine 01–06 della guida |
| atomi totali | 33 382 (proteina, ligando, 10 226 acque TIP3P, 31 Na⁺, 37 Cl⁻) |
| campo di forze | `amber99sb-ildn` (proteina) + `GAFF2/AM1-BCC` (ligando) |
| equilibratura | 100 ps NVT + 100 ps NPT con soluto vincolato |
| produzione | **5 ns**, 300 K, 1 bar, nessun vincolo |
| file `.mdp` | `../mdp/md_reference.mdp` (come `md.mdp`, ma più lungo e con salvataggio ogni 10 ps) |
| fotogrammi | 501 (uno ogni 10 ps) |
| calcolo | Bombina, GROMACS 2026.2, 30 thread CPU, 112,9 ns/day (~1 ora) |

## File inclusi

| file | contenuto |
|---|---|
| `md_ref.tpr` | topologia già ridotta ai 2 636 atomi di `Protein_JZ4` (non serve `convert-tpr`) |
| `md_ref.xtc` | traiettoria di proteina e ligando, già ricomposta e centrata (`-pbc mol -center`) |
| `analysis/*.xvg` | output completi dei comandi di analisi della pagina 08 |
| `analysis/analysis.png` | figura riepilogativa finale |
| `analysis/pocket.txt` | elenco dei 27 residui che delimitano il sito di legame |

## Utilizzo rapido

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> cd ~/esercitazione-MD/run
> bash ../scripts/analyse.sh ../reference/md_ref.tpr ../reference/md_ref.xtc ref_analysis
> ~/mdvenv/bin/python ../scripts/plot_analysis.py ref_analysis
> ```

## Che cosa confrontare tra 250 ps e 5 ns

- **RMSD dello scheletro:** plateau simile ma leggermente più alto sui 5 ns,
  perché la proteina ha più tempo per rilassarsi attorno alla propria struttura
  media in soluzione.
- **RMSF:** stesso profilo (stesse anse flessibili, stesso nucleo rigido), con
  picchi meglio definiti.
- **Persistenza del legame a idrogeno:** è la quantità più sensibile alla
  durata (38% su 250 ps contro 61% su 5 ns), perché un legame che si rompe e si
  riforma su decine di picosecondi è campionato in modo incompleto da 125
  fotogrammi.
- **Residui della tasca:** `gmx select` individua ~20 residui sui 250 ps e 27
  sui 5 ns, poiché una finestra più lunga campiona un numero maggiore di
  fluttuazioni laterali attorno al ligando.
