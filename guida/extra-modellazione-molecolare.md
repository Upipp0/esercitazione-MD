# Extra — Modellazione molecolare di una proteina

Prima di poter simulare una proteina con la dinamica molecolare, serve una
struttura tridimensionale affidabile. Non sempre esiste una struttura
sperimentale a raggi X o cryo-EM della proteina di interesse — e, anche quando
esiste, può trovarsi nella conformazione sbagliata per la domanda biologica che
vogliamo affrontare.

Questa sezione extra presenta un **caso studio completo di modellazione
molecolare**, dalla sequenza amminoacidica grezza fino a un modello 3D
rilassato e validato: la **lipasi di *Mucor javanicus* (MJL)**.

> **Nota didattica.** MJL è un esempio indipendente dal sistema dell'esercitazione
> di dinamica molecolare: serve a mostrare il flusso di lavoro reale — e le
> trappole più comuni — con cui si costruisce una struttura proteica da zero.
> Nell'esercitazione pratica di dinamica molecolare (pagine 00–08) useremo
> invece una proteina più piccola con struttura cristallografica già risolta
> (lisozima T4, PDB `3HTB`), dimensionata per completare la simulazione in un
> pomeriggio senza GPU.

![architettura della sequenza e flusso di lavoro](../img/m01-sequenza-flusso.png)

---

## Passo 1 — Verifica della sequenza e ritaglio del dominio maturo

La sequenza di partenza è disponibile nel repository in formato FASTA:
- [`input/mjl_precursor.fasta`](../input/mjl_precursor.fasta) — precursore completo (**395 amminoacidi**, EC 3.1.1.3, monografia FAO/JECFA);
- [`input/mjl_mature.fasta`](../input/mjl_mature.fasta) — catena catalitica matura già ritagliata (**268 amminoacidi**, residui 128–395 del precursore).

**Perché questo controllo è essenziale.** Le sequenze depositate in banca dati
riportano spesso il precursore completo, che include un **peptide segnale** e
un **propeptide N-terminale** (qui i residui **1–127**) rimossi per taglio
proteolitico *in vivo*. Modellare la sequenza intera introduce una coda di 127
residui disordinata che:

- degrada l'allineamento sugli stampi omologhi;
- costringe a usare una scatola di simulazione molto più grande e costosa del
  necessario;
- può ripiegarsi in modo artefatto sull'ingresso del sito attivo.

Puoi verificare la lunghezza e ritagliare la sequenza matura direttamente da
terminale:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> grep -v '^>' ../input/mjl_precursor.fasta | tr -d '\n' | wc -c   # 395 aa
>
> # ritaglio ai residui 128-395 (catena matura, 268 aa)
> {
>   echo ">MJL_mature (128-395)"
>   grep -v '^>' ../input/mjl_precursor.fasta | tr -d '\n' | cut -c128-395 | fold -w 60
> } > mjl_mature.fasta
> ```

**Risultato.** Si ottiene la sola **catena catalitica matura di 268
amminoacidi** (numerazione matura **1–268**), identica a
[`input/mjl_mature.fasta`](../input/mjl_mature.fasta), che contiene tutti gli
elementi funzionali:

| elemento strutturale | residui (maturo) | residui (precursore) |
|---|---|---|
| **triade catalitica** | `Ser145` – `Asp204` – `His256` | `Ser272` – `Asp331` – `His383` |
| **elica del coperchio (*lid*)** | `83–97` (`TNSIRSSIADIQFDF`) | `210–224` |
| **tre ponti disolfuro conservati** | `Cys29–Cys267`, `Cys40–Cys43`, `Cys234–Cys243` | `156–394`, `167–170`, `361–370` |

---

## Passo 2 — Predizione iniziale e la trappola del «coperchio chiuso»

Sulla sequenza matura da 268 residui costruiamo i modelli di partenza con due
strumenti standard:

- **AlphaFold Server** (predizione *ab initio* / deep learning);
- **SWISS-MODEL** in modalità automatica, che seleziona come miglior stampo la
  lipasi di *Rhizopus niveus* (PDB `1LGY`, 71,5% di identità di sequenza,
  37/40 residui della tasca identici → modello **SW02**).

**La lezione strutturale cruciale.** Tutti e sette i modelli ottenuti di
default convergono sulla **conformazione a coperchio chiuso (*closed-lid*)**:
l'RMSD sui Cα del coperchio è $\le 0{,}9\text{ Å}$ rispetto alle strutture
chiuse `1LGY` e `6A0W`, e la superficie accessibile al solvente (SASA) di
`Ser145 Oγ` è appena **~0,6 Å²**.

Le lipasi fungine subiscono infatti *attivazione interfacciale*: in soluzione
acquosa — e nella maggior parte dei cristalli privi di inibitore — l'elica
anfipatica del coperchio sigilla il sito attivo. Un predittore automatico
riproduce fedelmente questo stato inattivo, lasciando una tasca completamente
chiusa in cui nessun substrato può fare docking.

![confronto tra modello a coperchio chiuso e modello aperto](../img/m02-mjl-coperchio.png)

---

## Passo 3 — Modellazione per omologia su stampo aperto

Per ottenere la conformazione cataliticamente attiva occorre guidare la
modellazione con uno stampo cristallizzato **nello stato aperto**, in presenza
di un inibitore nel sito attivo.

- **Scelta dello stampo:** lipasi di *Rhizomucor miehei* (PDB **`4TGL`**,
  catena A, risoluzione 2,6 Å, **55,6%** di identità di sequenza).
- **Modalità:** invio della sequenza matura (268 aa) su **SWISS-MODEL** in
  modalità *User-Template*, imponendo `4TGL` come stampo.

> [!IMPORTANT]
> **Controllo di qualità prima di inviare lo stampo.** Verificare sempre che il
> file PDB dello stampo contenga **tutti gli atomi pesanti** e non solo la
> traccia dei Cα (come accade per esempio in PDB `5TGL`, inutilizzabile per
> modellare le catene laterali del sito attivo).

**Risultato.** Si ottiene il modello a coperchio aperto **SW03** (residui
maturi 5–268): l'elica del coperchio ha un RMSD sui Cα di soli **0,24 Å**
rispetto allo stampo aperto `4TGL` e dista **6,7 Å** dal modello chiuso SW02,
esponendo nettamente la fessura catalitica al solvente e ai futuri substrati.

---

## Passo 4 — Preparazione chimica: protonazione e ponti disolfuro

Prima di mettere il modello in acqua, occorre controllare la chimica dei
residui ionizzabili e dei legami covalenti interni.

> [!WARNING]
> **Trappola frequente: perché la protonazione automatica può sbagliare.**
> Lasciando scegliere a `gmx pdb2gmx` in base alla sola geometria locale dei
> legami a idrogeno, `His144` veniva assegnata come doppiamente protonata
> (`HIP`, carica +1) nel modello aperto e neutra (`HID`) in quello chiuso,
> unicamente a causa del diverso impaccamento del coperchio. Confrontare due
> simulazioni con stati di protonazione incoerenti introduce artefatti
> elettrostatici.

**Procedura adottata a pH 7,0:**

1. **Tautomeri delle istidine fissati esplicitamente** (rinominando i residui
   nel PDB prima di `pdb2gmx`, in modo uniforme in tutti i modelli):
   - `His109 → HIE`, `His144 → HID`, `His208 → HIE`, `His218 → HIE`;
   - **istidina catalitica `His256 → HID`**: l'idrogeno su Nδ1 dona un legame a
     idrogeno ad `Asp204`, lasciando Nε2 deprotonato e pronto ad agire da base
     generale verso `Ser145` (si passa a `HIP` solo negli stadi di reazione in
     cui la catalisi richiede l'istidina protonata).
2. **Generazione della topologia in GROMACS** con campo di forze
   `amber99sb-ildn` e acqua `tip3p`, usando `-ignh` per ricostruire tutti gli
   idrogeni in modo coerente (carica netta della proteina: **+3 e**):

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> gmx pdb2gmx -f model_hid.pdb -o protein.gro -p topol.top -i posre.itp \
>             -ff amber99sb-ildn -water tip3p -ignh 2>&1 | tee pdb2gmx.log
> ```

3. **Verifica dei ponti disolfuro:** controllare in `pdb2gmx.log` che tutti e
   tre i ponti disolfuro (`Cys29–267`, `Cys40–43`, `Cys234–243`) siano stati
   riconosciuti e legati esplicitamente come residui `CYX`:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> grep -i 'Linking CYS' pdb2gmx.log
> ```

Se un ponte manca, la distanza S–S nel modello superava la soglia di `pdb2gmx`
e va forzata (opzione `-ss`) o corretta prima di proseguire.

---

## Passo 5 — Solvatazione, ionizzazione e rilassamento MD a stadi

Un modello di omologia presenta inevitabilmente piccole tensioni steriche e
catene laterali non ancora adattate al solvente. Lo si rilassa con una breve
simulazione controllata:

1. **Scatola e solvente:** scatola dodecaedrica (`gmx editconf -c -d 1.0 -bt
   dodecahedron`, ~30% di atomi d'acqua in meno rispetto a un cubo),
   solvatazione in acqua TIP3P e neutralizzazione con **0,1 M NaCl**
   (`gmx genion -neutral -conc 0.1`).
2. **Minimizzazione dell'energia (*steepest descent*):** rimuove gli urti
   sterici introdotti dalla modellazione per omologia.
3. **Riscaldamento ed equilibratura NPT a stadi:**
   - riscaldamento graduale alla temperatura sperimentale di reazione
     (**323 K / 50 °C**, termostato `v-rescale`) e pressione a **1 bar**
     (barostato `c-rescale`);
   - rilascio progressivo dei vincoli posizionali sugli atomi pesanti:
     **1000 → 100 → 0 kJ mol⁻¹ nm⁻²**;
   - impiego di un **vincolo *flat-bottom* sulla triade catalitica** (tipo di
     legame GROMACS `10`: penalità nulla sotto 2,8–2,9 Å, richiamo elastico
     solo se i residui si allontanano troppo) durante i primi **3 ns** di
     rilassamento, seguito da **5 ns di dinamica NPT completamente libera**
     affinché catene laterali e solvente si adattino senza collassare la
     triade.
4. **Estrazione del recettore:** dalla traiettoria rilassata si estrae uno
   *snapshot* pulito (**t = 3,2 ns**) con coperchio aperto, triade intatta e
   fessura ben accessibile, pronto per docking e simulazioni successive.

---

## Passo 6 — Validazione del modello e controllo del *template bias*

Un modello costruito su uno stampo al 55,6% di identità (`4TGL`) deve sempre
essere sottoposto a controllo rispetto allo stampo più vicino (`1LGY`, 71,5%):
la conformazione aperta è fisicamente stabile, oppure è un semplice artefatto
dello stampo?

Per rispondere eseguiamo due controlli scientifici indipendenti:

1. **Controllo di stabilità in forma apo (3 × 100 ns a 323 K):** si confrontano
   simulazioni MD libere in acqua del modello chiuso SW02 e di quello aperto
   SW03.
   - **SW02 (chiuso)** resta chiuso per tutta la simulazione (SASA della tasca:
     **793–949 Å²**).
   - **SW03 (aperto)** si richiude solo parzialmente in acqua pura (come atteso
     in assenza di interfaccia apolare), mantenendo però una fessura esposta
     (SASA: **1118–1246 Å²**) e la diade catalitica `His256–Asp204` intatta nel
     **96–99%** dei fotogrammi.
2. **Apertura guidata dal modello più vicino (*steered lid-opening*):** si
   parte dal modello chiuso SW02 (derivato da `1LGY`, 71,5% di identità), si
   guida **unicamente l'elica del coperchio** (Cα dei residui 83–97) verso la
   geometria aperta di `4TGL` in **20 ns** mediante vincoli RMSD mobili in
   **PLUMED**, e infine si rilascia il sistema per **3 × 100 ns** di dinamica
   completamente libera. Il sistema converge allo **stesso equilibrio
   parzialmente aperto** di SW03, dimostrando che il modello aperto di MJL non
   è un artefatto dello stampo `4TGL`.

---

## Passo 7 — Verso le applicazioni a valle

Una volta rilassato e validato, il recettore MJL in conformazione aperta (SW03)
può alimentare l'intera filiera computazionale:

- **Docking molecolare:** AutoDock Vina con griglia cubica da 22 Å centrata sul
  sito attivo;
- **Dinamica molecolare olo e metadinamica 2D (*WT-MetaD*):** GROMACS + PLUMED
  con ligandi parametrizzati in GAFF2/AM1-BCC;
- **QM/MM DFT sull'intero enzima:** estrazione di gocce solvatate non
  periodiche dai fotogrammi produttivi della MD per calcoli di reattività
  (es. ORCA 6, `r²SCAN-3c / AMBER99SB-ILDN`).

---

### Riepilogo: le quattro regole d'oro della modellazione proteica

1. **Controlla la sequenza biologica, non solo il file FASTA:** rimuovi peptidi
   segnale e propeptidi assenti nella forma matura.
2. **Verifica lo stato conformazionale dello stampo:** un'alta identità di
   sequenza non basta se lo stampo è in stato inattivo o ha solo gli atomi Cα.
3. **Imponi chimica e protonazione in modo esplicito:** controlla istidine
   catalitiche, tautomeri e ponti disolfuro nei log prima di simulare.
4. **Rilassa e valida:** nessun modello di omologia va usato "a crudo" senza
   minimizzazione, rilassamento in solvente e controlli di stabilità.

---

Avanti — Esercitazione pratica di dinamica molecolare: [00 — Prima di iniziare](00-prima-di-iniziare.md)
