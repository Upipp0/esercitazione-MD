# 03 — Inserire il ligando

**Tempo: 30 minuti.** È il passaggio più delicato e quello più utile nella
pratica quotidiana.

---

## Perché il ligando richiede una procedura a parte

`pdb2gmx` ha generato la topologia della proteina in un solo comando perché
`amber99sb-ildn` conosce già i venti amminoacidi standard. Con il 2-propilfenolo
(`JZ4`), invece, si fermerebbe subito: nessuna libreria proteica può contenere
parametri precalcolati per tutte le milioni di piccole molecole organiche
possibili. Inoltre, nel cristallo mancano i dodici idrogeni del ligando.

![il ligando prima e dopo](../img/03-ligando.png)

Il lavoro si articola quindi in due parti:

1. **Generare i parametri del ligando** (già preparati in `input/`, ma spiegati
   qui sotto perché tu sappia come ottenerli in autonomia).
2. **Integrarli manualmente in topologia e coordinate**, dove si concentra la
   maggior parte degli errori.

---

## 1. Da dove arrivano i parametri del ligando

> [!NOTE]
> **Comandi di riferimento già eseguiti** *(non devi rilanciarli — i file risultanti sono già pronti in `input/`)*
> ```bash
> # aggiunge i 12 idrogeni mancanti dalla struttura cristallografica
> obabel -ipdb jz4_crystal.pdb -omol2 -O jz4_h.mol2 -h
>
> # assegna i tipi atomici GAFF2 e le cariche parziali AM1-BCC
> acpype -i jz4_h.mol2 -b JZ4 -n 0 -a gaff2 -c bcc
> ```

Due scelte chiave:

- **GAFF2 (*General AMBER Force Field*):** campo di forze generale per piccole
  molecole organiche, basato sui tipi atomici (`ca` carbonio aromatico, `c3`
  carbonio sp³, `oh` ossigeno ossidrilico). È progettato appositamente per
  essere compatibile con i campi di forze proteici AMBER.
- **AM1-BCC:** metodo semiempirico rapido per calcolare le cariche parziali,
  corrette per riprodurre cariche quantistiche di livello superiore in pochi
  secondi.

> **L'anello debole delle simulazioni proteina–ligando.** I campi di forze per
> le proteine sono stati raffinati per decenni; i parametri automatici di un
> ligando vengono generati in pochi secondi su una molecola nuova. Se una
> simulazione proteina–ligando mostra comportamenti anomali, controlla per
> prima cosa la topologia e le cariche del ligando.

Ispeziona il file generato:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> head -30 ../input/jz4.itp
> ```

Risultato atteso:

> [!NOTE]
> **Output atteso (`head -30 ../input/jz4.itp`)** *(non eseguire)*
> ```ini
> [ moleculetype ]
> ;name            nrexcl
>  JZ4              3
>
> [ atoms ]
> ;   nr  type  resi  res  atom  cgnr     charge      mass
>      1   c3     1   JZ4    C4    1    -0.092100     12.01000
>      2   ca     1   JZ4    C7    2    -0.162000     12.01000
>     ...
>     10   oh     1   JZ4   OAB   10    -0.498099     16.00000
>     ...
>     22   ho     1   JZ4   H11   22     0.417000      1.00800 ; qtot 0.000
> ```

La struttura è identica a quella della pagina 02: 22 atomi (10 pesanti + 12
idrogeni), carica netta nulla, e le cariche parziali più elevate localizzate
sull'ossigeno ossidrilico (`OAB`, −0,50) e sul suo idrogeno (`H11`, +0,42):
**proprio i due atomi del legame a idrogeno che analizzeremo alla pagina 08**.

---

## 2. Integrare il ligando in tre punti coerenti

GROMACS legge `topol.top` rigorosamente dall'alto in basso e richiede che
**ogni simbolo sia dichiarato prima di essere usato**. Dobbiamo aggiornare tre
punti:

| punto | file e posizione | errore se sbagliato |
|---|---|---|
| **a. tipi atomici** | `topol.top`, subito dopo `forcefield.itp` | `grompp` si blocca: `Atomtype c3 not found` |
| **b. molecola e inventario** | `topol.top`, dopo la proteina e in `[ molecules ]` | `No such moleculetype JZ4` |
| **c. coordinate** | `complex.gro` | numero di atomi discordante (o associazione errata di parametri) |

### a. I tipi atomici prima di ogni `[ moleculetype ]`

Regola assoluta di GROMACS:

> **Tutti i blocchi `[ atomtypes ]` devono comparire prima del primo
> `[ moleculetype ]` della topologia assemblata.**

Per questo l'output di `acpype` è stato separato in due file:
`jz4_atomtypes.itp` (solo `[ atomtypes ]`) e `jz4.itp` (definizione della
molecola). Copiali nella tua cartella `run/`:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> cp ../input/jz4_atomtypes.itp ../input/jz4.itp ../input/posre_jz4.itp .
> ```

Apri `topol.top`, individua all'inizio queste righe:

> [!TIP]
> **Posizione in `topol.top`** *(non è un comando)*
> ```ini
> ; Include forcefield parameters
> #include "amber99sb-ildn.ff/forcefield.itp"
> ```

e aggiungi **subito sotto** dentro `topol.top`:

> [!IMPORTANT]
> **Righe da inserire in `topol.top`** *(modifica nel file, non lanciare nel terminale)*
> ```ini
> ; Tipi atomici del ligando -- devono precedere ogni [ moleculetype ]
> #include "jz4_atomtypes.itp"
> ```

**Attenzione al numero atomico (`at.num`).** `acpype` omette spesso la terza
colonna (`at.num`) in `[ atomtypes ]`. La dinamica gira lo stesso (usa massa
e parametri di Lennard-Jones), ma programmi di analisi come `gmx hbond` non
riconoscono gli elementi e riportano `0 acceptors and 0 donors` per un gruppo
`–OH`! Nel file `jz4_atomtypes.itp` fornito la colonna è già stata integrata
(`C=6`, `N=7`, `O=8`, `H=1`, `P=15`, `S=16`): ricordati di farlo sempre
quando generi topologie con `acpype`.

### b. La molecola del ligando e i suoi vincoli posizionali

In basso in `topol.top`, individua queste righe:

> [!TIP]
> **Posizione in `topol.top`** *(non è un comando)*
> ```ini
> ; Include water topology
> #include "amber99sb-ildn.ff/tip3p.itp"
> ```

e inserisci **immediatamente prima** dentro `topol.top`:

> [!IMPORTANT]
> **Righe da inserire in `topol.top`** *(modifica nel file, non lanciare nel terminale)*
> ```ini
> ; Il ligando
> #include "jz4.itp"
>
> #ifdef POSRES_LIG
> #include "posre_jz4.itp"
> #endif
> ```

Il blocco `#ifdef` resta inattivo finché non viene definito `-DPOSRES_LIG` nel
file `.mdp` (pagina 06), vincolando i dieci atomi pesanti del ligando.

Infine, aggiorna la sezione `[ molecules ]` in fondo a `topol.top`:

> [!IMPORTANT]
> **Sezione `[ molecules ]` aggiornata in `topol.top`** *(modifica nel file, non è un comando)*
> ```ini
> [ molecules ]
> ; Compound        #mols
> Protein_chain_A     1
> JZ4                 1
> ```

**Ordine vincolante:** l'ordine in `[ molecules ]` deve rispecchiare esattamente
l'ordine degli atomi nel `.gro`. Prima la proteina, poi il ligando: invertire
l'uno senza l'altro porta GROMACS ad applicare i parametri della proteina agli
atomi del ligando.

Controlla la struttura finale degli `#include`:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> grep -n '#include\|^\[ molecule' topol.top
> ```

Risultato atteso:

> [!NOTE]
> **Output atteso** *(non eseguire)*
> ```text
> 21:#include "amber99sb-ildn.ff/forcefield.itp"
> 24:#include "jz4_atomtypes.itp"             <- prima del primo [ moleculetype ]
> 26:[ moleculetype ]                         <- proteina
> 24833:#include "posre.itp"
> 24837:#include "jz4.itp"                    <- ligando, dopo la proteina
> 24840:#include "posre_jz4.itp"
> 24844:#include "amber99sb-ildn.ff/tip3p.itp"
> 24854:#include "amber99sb-ildn.ff/ions.itp"
> 24860:[ molecules ]
> ```

### c. Unire le coordinate in `complex.gro`

La topologia dichiara ora 2 636 atomi (2 614 di proteina + 22 di ligando).
Uniamo le coordinate preservando la riga 2 (conteggio totale) e l'ultima riga
(vettori della scatola):

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> head -2 protein_processed.gro          > complex.gro   # titolo e conteggio
> sed -n '3,2616p' protein_processed.gro >> complex.gro  # 2614 atomi proteina
> grep 'JZ4' ../input/jz4.gro            >> complex.gro  # 22 atomi ligando
> tail -1 protein_processed.gro          >> complex.gro  # vettori della scatola
> sed -i '2s/.*/ 2636/'                     complex.gro  # aggiorna il conteggio
> ```

Verifica con cura il risultato:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> sed -n '2p' complex.gro                      # 2636
> awk 'END{print NR-3}' complex.gro            # 2636 (totale - 2 intestazioni - 1 scatola)
> sed -n '2615,2618p' complex.gro              # giunzione proteina / ligando
> tail -1 complex.gro                          # vettori della scatola
> ```

Risultato atteso:

> [!NOTE]
> **Output atteso alla giunzione proteina / ligando (`sed -n '2615,2618p' complex.gro`)** *(non eseguire)*
> ```text
>   163ASN    OC1 2613   0.566  -0.780  -0.053
>   163ASN    OC2 2614   0.624  -0.616  -0.140
>   164JZ4     C4 2615   2.429  -2.412  -0.007
>   164JZ4     C7 2616   2.155  -2.721  -0.411
> ```

Gli atomi pesanti di `input/jz4.gro` conservano le coordinate cristallografiche
originali, quindi il ligando si trova esattamente nella cavità del cristallo.
Mantenere numerazione e ordine coerenti aiuta a individuare subito eventuali
errori.

---

## Verifica di coerenza con `grompp`

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> gmx grompp -f ../mdp/ions.mdp -c complex.gro -p topol.top -o check.tpr -maxwarn 1
> ```

`grompp` (il preprocessore di GROMACS) assembla topologia, coordinate e
parametri `.mdp` in un file binario `.tpr`, controllando ogni riferimento. Se
termina senza errori, l'intero assemblaggio è coerente.

Errori frequenti:

| messaggio | causa |
|---|---|
| `Atomtype c3 not found` | `#include "jz4_atomtypes.itp"` mancante o posto dopo il primo `[ moleculetype ]` |
| `number of coordinates ... does not match topology` | conteggio errato alla riga 2 di `complex.gro` o atomi mancanti |
| `No such moleculetype JZ4` | `#include "jz4.itp"` mancante o posizionato dopo `[ system ]` |
| `Atom index n in position_restraints out of bounds` | `posre_jz4.itp` incluso dentro il blocco della proteina anziché dopo `jz4.itp` |

Rimuovi il file di prova:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> rm check.tpr
> ```

---

Avanti: [04 — Scatola, acqua e ioni](04-scatola-acqua-ioni.md)
