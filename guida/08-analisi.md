# 08 — Analisi della traiettoria

**Tempo: 40 minuti.**

Con la traiettoria pronta, rispondiamo in ordine a tre domande quantitative:

1. **La struttura è stabile?** — RMSD
2. **Quali regioni si muovono di più?** — RMSF
3. **Il ligando resta legato, e grazie a quali interazioni?** — legami a idrogeno e contatti idrofobici

> Tutti i comandi funzionano sia sul tuo `md.xtc` (250 ps) sia sulla
> traiettoria di riferimento `../reference/md_ref.xtc` (5 ns). Eseguili prima
> sulla tua simulazione, poi confronta con i 5 ns (comandi rapidi in fondo alla
> pagina).

Prepara la cartella di analisi:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> cd ~/esercitazione-MD/run
> mkdir -p analysis
> ```

---

## Passo 1 — Correggere le condizioni al contorno periodiche

Durante la simulazione gli atomi vengono salvati ripiegati dentro la cella
periodica: una molecola a cavallo di una faccia può apparire spezzata sui lati
opposti, e l'intero complesso diffonde liberamente nello spazio. Calcolare un
RMSD sulla traiettoria grezza produrrebbe salti artificiali privi di senso.

Prima creiamo un `.tpr` ridotto ai soli 2 636 atomi di `Protein_JZ4` presenti
nel tuo `md.xtc`:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> printf 'Protein_JZ4\n' | gmx convert-tpr -s md.tpr -n index.ndx -o analysis/pl.tpr
> ```

Risultato atteso:

> [!NOTE]
> **Output atteso** *(non eseguire)*
> ```text
> Will write subset Protein_JZ4 of original tpx containing 2636 atoms
> ```

Poi ricomponiamo le molecole intere e centriamo la proteina in ogni fotogramma:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> printf 'Protein\nSystem\n' | gmx trjconv -s analysis/pl.tpr -f md.xtc \
>        -o analysis/traj.xtc -pbc mol -center
> ```

| opzione / scelta | funzione |
|---|---|
| `-pbc mol` | ricompone ogni molecola intera in base al centro di massa |
| `-center` | centra il sistema sul primo gruppo scelto (`Protein`) in ogni fotogramma |
| `Protein` → `System` | centra sulla proteina e salva l'intero subset (`Protein` + `JZ4`) |

> Esegui **sempre** questo passaggio prima di qualsiasi analisi strutturale.

---

## Passo 2 — RMSD: il complesso è stabile?

L'**RMSD** (*Root-Mean-Square Deviation*) misura lo scostamento quadratico
medio tra ciascun fotogramma e la struttura di riferimento, **dopo** averli
sovrapposti in modo ottimale (eliminando traslazioni e rotazioni rigide):

<p align="center"><img src="../img/formula-rmsd.png" width="330" alt="definizione di RMSD"></p>

`gmx rms` chiede due gruppi: il primo per l'allineamento (*least-squares fit*),
il secondo per il calcolo della distanza.

### Scheletro della proteina

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> printf 'Backbone\nBackbone\n' | gmx rms -s analysis/pl.tpr -f analysis/traj.xtc \
>         -o analysis/rmsd_backbone.xvg -tu ns
> ```

Si usa il `Backbone` per verificare la stabilità della struttura terziaria
senza il rumore delle catene laterali superficiali.

### Ligando rispetto alla proteina

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> printf 'Backbone\nJZ4\n' | gmx rms -s analysis/pl.tpr -f analysis/traj.xtc \
>         -o analysis/rmsd_jz4.xvg -tu ns
> ```

Nota la scelta intenzionale: **sovrapposizione sul `Backbone` della proteina,
misura su `JZ4`**. Sovrapporre sul ligando stesso misurerebbe solo la sua
deformazione interna; sovrapporre sulla proteina risponde invece alla domanda
chiave: **il ligando si è spostato dentro la tasca?** Una curva piatta indica
una posa stabile; un gradino segnala un cambio di orientazione; una crescita
continua indica il distacco dal sito.

![RMSD](../img/08-rmsd.png)

---

## Passo 3 — RMSF: quali residui si muovono di più?

Mentre l'RMSD dà un valore per ogni *fotogramma*, l'**RMSF**
(*Root-Mean-Square Fluctuation*) fornisce un valore per ogni *atomo o residuo*,
misurando la fluttuazione attorno alla sua posizione media:

<p align="center"><img src="../img/formula-rmsf.png" width="310" alt="definizione di RMSF"></p>

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> printf 'Protein\n' | gmx rmsf -s analysis/pl.tpr -f analysis/traj.xtc \
>         -o analysis/rmsf_residue.xvg -res
> ```

L'opzione `-res` calcola la media per residuo.

> L'RMSF è l'equivalente simulativo del **fattore B** cristallografico
> ($B = \frac{8\pi^2}{3}\langle u^2\rangle$): confrontare il profilo di RMSF
> con i fattori B sperimentali verifica che le stesse anse flessibili risultino
> mobili sia nel cristallo sia in simulazione.

![RMSF](../img/08-rmsf.png)

---

## Passo 4 — Legami a idrogeno e contatti idrofobici

Verifichiamo ora la domanda iniziale: l'ossidrile di `JZ4` forma davvero un
legame a idrogeno con `Gln102`?

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> gmx hbond -f analysis/traj.xtc -s analysis/pl.tpr \
>           -r 'resname JZ4' -t 'group Protein' \
>           -num analysis/hbnum.xvg \
>           -dist analysis/hbdist.xvg \
>           -o analysis/hbond.ndx
> ```

*Nota:* da GROMACS 2024 `gmx hbond` usa le selezioni `-r` (riferimento) e `-t`
(bersaglio); la vecchia interfaccia interattiva presente in molti tutorial
online è stata rinominata `gmx hbond-legacy`.

> [!NOTE]
> **Output atteso** *(non eseguire)*
> ```text
> Selection 'resname JZ4' has 1 acceptors and 1 donors.
> Selection 'Protein' has 480 acceptors and 255 donors.
> ```

L'unico donatore/accettore su `JZ4` è l'ossidrile `OAB–H11` (se ottenessi `0` e
`0`, manca `at.num` in `jz4_atomtypes.itp`: vedi pagina 03).

### Il criterio geometrico

Di default GROMACS conta un legame a idrogeno quando:

- la distanza **donatore–accettore** è ≤ **0,35 nm** (`-hbr`);
- l'angolo **accettore–donatore–idrogeno** è ≤ **30°** (`-hba`).

Poiché questi valori sono convenzioni geometriche, **riporta sempre le soglie
usate** ogni volta che citi la persistenza percentuale di un legame a idrogeno.

### Identificare i residui coinvolti

La sezione finale di `hbond.ndx` elenca le terne di indici atomici (**donatore,
idrogeno, accettore**):

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> sed -n '/hbonds_/,$p' analysis/hbond.ndx
> ```

Risultato atteso:

> [!NOTE]
> **Output atteso sui 5 ns di riferimento** *(non eseguire)*
> ```text
> [ hbonds_resname JZ4-Protein ]
>    2624   2636   1571
>    2624   2636   1616
> ```

Risali ai nomi atomici in `complex.gro` (l'atomo $n$ si trova alla riga $n+2$):

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> for i in 2624 2636 1571 1616; do awk -v n=$i 'NR==n+2' complex.gro; done
> ```

Risultato atteso:

> [!NOTE]
> **Output atteso** *(non eseguire)*
> ```text
>   164JZ4    OAB 2624   2.341  -2.354  -0.434   <- donatore: ossidrile di JZ4
>   164JZ4    H11 2636   2.374  -2.321  -0.516   <- idrogeno: H11 di JZ4
>    99ALA      O 1571   2.129  -2.235  -0.679   <- accettore: carbonile di Ala99
>   102GLN    OE1 1616   2.410  -2.167  -0.260   <- accettore: carbonile di Gln102
> ```

Senza aver fornito alcun suggerimento a `gmx hbond`, il programma individua
esattamente **i due residui introdotti per mutagenesi (`Gln102` e `Ala99`)**.
Anche la corsa breve da 250 ps trova entrambi gli accettori, ma la persistenza
del legame cambia sensibilmente (**38%** sui 250 ps contro **61%** sui 5 ns):
una chiara dimostrazione di quanto sia incerta la statistica di una traiettoria
corta.

Il legame a idrogeno è però solo una parte del quadro: a bloccare stabilmente
il ligando nella cavità è la corona di contatti idrofobici (vista 3D a sinistra
e schema 2D a destra):

![i contatti del ligando](../img/08-contatti.png)

---

## Passo 5 — Generare i grafici riepilogativi

Prepara un ambiente Python minimale con `numpy` e `matplotlib`:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> python3 -m venv ~/mdvenv
> ~/mdvenv/bin/pip install --quiet numpy matplotlib
> ```

Individua i residui entro 0,45 nm dal ligando per evidenziarli nel grafico
dell'RMSF:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> gmx select -s analysis/pl.tpr -f analysis/traj.xtc \
>     -select 'same residue as (group "Protein" and within 0.45 of resname JZ4)' \
>     -on analysis/pocket.ndx
>
> ~/mdvenv/bin/python - <<'EOF'
> gro = open("complex.gro").read().splitlines()
> resid = [int(l[:5]) for l in gro[2:2 + int(gro[1])]]
> idx = [int(v) for line in open("analysis/pocket.ndx")
>        if not line.startswith("[") for v in line.split()]
> res = sorted({resid[i - 1] for i in idx})
> open("analysis/pocket.txt", "w").write("\n".join(map(str, res)) + "\n")
> print(len(res), "residui delimitano il sito:", res)
> EOF
> ```

Genera la figura a quattro pannelli (`analysis/analysis.png`):

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> ~/mdvenv/bin/python ../scripts/plot_analysis.py analysis/
> ```

Confronto dei valori tipici fra **250 ps** e **5 ns di riferimento**:

| metrica | 250 ps (tua corsa) | 5 ns (`reference/`) |
|---|---|---|
| RMSD backbone (media / 2ª metà) | 0,073 nm / 0,075 ± 0,009 nm | 0,087 nm / 0,090 ± 0,014 nm |
| RMSD ligando `JZ4` (media / 2ª metà) | 0,114 nm / 0,118 ± 0,033 nm | 0,118 nm / 0,121 ± 0,034 nm |
| RMSF sito vs resto proteina | 0,057 vs 0,077 nm | 0,073 vs 0,091 nm |
| persistenza legame a idrogeno | **38%** | **61%** |
| distanza media D–A (soglia 0,35 nm) | 0,306 nm | 0,299 nm |

Scarica l'immagine sul tuo computer per ispezionarla:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> # da un terminale sul tuo portatile (non su Bombina)
> scp <tuo-username>@bombina.deb.unitus.it:~/esercitazione-MD/run/analysis/analysis.png .
> ```

---

## Interpretazione dei risultati

- **RMSD dello scheletro piatto attorno a ~0,09 nm:** struttura terziaria
  pienamente stabile (per proteine globulari ben ripiegate valori < 0,2 nm
  indicano stabilità conformazionale).
- **RMSD del ligando piatto attorno a ~0,12 nm:** il 2-propilfenolo rimane
  saldamente ancorato nella sua posa cristallografica.
- **RMSF minimo nei residui della tasca (0,073 vs 0,091 nm):** la cavità
  sepolta è tra le regioni più rigide della proteina, mentre i picchi
  corrispondono alle estremità N/C-terminali e alle anse esposte al solvente.
- **Legame a idrogeno presente nel ~61% dei fotogrammi (~0,30 nm):** a 300 K
  un singolo legame a idrogeno si rompe e si riforma continuamente.

**Risposta alla domanda iniziale:** la glutammina `Gln102` (mutazione M102Q)
viene effettivamente raggiunta dall'ossidrile del ligando, con cui forma un
legame a idrogeno reale ma transitorio (~6 fotogrammi su 10). A trattenere
stabilmente il ligando nella tasca sono soprattutto i **contatti idrofobici**
con le catene laterali apolari circostanti (`Phe153`, `Phe114`, `Leu118`,
`Leu121`, `Leu84`, `Ile78`), presenti in modo continuo.

---

## Domande di verifica

1. L'RMSD dello scheletro cresce rapidamente nei primi picosecondi e poi
   raggiunge un plateau: perché succede? È un difetto di equilibratura oppure
   un effetto fisico atteso?
2. La persistenza del legame a idrogeno passa dal 38% (250 ps) al 61% (5 ns):
   quale valore riporteresti in una relazione, e che cosa indica questo scarto
   sull'affidabilità statistica di una simulazione breve?
3. L'RMSF dei residui della tasca è più basso rispetto al resto della proteina.
   Formula due spiegazioni distinte (una legata all'architettura della
   proteina, una alla presenza del ligando) e proponi quale simulazione di
   controllo eseguiresti per distinguerle.
4. Come cambierebbe il grafico di RMSD del ligando se avessi allineato i
   fotogrammi su `JZ4` invece che sul `Backbone`, e a quale domanda diversa
   risponderebbe?

---

## Ripetere l'analisi sui 5 ns di riferimento

In alternativa ai singoli comandi, lo script `analyse.sh` esegue tutta la
sequenza in un colpo solo:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> bash ../scripts/analyse.sh ../reference/md_ref.tpr ../reference/md_ref.xtc ref_analysis
> ~/mdvenv/bin/python ../scripts/plot_analysis.py ref_analysis/
> ```

`reference/md_ref.tpr` contiene già i soli 2 636 atomi di `Protein_JZ4` e la
traiettoria è già centrata; i risultati completi per il confronto si trovano in
`reference/analysis/`.

---

Hai completato l'intera esercitazione: dalla preparazione della struttura e
parametrizzazione del ligando fino a solvatazione, equilibratura, produzione e
analisi quantitativa di un complesso proteina–ligando (oltre al caso studio di
modellazione molecolare nella sezione
[Extra](extra-modellazione-molecolare.md)).
