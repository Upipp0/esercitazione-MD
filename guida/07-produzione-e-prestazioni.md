# 07 — Produzione e ottimizzazione delle prestazioni

**Tempo: 25 minuti.** Avvia la simulazione nei primi due minuti, poi leggi il
resto mentre il calcolo prosegue.

---

## Avviare la simulazione di produzione

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> gmx grompp -f ../mdp/md.mdp -c npt.gro -t npt.cpt -p topol.top -n index.ndx -o md.tpr
> gmx mdrun -deffnm md -nt 2
> ```

Nota l'assenza di `-r`: in `md.mdp` non è più presente `define = -DPOSRES ...`,
quindi proteina e ligando si muovono finalmente liberi. Solo da qui in poi la
traiettoria descrive la dinamica fisica del complesso.

Su due thread servono circa **16 minuti** per 250 ps.

### Le impostazioni chiave di `md.mdp`

> [!TIP]
> **Parametri chiave in `md.mdp`** *(estratto del file, non è un comando)*
> ```ini
> nsteps             = 125000      ; 250 ps con passo dt = 0.002 ps (2 fs)
> nstxout-compressed = 1000        ; salva 1 fotogramma ogni 2 ps -> 125 fotogrammi
> compressed-x-grps  = Protein_JZ4 ; salva solo proteina e ligando
> continuation       = yes
> gen-vel            = no
> ```

Salvare il solo gruppo `Protein_JZ4` riduce il file `.xtc` di dodici volte
(~1 MB invece di 13 MB), scartando il 92% di atomi d'acqua non necessari alle
analisi della pagina 08. Su produzioni reali da centinaia di nanosecondi,
decidere in anticipo cosa salvare evita di saturare il disco.

> **250 ps è una durata didattica, non scientifica.** Le catene laterali
> ruotano su scala di 1–10 ns, le anse si riarrangiano in decine o centinaia di
> ns e il distacco di un ligando richiede microsecondi o più. Da 250 ps puoi
> verificare che il complesso sia stabile e ben preparato; per statistiche più
> solide userai anche la traiettoria `reference/` da 5 ns.

---

## Come funziona l'integratore e come accelerare `mdrun`

Tutte le tecniche che seguono eseguono **la stessa fisica in meno tempo**
(quando un parametro cambia il risultato fisico, non è un'ottimizzazione ma un
modello diverso).

### Integratore *leap-frog* e limite sul passo temporale

![integratore leap-frog e stabilità del passo](../img/07-integrazione.png)

L'opzione `integrator = md` utilizza l'**algoritmo *leap-frog***: posizioni
$x(t)$ e velocità $v(t + \Delta t/2)$ sono sfalsate di mezzo passo e si
aggiornano alternativamente («a cavallina»), offrendo ottima stabilità numerica
a costo nullo.

Come mostra il pannello B, il passo temporale $\Delta t$ ha un limite rigido
imposto dalla **vibrazione più veloce del sistema**: superandolo, l'energia
totale cresce esponenzialmente e la simulazione fallisce in pochi passi. Nelle
biomolecole il moto più veloce è lo stiramento (*stretching*) dei legami con
l'idrogeno (`X–H`); congelandoli tramite `constraints = h-bonds` (algoritmo
LINCS) possiamo portare $\Delta t$ da **0,5 fs** a **2 fs** (un fattore 4×).

---

### Regola zero: misurare prima di ottimizzare

La velocità di una simulazione si misura in **ns/day**, riportata in fondo a
`md.log`:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> tail -6 md.log
> ```

Risultato atteso:

> [!NOTE]
> **Output atteso** *(non eseguire)*
> ```text
>                Core t (s)   Wall t (s)        (%)
>        Time:     1910.803      955.401      200.0
>                  (ns/day)    (hour/ns)    (ms/step)  (Matom*steps/s)
> Performance:       22.609        1.062        7.643            4.368
> ```

Per fare un benchmark rapido senza lanciare l'intera corsa, esegui poche
migliaia di passi azzerando il cronometro dopo il transitorio iniziale:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> gmx mdrun -s md.tpr -deffnm bench -nsteps 4000 -resetstep 1000 -nt 4 -noconfout
> ```

### Dove si spende il tempo di calcolo

Sopra la riga `Performance`, `md.log` elenca il peso percentuale di ogni fase:

> [!NOTE]
> **Output atteso da `md.log`** *(non eseguire)*
> ```text
>  Activity:              Num   Num      Call    Wall time     Giga-Cycles
>                         Ranks Threads  Count      (s)        total sum    %
> ----------------------------------------------------------------------------
>  Domain decomp.            1   32       1001       1.561       139.899   2.4
>  Neighbor search           1   32       1001       2.297       205.848   3.5
>  Force                     1   32      50001      36.561      3275.865  56.2
>  PME mesh                  1   32      50001      18.958      1698.620  29.2
>  NB X/F buffer ops.        1   32     100002       2.473       221.544   3.8
>  Update                    1   32      50001       0.966        86.572   1.5
>  Constraints               1   32      50003       1.828       163.799   2.8
> ```

**Forze a corto raggio (56%) e griglia PME (29%) assorbono l'85% del tempo**;
tutto il resto è trascurabile. È lì che conviene agire.

---

### Le leve principali di ottimizzazione

#### 1. Numero di thread (`-nt` vs `-ntomp`)

Benchmark su Bombina per questo sistema (33 382 atomi, $\Delta t = 2\text{ fs}$,
solo CPU):

| `-nt` | ns/day | tempo per 250 ps | efficienza per thread |
|---:|---:|---:|---:|
| 2 | 22,6 | 16 min | 100% |
| 4 | 43,4 | 8 min | 96% |
| 8 | 74,9 | 5 min | 83% |
| 16 | 123,4 | 3 min | 68% |
| 32 | 134,0 | 2,7 min | 37% |

Lo scaling è sublineare: passare da 16 a 32 thread (sfruttando
l'*hyper-threading* sugli stessi 16 core fisici) fa guadagnare appena il **9%**
di velocità a fronte del doppio dei thread. Dividere la macchina tra molti
utenti a `-nt 2` garantisce un rendimento complessivo nettamente superiore.

> [!WARNING]
> **Non confondere `-ntomp` con `-nt`** *(confronto esemplificativo — usa sempre `-nt 2`)*
> ```diff
> - gmx mdrun -ntomp 2    # SBAGLIATO: avvia 16 rank x 2 thread = 32 thread totali!
> + gmx mdrun -nt 2       # CORRETTO: avvia 1 rank x 2 thread = 2 thread totali
> ```

#### 2. *Hydrogen Mass Repartitioning* (HMR) — raddoppiare il passo a 4 fs

Con `constraints = h-bonds`, lo stiramento `X–H` è congelato, ma i moti di
piegatura (*bending*) e rotazione degli idrogeni restano veloci per via della
loro massa piccola. La **ripartizione della massa degli idrogeni (HMR)**
trasferisce una parte della massa dall'atomo pesante legato a ciascun idrogeno,
lasciando invariata la massa totale e la distribuzione di Boltzmann
all'equilibrio, ma rallentando abbastanza i moti degli idrogeni da consentire
**$\Delta t = 4\text{ fs}$**.

Da GROMACS 2024 basta una riga nel `.mdp`:

> [!TIP]
> **Parametri `.mdp` per HMR** *(non è un comando)*
> ```ini
> mass-repartition-factor = 3     ; triplica la massa degli idrogeni
> dt                      = 0.004 ; raddoppia il passo temporale
> ```

Puoi misurare subito l'accelerazione (~1,9× a parità di thread):

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> sed -e 's/^dt .*/dt = 0.004/' -e 's/^nsteps .*/nsteps = 62500/' \
>     -e '/^dt/a mass-repartition-factor = 3' ../mdp/md.mdp > md_hmr.mdp
> gmx grompp -f md_hmr.mdp -c npt.gro -t npt.cpt -p topol.top -n index.ndx -o hmr.tpr
> gmx mdrun -s hmr.tpr -deffnm bench_hmr -nsteps 4000 -resetstep 1000 -nt 2 -noconfout
> ```

**Limite fisico di HMR:** le proprietà di equilibrio e il campionamento
conformazionale non cambiano, ma la **cinetica fine degli idrogeni** (spettri
vibrazionali, effetti isotopici cinetici, trasferimenti protonici ultraveloci)
non è più affidabile e non va calcolata con HMR.

#### 3. Vincolare i thread ai core (`-pin on`)

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> gmx mdrun -deffnm md -nt 2 -pin on
> ```

Impedisce al sistema operativo di migrare i thread tra core diversi (evitando
di invalidare la cache). Se più utenti attivano il pinning sulla stessa
macchina, ciascuno deve indicare un offset distinto (`-pinoffset 0`, `2`, `4`,
…).

#### 4. Bilanciamento automatico PME (`-tunepme`)

Attivo di default: nei primi passi `mdrun` regola automaticamente il confine
tra spazio reale (`rcoulomb`) e griglia reciproca PME finché i due tempi si
equivalgono, senza alterare l'accuratezza. Non modificare `rcoulomb` o
`fourierspacing` a mano, e usa sempre `-resetstep` nei benchmark per escludere
questa fase di taratura.

#### 5. Aggiornamento della lista dei vicini (`nstlist`)

![la lista dei vicini e il margine di Verlet](../img/07-nstlist.png)

Ricostruire la lista dei vicini meno spesso (alzando `nstlist`, es. da 20 a 40)
riduce il costo degli aggiornamenti, ma costringe GROMACS ad allargare il
margine di sicurezza (*Verlet buffer*) così che nessun atomo entri entro
$r_{\text{taglio}}$ senza essere già in lista. Poiché GROMACS dimensiona
automaticamente il margine tramite `verlet-buffer-tolerance`, variare `nstlist`
non riduce l'accuratezza; su CPU il valore ottimale è tipicamente 20–40, su GPU
può superare 100.

#### 6. Che cosa NON fare per andare più veloce

| scorciatoia sbagliata | perché evitarla |
|---|---|
| ridurre `rcoulomb` | PME compensa nello spazio reciproco: nessun guadagno reale e rischio di violare l'immagine minima |
| `coulombtype = cut-off` | introduce artefatti elettrostatici gravi (pagina 05) |
| eliminare l'acqua esplicita | cambia la fisica del sistema; il solvente implicito è un modello diverso con approssimazioni proprie |
| occupare tutti i 32 thread su macchina condivisa | +9% per un singolo processo, forte rallentamento per tutti gli altri |

---

## Riprendere una simulazione interrotta

`mdrun` salva automaticamente un checkpoint (`md.cpt`) ogni 15 minuti. In caso
di interruzione, riprendi esattamente dallo stesso stato (posizioni, velocità,
termostato, barostato e generatore casuale):

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> gmx mdrun -deffnm md -nt 2 -cpi md.cpt
> ```

Puoi anche fissare un limite di tempo pulito con `-maxh 0.5` (mezz'ora): il
programma scrive il checkpoint e chiude ordinatamente invece di essere
interrotto bruscamente durante la scrittura.

---

## Verifica a fine simulazione

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> tail -6 md.log
> ls -la md.xtc
> ```

Dovresti trovare `md.xtc` (~1 MB, 125 fotogrammi di 2 636 atomi). Conserva
anche `md.tpr`: entrambi sono indispensabili per l'analisi della pagina 08.

---

Avanti: [08 — Analisi](08-analisi.md)
