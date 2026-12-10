# 02 — La topologia della proteina

**Tempo: 30 minuti.**

In questo passaggio la struttura smette di essere un semplice elenco di
coordinate e diventa un modello fisico completo.

---

## Eseguire `pdb2gmx`

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> gmx pdb2gmx -f protein.pdb \
>             -o protein_processed.gro \
>             -p topol.top \
>             -i posre.itp \
>             -ff amber99sb-ildn \
>             -water tip3p
> ```

| opzione | funzione |
|---|---|
| `-f` | struttura pulita della proteina (pagina 01) |
| `-o` | coordinate in uscita nel formato `.gro` di GROMACS |
| `-p` | **file di topologia** (`topol.top`) |
| `-i` | file dei vincoli posizionali (`posre.itp`), usato alla pagina 06 |
| `-ff` | campo di forze per la proteina |
| `-water` | modello d'acqua abbinato |

> [!NOTE]
> **Output atteso in chiusura di `pdb2gmx`** *(non eseguire)*
> ```text
> Now there are 163 residues with 2614 atoms
> There are 7252 dihedrals,  522 impropers, 4751 angles
>           6847 pairs,     2634 bonds and     0 virtual sites
> Total mass 18512.384 a.m.u.
> Total charge 6.000 e
> ```

Tre numeri da verificare:

- **2 614 atomi (da 1 300):** `pdb2gmx` ha aggiunto i 1 314 idrogeni mancanti
  usando le definizioni geometriche dei residui del campo di forze.
- **Carica totale +6 e:** a pH neutro questa proteina ha più residui basici
  (Arg, Lys) che acidi (Asp, Glu). La scatola di simulazione dovrà essere resa
  elettricamente neutra con sei controioni Cl⁻ alla pagina 04.
- **0 siti virtuali:** conferma che non sono stati introdotti punti di
  interazione privi di massa.

### Scelta del campo di forze e del modello d'acqua

- **`amber99sb-ildn`:** campo di forze proteico della famiglia AMBER con
  raffinamento dello scheletro (`sb`) e delle torsioni laterali di Ile, Leu,
  Asp e Asn (`ildn`, 2010). È una scelta affidabile per proteine ripiegate;
  altre famiglie distribuite con GROMACS (`charmm27`, `oplsaa`, `amber14sb`)
  sono altrettanto valide, purché **non si mescolino tra loro**.
- **`tip3p`:** modello d'acqua rigido a tre siti, semplice e veloce. Lo usiamo
  soprattutto perché `amber99sb-ildn` è stato parametrizzato insieme a TIP3P:
  **campo di forze e modello d'acqua vanno sempre scelti in coppia**, altrimenti
  il bilanciamento tra interazioni proteina–proteina e proteina–acqua risulta
  alterato.

> **Se `pdb2gmx` fallisce:** le cause più comuni sono un atomo estraneo rimasto
> nel PDB, un conformero alternativo non rimosso o un nome di residuo non
> riconosciuto. Il messaggio indica esattamente residuo e atomo problematici:
> ricontrolla la pulizia della pagina 01.

---

## Struttura di `topol.top`

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> grep -n '^\[\|^#include' topol.top
> ```

Risultato atteso:

> [!NOTE]
> **Output atteso** *(non eseguire)*
> ```text
> 20: ; Include forcefield parameters
> 21: #include "amber99sb-ildn.ff/forcefield.itp"
> 23: [ moleculetype ]
> 27: [ atoms ]
> 2807: [ bonds ]
> 5444: [ pairs ]
> 12294: [ angles ]
> 17048: [ dihedrals ]
> 24303: [ dihedrals ]
> 24830: #include "posre.itp"
> 24834: #include "amber99sb-ildn.ff/tip3p.itp"
> 24844: #include "amber99sb-ildn.ff/ions.itp"
> 24846: [ system ]
> 24850: [ molecules ]
> ```

Nonostante le ~25 000 righe, il file si fonda su sei blocchi chiari:

### `#include` — topologia modulare

La riga 21 carica i file del campo di forze con tutte le definizioni dei tipi
atomici e i relativi parametri. La topologia richiama i *nomi* dei parametri,
mentre i valori numerici arrivano dagli `#include`. **L'ordine degli
`#include` è vincolante**, come vedremo alla pagina 03.

### `[ moleculetype ]` — definizione di ciascuna specie

> [!TIP]
> **Estratto di `topol.top`** *(non è un comando)*
> ```ini
> [ moleculetype ]
> ; Name            nrexcl
> Protein_chain_A     3
> ```

Dichiara il tipo molecolare `Protein_chain_A`. `nrexcl 3` impone di **escludere
le interazioni non legate tra atomi separati da 3 o meno legami covalenti**,
già governati da legami, angoli e diedri. Le coppie esattamente a 3 legami di
distanza (coppie **1–4**) vengono poi reintrodotte con peso scalato nella
sezione `[ pairs ]`, in coerenza con la calibrazione dei diedri.

### `[ atoms ]` — elenco degli atomi

> [!TIP]
> **Estratto di `topol.top`** *(non è un comando)*
> ```ini
> ;   nr   type  resnr residue  atom   cgnr     charge       mass
>      1     N3      1    MET      N      1     0.1592      14.01
>      2      H      1    MET     H1      2     0.1984      1.008
> ```

| campo | significato |
|---|---|
| `nr` | indice dell'atomo (**deve seguire l'ordine del file di coordinate**) |
| `type` | tipo atomico nel campo di forze (fissa i parametri di van der Waals e i legami) |
| `residue`, `atom` | nomi di residuo e atomo |
| `cgnr` | gruppo di carica (retaggio storico, ininfluente con lo schema Verlet) |
| `charge` | carica parziale (in unità di carica elementare $e$) |
| `mass` | massa atomica (in u.m.a.) |

In fondo alla sezione il commento `; qtot 6` conferma la carica complessiva +6.

### `[ bonds ]`, `[ angles ]`, `[ dihedrals ]` e `[ pairs ]`

> [!TIP]
> **Estratto di `topol.top`** *(non è un comando)*
> ```ini
> [ bonds ]
> ;  ai    aj funct
>     1     2     1
> ```

L'atomo 1 è legato all'atomo 2 tramite funzione `1` (potenziale armonico). Non
compaiono valori numerici: GROMACS risale ai tipi `N3` e `H` e recupera
automaticamente lunghezza e costante di forza dal campo di forze incluso.

![i quattro tipi di termine](../img/02-termini.png)

Le quattro sezioni descrivono i termini energetici su gruppi di 2, 3 o 4 atomi
consecutivi: legami (`[ bonds ]`), angoli di legame (`[ angles ]`), torsioni
diedrali (`[ dihedrals ]`, con una seconda sezione per i diedri impropri che
mantengono la planarità di anelli e gruppi peptidici) e interazioni 1–4
scalate (`[ pairs ]`).

### `[ system ]` e `[ molecules ]` — l'inventario del sistema

> [!TIP]
> **Estratto di `topol.top`** *(non è un comando)*
> ```ini
> [ system ]
> Protein
>
> [ molecules ]
> ; Compound        #mols
> Protein_chain_A     1
> ```

`[ molecules ]` elenca quali `[ moleculetype ]` compaiono nella scatola e in
quante copie. **L'ordine delle righe deve coincidere esattamente con l'ordine
degli atomi nel file di coordinate**, e la somma degli atomi deve combaciare.

### `posre.itp`

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> head -8 posre.itp
> wc -l posre.itp     # 1300 atomi vincolati + intestazione
> ```

Applica una molla armonica (`1000 kJ mol⁻¹ nm⁻²`) a ogni atomo pesante della
proteina, lasciando liberi gli idrogeni appena costruiti. Lo attiveremo durante
l'equilibratura (pagina 06).

---

## Il formato `.gro` a confronto con il PDB

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> head -3 protein_processed.gro
> tail -2 protein_processed.gro
> ```

Risultato atteso:

> [!NOTE]
> **Output atteso** *(non eseguire)*
> ```text
>                            <- riga 1: titolo libero
>  2614                      <- riga 2: NUMERO DI ATOMI
>     1MET      N    1   0.556  -1.596  -0.893
>   ...
>   163ASN    OC2 2614   0.624  -0.616  -0.140
>    4.06907   4.19267   5.07333     <- ultima riga: VETTORI DELLA SCATOLA
> ```

Ogni riga di atomo è a formato fisso (con tre colonne opzionali aggiuntive per
le velocità):

> [!TIP]
> **Struttura di una riga `.gro`** *(schema di riferimento, non è un comando)*
> ```text
>     1MET      N    1   0.556  -1.596  -0.893
> |---||---||----||---||------||------||------|
>  1-5  6-10 11-15 16-20  21-28   29-36   37-44
> resnr resname atom  nr    x       y       z
> ```

| caratteristica | PDB | GRO |
|---|---|---|
| **unità di lunghezza** | ångström (Å) | **nanometri (nm)** |
| **riga 2** | nessuna regola | **numero esatto di atomi** |
| **ultima riga** | nessuna regola | **vettori della scatola**, sempre presenti |
| **velocità** | non supportate | colonne opzionali |
| **elemento, occupazione, fattore B** | presenti | assenti |
| **identificativo di catena** | presente | assente |
| **precisione** | 0,001 Å | 0,01 Å (0,001 nm) |

Tre conseguenze pratiche:

1. **Fattore dieci:** le coordinate in `.gro` sono in nm (un decimo dei valori
   in Å). Confondere le unità genera una struttura dieci volte più grande, che
   fa fallire subito la simulazione in modo evidente.
2. **Nessun identificativo di catena:** in GROMACS le catene distinte sono
   definite come `[ moleculetype ]` separati nella topologia, non nelle
   coordinate.
3. **Riga 2 e ultima riga sono dati strutturali:** nella pagina 03 modificherai
   un `.gro` a mano e dovrai aggiornare con precisione la riga 2 conservando
   intatta la riga finale della scatola.

> Le traiettorie di produzione non si salvano in `.gro` (testuale e pesante),
> ma in `.xtc`, un formato binario compresso (~10 volte più piccolo) con
> precisione di 0,001 nm di default.

---

Avanti: [03 — Inserire il ligando](03-inserire-il-ligando.md)
