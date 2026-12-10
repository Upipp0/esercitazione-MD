# 01 — La struttura di partenza

**Tempo: 25 minuti.**

---

## Il sistema biologico

![la proteina e il ligando](../img/01-proteina.png)

Il sistema è il **lisozima del batteriofago T4** (163 amminoacidi), in una
variante ingegnerizzata appositamente per studiare il riconoscimento molecolare
in cavità sepolte. Due residui sono stati mutati (in blu nella figura):

- **`Leu99 → Ala` (L99A):** sostituire la catena laterale ingombrante della
  leucina con quella minima dell'alanina crea una **cavità idrofobica interna**
  capace di ospitare una piccola molecola organica.
- **`Met102 → Gln` (M102Q):** introduce nella parete apolare della cavità un
  **unico gruppo polare**, in grado di formare un legame a idrogeno.

All'interno della cavità si trova il **2-propilfenolo** (nome residuo `JZ4`),
una molecola quasi interamente apolare con un solo gruppo ossidrilico (`–OH`).
La domanda guida dell'esercitazione è chiara: durante la dinamica, quell'OH
interagisce stabilmente con la glutammina introdotta dalla mutazione?

---

## Ispezionare il file PDB

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> cd ~/esercitazione-MD/run
> cp ../input/3HTB.pdb .
> head -5 3HTB.pdb
> ```

Risultato atteso:

> [!NOTE]
> **Output atteso** *(non eseguire)*
> ```text
> HEADER    HYDROLASE                               11-JUN-09   3HTB
> TITLE     2-PROPYLPHENOL IN COMPLEX WITH T4 LYSOZYME L99A/M102Q
> ```

Si tratta di una struttura cristallografica a raggi X (risoluzione 1,9 Å).
Verifichiamo tutto ciò che contiene:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> grep -c '^ATOM'   3HTB.pdb      # 1364 -- atomi della proteina
> grep '^HETATM' 3HTB.pdb | cut -c18-20 | sort | uniq -c
> ```

Risultato atteso:

> [!NOTE]
> **Output atteso** *(non eseguire)*
> ```text
>       4 BME
>     220 HOH
>      10 JZ4
>      10 PO4
> ```

Oltre alla proteina, il file include **220 molecole d'acqua cristallografiche**,
**due ioni fosfato** (`PO4`) e un **β-mercaptoetanolo** (`BME`) provenienti dal
tampone di cristallizzazione, più i dieci atomi pesanti del nostro ligando
**`JZ4`**.

### Anatomia di una riga PDB

Il formato PDB è **a colonne fisse**: il significato di ogni campo dipende
dalla sua posizione di colonna, non dagli spazi separatori. Per questo in
`awk`/`cut` si selezionano gli intervalli di colonne.

> [!TIP]
> **Struttura di una riga PDB** *(schema di riferimento, non è un comando)*
> ```text
> HETATM 1385  OAB JZ4 A 167      23.412 -23.536  -4.342  1.00 13.88           O
> |----| |---| |--||--|||---|     |-----| |-----| |-----| |--| |---|           ||
> 1-6    7-11  13-16 18-20 23-26  31-38   39-46   47-54   55-60 61-66          77-78
> record seriale nome  resName     x       y       z       occ   B-factor      elemento
>              altLoc┘  │chainID┘
>                       resSeq
> ```

| colonne | campo | significato |
|---|---|---|
| 1–6 | tipo di record | `ATOM` per il polimero biologico, `HETATM` per tutto il resto |
| 7–11 | seriale | indice progressivo dell'atomo |
| 13–16 | nome atomo | unico all'interno del residuo (es. `CA`, `OAB`) |
| 17 | `altLoc` | indicatore di conformazione alternativa (vedi sotto) |
| 18–20 | nome residuo | es. `MET`, `HOH`, `JZ4` |
| 22 | catena | es. `A` |
| 23–26 | numero residuo | numerazione lungo la catena |
| 31–54 | `x, y, z` | coordinate cartesiane **in ångström (Å)** |
| 55–60 | occupazione | frazione di molecole del cristallo in quella posizione |
| 61–66 | fattore B | misura del disordine / mobilità della densità elettronica |

Un file PDB **non** basta per avviare una simulazione, perché mancano tre
informazioni fondamentali:

1. **Gli atomi di idrogeno:** i raggi X diffrangono sugli elettroni e a 1,9 Å
   gli idrogeni non sono visibili; manca circa metà degli atomi del soluto.
2. **La connettività:** il file elenca coordinate, non i legami covalenti.
3. **I parametri fisici:** mancano cariche parziali, masse e tipi atomici.

Costruire la topologia (pagine 02–03) significa integrare proprio queste tre
informazioni.

### Conformazioni alternative (`altLoc`)

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> grep '^ATOM' 3HTB.pdb | cut -c17 | sort | uniq -c
> ```

Risultato atteso:

> [!NOTE]
> **Output atteso** *(non eseguire)*
> ```text
>    1236
>      64 A
>      64 B
> ```

Sessantaquattro atomi compaiono due volte (etichettati `A` e `B` in colonna 17):
nel cristallo, alcune catene laterali flessibili popolano due orientazioni
distinte, entrambe visibili nella densità elettronica.

![due conformeri della Gln102](../img/01-altloc.png)

In dinamica molecolare ogni atomo può occupare una sola posizione iniziale.
Conserviamo il conformero `A` (per convenzione quello a maggiore occupazione);
lasciare entrambi farebbe fallire `pdb2gmx` con un errore di atomo duplicato.

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> grep '^ATOM' 3HTB.pdb | awk 'substr($0,17,1)!=" "' | cut -c18-27 | sort -u
> ```

Risultato atteso:

> [!NOTE]
> **Output atteso** *(non eseguire)*
> ```text
> ARG A 154   ARG A  80   ARG A  96   ASN A  68   ASP A  72
> GLN A 102   LYS A 147   MET A   1   THR A  21   TYR A  24
> ```

Anche **`Gln102`** — proprio il residuo chiave del nostro studio — presenta due
conformeri. Partiamo dal conformero `A`; durante la dinamica la catena laterale
sarà libera di esplorare le proprie orientazioni.

---

## Che cosa tenere e che cosa eliminare

| componente | tenere? | motivo |
|---|---|---|
| proteina (catena A) | **sì** | bersaglio principale della simulazione |
| ligando `JZ4` | **sì** | piccola molecola nel sito attivo |
| 220 acque `HOH` | **no** | aggiungeremo oltre 10 000 molecole d'acqua alla densità corretta |
| 2 × `PO4` | **no** | additivo del tampone estraneo al quesito biologico |
| `BME` | **no** | additivo del tampone |
| `altLoc B` | **no** | non si possono simulare due posizioni simultanee per lo stesso atomo |
| idrogeni | *assenti* | saranno aggiunti da `pdb2gmx` (proteina) e da Open Babel (ligando) |

> **Eccezione importante nella pratica:** le acque cristallografiche *sepolte*
> nei siti attivi, con ruolo strutturale o catalitico, vanno spesso conservate.
> In `3HTB` le acque sono tutte superficiali, quindi possono essere rimosse.

---

## Pulizia e separazione dei file

Separiamo proteina e ligando in due file distinti, perché verranno
parametrizzati con procedure diverse:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> awk '/^ATOM/ && substr($0,22,1)=="A" && (substr($0,17,1)==" " || substr($0,17,1)=="A") {
>        print substr($0,1,16) " " substr($0,18)
>      }
>      END {print "END"}' 3HTB.pdb > protein.pdb
>
> awk '/^HETATM/ && substr($0,18,3)=="JZ4" {
>        print substr($0,1,16) " " substr($0,18)
>      }
>      END {print "END"}' 3HTB.pdb > jz4_crystal.pdb
> ```

Nel primo comando:
- `/^ATOM/` seleziona solo la proteina (escludendo tutti gli `HETATM`);
- `substr($0,22,1)=="A"` seleziona la catena A;
- `substr($0,17,1)==" " || =="A"` scarta i conformeri `B`;
- `substr($0,1,16) " " substr($0,18)` azzera la colonna 17, evitando che
  l'etichetta `A` residua generi avvisi nei programmi successivi.

Verifica subito i conteggi:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> grep -c '^ATOM' protein.pdb          # 1300 (= 1364 - 64 conformeri B)
> grep -c '^HETATM' jz4_crystal.pdb    # 10
> grep '^ATOM' protein.pdb | cut -c23-27 | sort -un | wc -l   # 163 residui
> ```

**Controllo:** se uno di questi numeri non coincide, fermati e correggi prima
di proseguire — un errore nella pulizia si propaga silenziosamente nei passi
successivi.

---

## Struttura del ligando

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> cat jz4_crystal.pdb
> ```

Dieci atomi pesanti (`C4`, `C7–C14`, `OAB`), corrispondenti al **2-propilfenolo**
(C₉H₁₂O, privo dei 12 idrogeni): anello aromatico `C7–C8–C9–C10–C12–C11`,
ossigeno ossidrilico `OAB` legato a `C10` e catena propilica `C13–C14–C4` sul
carbonio adiacente `C12`.

---

Avanti: [02 — La topologia della proteina](02-la-topologia-della-proteina.md)
