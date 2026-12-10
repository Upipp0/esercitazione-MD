# 00 — Prima di iniziare

**Tempo: 20 minuti.**

> [!NOTE]
> **Come leggere i riquadri di questa guida**
> - **Riquadro rosso (`Caution` · $\color{#da3633}{\textsf{\textbf{COMMAND}}}$)** → comando da copiare ed eseguire nel terminale su Bombina.
> - **Riquadro blu (`Note`)** → output atteso dal terminale *(solo verifica, non eseguire)*.
> - **Riquadro verde (`Tip`)** → estratto o struttura di un file (`.pdb`, `.gro`, `.top`, `.mdp`, *non è un comando*).
> - **Riquadro viola (`Important`)** → input interattivo o righe da inserire in un file *(non lanciare in bash)*.
> - **Riquadro giallo (`Warning`)** → avviso importante o esempio di comando da **non** eseguire.

Questa pagina apre l'esercitazione pratica di dinamica molecolare sul
complesso lisozima T4 + 2-propilfenolo. Se vuoi prima vedere come costruire e
validare un modello 3D a partire dalla sola sequenza, consulta la sezione
[Extra — Modellazione molecolare](extra-modellazione-molecolare.md).

---

## Accesso a Bombina

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> ssh <tuo-username>@bombina.deb.unitus.it
> ```

Bombina è una singola macchina Linux con 16 core fisici (32 thread hardware),
123 GB di RAM e **nessuna GPU**. È un vincolo decisivo: la dinamica molecolare
moderna sfrutta normalmente le schede grafiche (circa 20 volte più veloci), per
cui l'intero protocollo che segue è dimensionato per concludersi su CPU.

Non esiste nemmeno un **sistema a code** (come SLURM): ogni comando parte
immediatamente e condivide le risorse con tutta l'aula. Per questo useremo
quasi sempre due soli thread (`-nt 2`).

## Scaricare i file e preparare la cartella di lavoro

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> git clone https://github.com/Upipp0/esercitazione-MD.git
> cd esercitazione-MD
> mkdir -p run
> cd run
> ```

Lavorerai sempre dentro `run/`, mantenendo separati i tuoi output dai file
forniti dal repository.

## Caricare GROMACS

GROMACS non è nel tuo `PATH` di default, ma è gestito come *modulo* da caricare
quando serve:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> module use /modules          # percorso dei moduli su Bombina
> module load gromacs/2026.2   # carica GROMACS
> gmx --version | head -20
> ```

Risultato atteso:

> [!NOTE]
> **Output atteso** *(non eseguire)*
> ```text
> GROMACS version:     2026.2
> Precision:           mixed
> MPI library:         thread_mpi
> OpenMP support:      enabled
> GPU support:         disabled
> SIMD instructions:   AVX_512
> ```

Due righe meritano attenzione e torneranno alla pagina 07: `GPU support:
disabled` è il nostro vincolo hardware; `SIMD instructions: AVX_512` è il lato
positivo, perché consente a ciascun core di eseguire sedici operazioni
aritmetiche in parallelo, rendendo la simulazione su CPU lenta ma comunque
praticabile.

> [!IMPORTANT]
> Se apri un nuovo terminale dovrai ricaricare il modulo eseguendo di nuovo
> entrambe le righe `module`.

---

## Che cosa fa la dinamica molecolare

In essenza, una simulazione di dinamica molecolare ripete un ciclo semplicissimo
per milioni di passi: date le posizioni di tutti gli atomi, calcola la forza su
ciascuno, aggiorna le velocità, aggiorna le posizioni e ricomincia.

<p align="center"><img src="../img/formula-newton.png" width="420" alt="seconda legge di Newton"></p>

Sono la seconda legge di Newton e la definizione della forza come gradiente
negativo dell'energia potenziale $V$.

Tutta la fisica del modello risiede nella funzione $V$ e nelle migliaia di
parametri che la riempiono: insieme costituiscono il **campo di forze** (*force
field*). Gran parte dell'esercitazione serve proprio a fornire a $V$ tutti i
parametri corretti:

<p align="center"><img src="../img/formula-campo-di-forze.png" width="760" alt="il campo di forze"></p>

La formula raccoglie quattro contributi:

- **Legami (molle armoniche):** allontanare due atomi legati dalla distanza di
  equilibrio $r_0$ fa salire l'energia.
- **Angoli (molle armoniche):** stesso principio per l'angolo di legame fra tre
  atomi consecutivi.
- **Diedri (termini periodici):** ruotare attorno a un legame comporta barriere
  energetiche che si ripetono ogni 360°.
- **Interazioni non legate:** coppie di atomi non legati si respingono
  fortemente a corto raggio e si attraggono debolmente a media distanza
  (potenziale di **Lennard-Jones**), oltre ad attrarsi o respingersi per via
  delle cariche parziali (**legge di Coulomb**).

Altrettanto importante è ciò che nella formula **manca**: non compaiono
elettroni e nessun legame covalente può formarsi o rompersi. Un campo di forze
classico è un modello meccanico calibrato su calcoli quantistici e dati
sperimentali: descrive bene i moti conformazionali, ma non le reazioni
chimiche.

Per la proteina useremo **`amber99sb-ildn`**, uno standard consolidato che
contiene parametri completi per tutti i venti amminoacidi naturali (massa,
carica parziale, tipo atomico, legami, angoli e diedri). Il 2-propilfenolo,
invece, non è un amminoacido e non figura in quelle tabelle: per questo esiste
la pagina 03.

---

## Le quattro fasi della simulazione

| fase | pagine | obiettivo |
|---|---|---|
| **1. Topologia** | 02–03 | Associare la fisica alle coordinate: tipi atomici, masse, cariche e connettività. Senza topologia non esistono forze. |
| **2. Solvatazione** | 04 | Inserire il complesso in una scatola d'acqua con forza ionica fisiologica (una proteina nel vuoto si comporta in modo irrealistico). |
| **3. Equilibratura** | 05–06 | Rimuovere gli urti sterici iniziali, assegnare le velocità termiche e portare il sistema a temperatura e densità di equilibrio. |
| **4. Produzione e analisi** | 07–08 | Raccogliere finalmente la traiettoria libera e misurare stabilità, flessibilità e interazioni. |

Le fasi 1–3 rappresentano la preparazione e occupano gran parte del tempo. È
esattamente ciò che accade nella ricerca reale: preparare bene un sistema
richiede molta più cura che lanciarne il calcolo, e quasi tutte le simulazioni
inaffidabili dipendono da errori commessi nella fase 1.

---

Extra: [Modellazione molecolare](extra-modellazione-molecolare.md) · Avanti: [01 — La struttura di partenza](01-la-struttura-di-partenza.md)
