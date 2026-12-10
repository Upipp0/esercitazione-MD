# Modellazione e dinamica molecolare di proteine

### Esercitazione pratica su Bombina

Questa guida comprende l'**esercitazione pratica di dinamica molecolare** su
Bombina (pagine 00–08) e una **sezione extra di modellazione molecolare** (caso
studio sulla lipasi di *Mucor javanicus*, MJL, indipendente dal sistema
simulato nell'esercitazione).

![il sistema simulato](img/00-sistema.png)

Il sistema dell'esercitazione è il **lisozima T4 L99A/M102Q con 2-propilfenolo**
([PDB 3HTB](https://www.rcsb.org/structure/3HTB)): **33 382 atomi** totali
(2 636 per proteina e ligando, il resto acqua e ioni). È abbastanza piccolo da
completare l'intera esercitazione in un pomeriggio senza GPU, e pone una
domanda precisa a cui risponderai alla fine:

> Il lisozima è un mutante ingegnerizzato: `Leu99 → Ala` scava una cavità nel
> nucleo idrofobico, mentre `Met102 → Gln` vi introduce un unico gruppo polare.
> L'ossidrile del ligando riesce a trovare quella glutammina e a mantenervi un
> legame a idrogeno?

---

## Programma

### Extra — Modellazione molecolare (caso studio)

| | |
|---|---|
| [Extra – Modellazione molecolare (MJL)](guida/extra-modellazione-molecolare.md) | dalla sequenza al modello 3D: dominio maturo, trappola del coperchio chiuso, omologia su stampo aperto, protonazione, rilassamento e controllo del *template bias* |

### Esercitazione di dinamica molecolare (4 ore)

| | | |
|---|---|---|
| 0:00 | [00 – Prima di iniziare](guida/00-prima-di-iniziare.md) | accesso, moduli, che cos'è un campo di forze |
| 0:20 | [01 – La struttura di partenza](guida/01-la-struttura-di-partenza.md) | anatomia di un file PDB e pulizia iniziale |
| 0:45 | [02 – La topologia della proteina](guida/02-la-topologia-della-proteina.md) | `pdb2gmx`, file `.top` e `.gro` |
| 1:15 | [03 – Inserire il ligando](guida/03-inserire-il-ligando.md) | parametrizzazione GAFF2/AM1-BCC e inclusione in topologia |
| 1:45 | [04 – Scatola, acqua e ioni](guida/04-scatola-acqua-ioni.md) | condizioni al contorno periodiche, solvatazione e neutralizzazione |
| 2:05 | [05 – Minimizzazione dell'energia](guida/05-minimizzazione.md) | *steepest descent*, raggi di taglio e PME |
| 2:25 | [06 – Equilibratura](guida/06-equilibratura.md) | NVT, NPT, termostati e barostati |
| 2:55 | [07 – Produzione e prestazioni](guida/07-produzione-e-prestazioni.md) | simulazione di produzione e ottimizzazione di `mdrun` |
| 3:20 | [08 – Analisi](guida/08-analisi.md) | RMSD, RMSF, legami a idrogeno, contatti e grafici |

Ogni pagina indica esattamente i comandi da eseguire, l'output atteso e la
teoria necessaria nel momento in cui serve.

> [!NOTE]
> **Come leggere i riquadri nella guida**
> - **Riquadro rosso (`Caution` · $\color{#da3633}{\textsf{\textbf{COMMAND}}}$)** → comando da copiare ed eseguire nel terminale su Bombina.
> - **Riquadro blu (`Note`)** → output atteso dal terminale *(solo verifica, non eseguire)*.
> - **Riquadro verde (`Tip`)** → estratto o struttura di un file (`.pdb`, `.gro`, `.top`, `.mdp`, *non è un comando*).
> - **Riquadro viola (`Important`)** → input interattivo o righe da inserire in un file *(non lanciare in bash)*.
> - **Riquadro giallo (`Warning`)** → avviso critico o esempio di comando da **non** eseguire.

---

## Configurazione iniziale su Bombina

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> ssh <tuo-username>@bombina.deb.unitus.it
>
> git clone https://github.com/Upipp0/esercitazione-MD.git
> cd esercitazione-MD
>
> module use /modules
> module load gromacs/2026.2
> gmx --version | head -3
> ```

Se l'ultimo comando stampa `GROMACS version: 2026.2`, l'ambiente è pronto.

> [!WARNING]
> **Bombina non dispone di un gestore di code.** Ogni comando parte subito
> sugli stessi 32 thread hardware condivisi da tutta l'aula. Rispetta il numero
> di thread indicato dalla guida (`-nt 2`): occupare l'intera macchina blocca
> il lavoro degli altri, e l'esercitazione è calibrata per completarsi in tempo
> con due soli thread.

---

## Presentazione interattiva 3D (*Missione Bombina-IV*)

L'intera esercitazione è disponibile anche come presentazione 3D interattiva,
contenuta in un unico file HTML autosufficiente.

**Avvio:** fai doppio clic su `presentazione/presentazione.html`
direttamente dal tuo PC. Si apre nel browser senza server e senza connessione
a internet (modelli 3D, formule e audio sono tutti inclusi nel file).

**Comandi da tastiera principali:**

| Tasto | Azione |
|---|---|
| `←` / `→` | passo precedente / successivo |
| `Shift` + `←` / `→` | capitolo precedente / successivo |
| `Spazio` | avvia / metti in pausa l'animazione del passo |
| `R` | riallinea la vista della camera |
| `L` | modalità aula ad alto contrasto (proiettore) |
| `P` | pannello aiuto e note |
| `C` | comando Bombina del passo (con spiegazione e copia rapida) |
| `M` | musica ambientale on/off |
| `G` | riduci animazioni e voli della camera |

---

## Contenuto del repository

| | |
|---|---|
| `guida/` | le nove pagine dell'esercitazione (00–08) e la sezione extra sulla modellazione |
| `input/` | struttura `3HTB.pdb`, parametri del ligando e sequenze FASTA di MJL (`mjl_precursor.fasta`, `mjl_mature.fasta`) |
| `mdp/` | file di configurazione GROMACS commentati per ogni stadio |
| `scripts/` | script per grafici (`plot_analysis.py`), analisi (`analyse.sh`), recupero rapido (`catch_up.sh`) e parametrizzazione ligando (`build_ligand_topology.sh`) |
| `reference/` | traiettoria di riferimento da 5 ns già completata con la relativa analisi |
| `img/` | tutte le figure della guida |
| `presentazione/` | presentazione 3D interattiva *Missione Bombina-IV* (`presentazione.html`, file unico offline) |

**`reference/` è la tua rete di sicurezza.** L'analisi della pagina 08 si
esegue sulla traiettoria che produci tu; se però la tua corsa fosse in ritardo
o volessi una statistica migliore rispetto ai 250 ps didattici, gli stessi
identici comandi funzionano sulla traiettoria di riferimento da 5 ns.

---

## Risultato finale

Al termine dell'esercitazione otterrai una figura completa come questa:

![analisi](reference/analysis/analysis.png)

e saprai interpretare fisicamente ciascuno dei quattro pannelli.

---

### Nota sui nomi di file e cartelle

La guida è in italiano, mentre i nomi di cartelle (`input`, `mdp`, `scripts`,
`reference`) e file sono in inglese per mantenere i comandi compatti,
standardizzati e pronti per il copia-incolla.
