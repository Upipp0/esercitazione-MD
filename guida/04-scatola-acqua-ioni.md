# 04 — Scatola, acqua e ioni

**Tempo: 20 minuti.** Tre comandi e un concetto chiave: le condizioni al
contorno periodiche.

---

## Perché serve una scatola periodica

Simulare il complesso circondato semplicemente da una goccia d'acqua nel vuoto
creerebbe un'enorme interfaccia acqua–vuoto: le molecole superficiali hanno
vicini da un solo lato, subiscono tensione superficiale e si orientano in modo
innaturale, alterando il comportamento della proteina.

La soluzione standard sono le **condizioni al contorno periodiche (PBC)**: la
scatola di simulazione si ripete all'infinito nelle tre direzioni dello spazio,
senza vuoti né superfici libere. Un atomo che esce da una faccia rientra
istantaneamente da quella opposta, e un atomo vicino a un bordo interagisce
attraverso il confine con gli atomi del lato complementare.

![condizioni al contorno periodiche](../img/04-pbc.png)

Questo vantaggio comporta due requisiti precisi:

1. **Convenzione dell'immagine minima:** ogni atomo interagisce soltanto con la
   copia periodica più vicina di ciascun altro atomo. Affinché sia ben
   definita, il raggio di taglio (*cutoff*) delle interazioni a corto raggio
   deve essere **minore di metà del lato più corto della scatola** (qui
   $r_{\text{taglio}} = 1{,}0\text{ nm}$, mentre la scatola supera $7{,}8\text{ nm}$).
2. **Nessuna auto-interazione della proteina:** la proteina non deve mai
   avvicinarsi alla propria immagine periodica entro il raggio di taglio.
   Lasciando almeno **1,0 nm** fra la proteina e ciascuna faccia (`-d 1.0`), la
   distanza minima fra due copie della proteina è **≥ 2,0 nm**, il doppio del
   raggio di taglio.

---

## 1. Definire la scatola

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> gmx editconf -f complex.gro -o box.gro -c -d 1.0 -bt dodecahedron
> ```

| opzione | funzione |
|---|---|
| `-c` | centra il soluto nella scatola |
| `-d 1.0` | garantisce almeno 1,0 nm di margine tra il soluto e le facce |
| `-bt dodecahedron` | imposta una cella a dodecaedro rombico |

> [!NOTE]
> **Output atteso** *(non eseguire)*
> ```text
>     system size :  4.069  4.192  5.073 (nm)
>     diameter    :  5.849               (nm)
> new box vectors :  7.849  7.849  7.849 (nm)
> new box volume  : 341.95               (nm^3)
> ```

![la scatola, prima e dopo il solvente](../img/04-scatola.png)

### Perché il dodecaedro rombico e non il cubo

Una proteina globulare è approssimativamente sferica: racchiuderla in un cubo
spreca gli otto spigoli in molecole d'acqua superflue. Il **dodecaedro
rombico** è il poliedro che riempie lo spazio con la forma più vicina alla
sfera: a parità di distanza minima fra immagini periodiche ha il **71% del
volume del cubo** (342 nm³ anziché 484 nm³), eliminando ~4 500 molecole d'acqua
e riducendo del **~29%** il costo di ogni passo di simulazione senza alterare
la fisica.

> GROMACS memorizza internamente il dodecaedro in rappresentazione triclina
> (pannello A). Se una struttura estratta appare "tagliata" o dispersa sui
> bordi, `gmx trjconv -pbc mol` la ricompone in modo pulito per la
> visualizzazione e l'analisi (pagina 08).

---

## 2. Aggiungere il solvente

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> gmx solvate -cp box.gro -cs spc216.gro -o solv.gro -p topol.top
> ```

| opzione | funzione |
|---|---|
| `-cp` | coordinate del soluto nella scatola |
| `-cs` | blocco pre-equilibrato di 216 acque (`spc216.gro`), replicato e ritagliato per riempire la cella |
| `-p` | topologia `topol.top`, aggiornata automaticamente in `[ molecules ]` |

> [!NOTE]
> **Output atteso** *(non eseguire)*
> ```text
> Adding line for 10294 solvent molecules with resname (SOL) to topology file
> ```

Verifica l'aggiornamento di `topol.top`:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> tail -5 topol.top
> ```

Risultato atteso:

> [!NOTE]
> **Output atteso (`tail -5 topol.top`)** *(non eseguire)*
> ```ini
> [ molecules ]
> ; Compound        #mols
> Protein_chain_A     1
> JZ4                 1
> SOL             10294
> ```

*Nota:* `spc216.gro` fornisce solo le *coordinate* iniziali delle acque; i
*parametri fisici* applicati restano quelli di `tip3p.itp` inclusi in
`topol.top` (pagina 02).

---

## 3. Neutralizzare e aggiungere 0,15 M NaCl

La proteina porta una carica netta di **+6 e**. Con l'elettrostatica periodica
PME (pagina 05), una scatola carica impone implicitamente una carica di fondo
uniforme che introduce un errore sistematico dipendente dalle dimensioni della
cella. Occorre quindi neutralizzare il sistema con controioni espliciti e
aggiungere forza ionica fisiologica (**0,15 M NaCl**) per schermare le cariche
superficiali.

Prima generiamo un `.tpr` provvisorio per `genion`:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> gmx grompp -f ../mdp/ions.mdp -c solv.gro -p topol.top -o ions.tpr -maxwarn 1
> ```

Qui `-maxwarn 1` è giustificato perché sopprime l'unico avviso atteso sul
sistema non ancora neutro (`system with net charge`): è esattamente il problema
che risolviamo col comando seguente. **Non usare mai `-maxwarn` per abitudine**;
da dopo `genion` non servirà più in tutta l'esercitazione.

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> echo SOL | gmx genion -s ions.tpr -o solv_ions.gro -p topol.top \
>                       -pname NA -nname CL -neutral -conc 0.15
> ```

| opzione | funzione |
|---|---|
| `-pname NA`, `-nname CL` | nomi degli ioni positivi e negativi |
| `-neutral` | aggiunge i controioni esatti per azzerare la carica netta |
| `-conc 0.15` | aggiunge ulteriore NaCl fino a 0,15 mol/L |
| `echo SOL \|` | indica al comando di sostituire solo molecole di solvente (`SOL`) |

> [!NOTE]
> **Output atteso** *(non eseguire)*
> ```text
> Replacing 68 solute molecules in topology file (topol.top) by 31 NA and 37 CL ions.
> ```

I 37 ioni Cl⁻ corrispondono a 31 coppie di sale più 6 controioni per bilanciare
il +6 della proteina. Verifica i conteggi finali:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> tail -6 topol.top
> sed -n 2p solv_ions.gro
> ```

Risultato atteso:

> [!NOTE]
> **Output atteso** *(non eseguire)*
>
> Da `tail -6 topol.top`:
> ```ini
> [ molecules ]
> Protein_chain_A     1
> JZ4                 1
> SOL             10226
> NA                 31
> CL                 37
> ```
>
> Da `sed -n 2p solv_ions.gro`:
> ```text
> 33382
> ```

**33 382 atomi totali**, di cui solo l'8% (2 636) appartiene al complesso
proteina–ligando: il costo computazionale della MD è dominato dal solvente.

---

Avanti: [05 — Minimizzazione dell'energia](05-minimizzazione.md)
