# 06 — Equilibratura: prima NVT, poi NPT

**Tempo: 30 minuti** (circa 13 minuti di calcolo).

La minimizzazione ha eliminato gli urti sterici, ma lascia il sistema a **0 K**
(atomi fermi nei minimi locali). L'equilibratura porta il sistema alle
condizioni fisiche desiderate (**300 K** e **1 bar**) in due stadi consecutivi,
mantenendo vincolati gli atomi pesanti del soluto mentre il solvente si
riorganizza attorno alla proteina.

---

## 1. Creare il file di indice (`index.ndx`)

I file `.mdp` accoppiano al termostato due gruppi distinti — soluto e solvente
— ma il gruppo combinato proteina + ligando non esiste ancora di default:

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> gmx make_ndx -f solv_ions.gro -o index.ndx
> ```

Dall'elenco dei gruppi mostrati (`1 Protein`, `13 JZ4`, `20 Water_and_ions`),
digita nel prompt interattivo di `make_ndx`:

> [!IMPORTANT]
> **Input interattivo dentro `gmx make_ndx`** *(non eseguire come comandi bash)*
> ```text
> 1 | 13
> name 21 Protein_JZ4
> q
> ```

Il comando unisce proteina e ligando nel gruppo `Protein_JZ4` e salva
`index.ndx`.

> **Perché non dare al ligando un termostato separato?** La temperatura è una
> proprietà statistica; calcolarla su soli 22 atomi causerebbe fluttuazioni
> enormi e continue correzioni artificiali. Lo standard è sempre **due gruppi:
> soluto (`Protein_JZ4`) e solvente (`Water_and_ions`)**.

---

## 2. Equilibratura NVT (temperatura a 300 K)

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> gmx grompp -f ../mdp/nvt.mdp -c em.gro -r em.gro -p topol.top -n index.ndx -o nvt.tpr
> gmx mdrun -deffnm nvt -nt 2
> ```

Durata: circa 6 minuti su due thread.

| nuova opzione | funzione |
|---|---|
| `-r em.gro` | struttura di riferimento per i vincoli posizionali (obbligatoria quando `-DPOSRES` è attivo) |
| `-n index.ndx` | file di indice contenente `Protein_JZ4` |

`grompp` segnala una nota innocua (`Removing center of mass motion in the
presence of position restraints...`): su 100 ps di equilibratura con soluto
vincolato non ha conseguenze pratiche.

### Che cosa significa NVT e quali parametri la controllano

**N** particelle, **V** volume e **T** temperatura costanti: la scatola resta
di dimensioni fisse mentre il termostato porta e mantiene il sistema a 300 K
(modellando il bagno termico della soluzione reale).

> [!TIP]
> **Parametri chiave in `nvt.mdp`** *(estratto del file, non è un comando)*
> ```ini
> tcoupl   = v-rescale
> tc-grps  = Protein_JZ4 Water_and_ions
> tau-t    = 0.1 0.1
> ref-t    = 300 300
> pcoupl   = no
> gen-vel  = yes
> gen-temp = 300
> ```

- **`gen-vel = yes`:** genera le velocità iniziali dalla distribuzione di
  Maxwell–Boltzmann a 300 K con seme casuale (per questo repliche diverse
  divergono rapidamente e in ricerca si eseguono più repliche indipendenti).
- **`tcoupl = v-rescale`:** termostato a riscalamento stocastico delle velocità
  (Bussi et al., 2007). A differenza del vecchio termostato di Berendsen (oggi
  deprecato perché sopprime le fluttuazioni termiche), `v-rescale` è robusto e
  campiona correttamente l'insieme canonico.
- **`tau-t = 0.1` ps:** costante di tempo di accoppiamento termico (rapida in
  equilibratura; in produzione si usano tipicamente 0,5–2 ps).
- **`pcoupl = no`:** barostato spento (volume costante).

### Controllare la convergenza della temperatura

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> gmx energy -f nvt.edr -o temperature.xvg <<< "Temperature"
> ```

Risultato atteso:

> [!NOTE]
> **Output atteso** *(non eseguire)*
> ```text
> Energy              Average   Err.Est.      RMSD   Tot-Drift
> -----------------------------------------------------------
> Temperature         300.017       0.27   2.93459    1.59394  (K)
> ```

![temperatura e densità](../img/06-equilibratura.png)

La temperatura raggiunge subito 300 K e oscilla di ±3 K attorno alla media: in
un sistema di ~33 000 atomi le fluttuazioni relative scalano come
$1/\sqrt{N}$, quindi un RMSD di pochi kelvin è fisicamente atteso.

---

## 3. Equilibratura NPT (pressione a 1 bar e densità)

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> gmx grompp -f ../mdp/npt.mdp -c nvt.gro -r nvt.gro -t nvt.cpt -p topol.top -n index.ndx -o npt.tpr
> gmx mdrun -deffnm npt -nt 2
> ```

Altri ~6 minuti. L'opzione **`-t nvt.cpt`** carica il checkpoint di NVT
(velocità e stato del termostato) per proseguire senza discontinuità; in
`npt.mdp` compaiono infatti `gen-vel = no` e `continuation = yes`.

### Che cosa aggiunge NPT

**N** particelle, **P** pressione (1 bar) e **T** temperatura (300 K) costanti,
lasciando variare il volume della scatola. `gmx solvate` riempie la cella con
una densità approssimata: un errore anche del 2% sulla densità equivalrebbe a
simulare la proteina sotto centinaia di bar di pressione.

> [!TIP]
> **Parametri chiave in `npt.mdp`** *(estratto del file, non è un comando)*
> ```ini
> pcoupl           = c-rescale
> pcoupltype       = isotropic
> tau-p            = 1.0
> ref-p            = 1.0
> compressibility  = 4.5e-5
> refcoord-scaling = com
> ```

- **`pcoupl = c-rescale`:** barostato stocastico di riscalamento della cella
  (Bernetti & Bussi, 2020), analogo a `v-rescale`. Campiona correttamente
  l'insieme NPT ed è stabile sia in equilibratura sia in produzione (al
  contrario di Parrinello–Rahman, che può oscillare violentemente se avviato
  lontano dall'equilibrio).
- **`compressibility = 4.5e-5` bar⁻¹:** comprimibilità dell'acqua liquida,
  usata dal barostato per calibrare l'ampiezza del riscalamento.
- **`refcoord-scaling = com`:** essenziale ogni volta che `pcoupl` e i vincoli
  posizionali (`-DPOSRES`) sono attivi insieme. Quando il barostato ridimensiona
  la scatola, `com` riscala in modo coerente anche il centro di massa delle
  coordinate di riferimento, evitando tensioni artificiali sulle molle dei
  vincoli.

### Controllare pressione e densità

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> gmx energy -f npt.edr -o pressione_densita.xvg <<< $'Pressure\nDensity\n'
> ```

Risultato atteso:

> [!NOTE]
> **Output atteso** *(non eseguire)*
> ```text
> Energy              Average   Err.Est.      RMSD   Tot-Drift
> -----------------------------------------------------------
> Pressure            13.7139        9.4   155.118    57.8703  (bar)
> Density             1019.27        0.4   3.63142    2.60341  (kg/m^3)
> ```

- **La pressione istantanea fluttua molto** (±150 bar in una scatola piccola):
  conta solo la media sull'intera finestra (qui compatibile con 1 bar entro
  l'incertezza).
- **La densità è il vero indicatore di convergenza:** converge rapidamente e
  resta piatta attorno a **~1019 kg/m³** (leggermente superiore ai 997 kg/m³
  dell'acqua pura a 300 K per la presenza della proteina e dello 0,15 M NaCl).

---

## Perché vincolare il soluto durante l'equilibratura

Sia `nvt.mdp` sia `npt.mdp` attivano `define = -DPOSRES -DPOSRES_LIG`, legando
ogni atomo pesante della proteina e del ligando alla propria posizione iniziale
con una molla da 1000 kJ mol⁻¹ nm⁻². Così il solvente — inizialmente disposto
in modo artificiale — può rilassarsi e formare il guscio di idratazione senza
deformare la proteina. Nella pagina seguente toglieremo i vincoli e avvieremo
la produzione vera e propria.

---

Avanti: [07 — Produzione e prestazioni](07-produzione-e-prestazioni.md)
