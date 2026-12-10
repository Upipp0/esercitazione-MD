# 05 — Minimizzazione dell'energia

**Tempo: 20 minuti** (circa 1 minuto di calcolo).

---

## Perché serve la minimizzazione

Il sistema assemblato finora è lontano dall'equilibrio meccanico: `gmx solvate`
rimuove le acque sovrapposte usando solo un criterio approssimativo di raggi
atomici, `gmx genion` sostituisce acque con ioni senza rilassare i vicini, e la
struttura cristallografica non è ancora adattata al nostro campo di forze.

Di conseguenza rimangono coppie di atomi troppo vicine. Nel potenziale di
Lennard-Jones la repulsione cresce in modo esplosivo al diminuire della
distanza:

<p align="center"><img src="../img/formula-lennard-jones.png" width="200" alt="repulsione di Lennard-Jones"></p>

Dimezzare la distanza moltiplica la repulsione per $2^{12} = 4096$. Avviare la
dinamica direttamente da questa configurazione produrrebbe forze enormi, passi
unfisici e l'arresto immediato della simulazione (`LINCS warning` o `nan`).

Ecco il contatto acqua–proteina peggiore del nostro sistema, prima e dopo la
minimizzazione:

![prima e dopo la minimizzazione](../img/05-minimizzazione.png)

Prima della minimizzazione, un ossigeno dell'acqua si trova a **1,74 Å** dal
carbonile di `Lys48`, e le molecole d'acqua non sono ancora orientate in modo
elettrostaticamente favorevole. Dopo la minimizzazione la coppia si assesta a
**~2,8 Å** e le acque ruotano formando una rete ordinata di **legami a
idrogeno** con la proteina e tra loro.

La **minimizzazione dell'energia** fa scendere il sistema lungo la superficie
di energia potenziale finché tutte le forze scendono sotto una soglia sicura.
Non è dinamica: non scorre il tempo e non ci sono velocità né temperatura.

---

## Eseguire la minimizzazione

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> gmx grompp -f ../mdp/em.mdp -c solv_ions.gro -p topol.top -o em.tpr
> gmx mdrun -deffnm em -nt 2
> ```

- **Nessun `-maxwarn`:** ora il sistema è neutro; qualunque avviso va letto e
  compreso.
- **`-deffnm em`:** assegna il prefisso `em.` a tutti i file di output
  (`em.gro`, `em.edr`, `em.log`, `em.trr`).
- **`-nt 2`:** usa esattamente **due thread totali**.

> [!WARNING]
> **Usa `-nt`, non `-ntomp`.** Su una macchina condivisa la differenza è
> critica: `-ntomp 2` fissa 2 thread OpenMP *per rank MPI*, lasciando a `mdrun`
> la libertà di avviare 16 rank (32 thread totali = l'intera Bombina!). `-nt 2`
> limita invece il totale a due thread.

Dopo pochi secondi compare il riepilogo:

> [!NOTE]
> **Output atteso** *(non eseguire)*
> ```text
> Steepest Descents converged to Fmax < 1000 in 778 steps
> Potential Energy  = -5.2527219e+05
> Maximum force     =  9.8748755e+02 on atom 1709
> ```

*Nota:* i tuoi valori differiranno leggermente (di qualche centinaio di passi e
di ~0,1% sull'energia) perché `gmx genion` posiziona gli ioni in modo casuale:
è del tutto normale.

### Come leggere il risultato

- **`Potential Energy ≈ -5,2e+05 kJ/mol`:** grande e negativa, come atteso per
  una scatola d'acqua con una rete di legami a idrogeno. Un valore positivo
  indica un errore grave.
- **`Maximum force < 1000 kJ mol⁻¹ nm⁻¹`:** il criterio di arresto è sulla
  **forza massima su un singolo atomo**, perché basta un solo urto sterico
  irrisolto per far fallire la dinamica.
- **`converged ...`:** se la minimizzazione non convergesse in 50 000 passi,
  controlla `Maximum force`: se è dell'ordine di $10^5$ o superiore c'è una
  compenetrazione da correggere nella preparazione.

---

## I parametri di `em.mdp`

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> cat ../mdp/em.mdp
> ```

### `integrator = steep`, `emtol = 1000.0`, `emstep = 0.01`

L'algoritmo **discesa più ripida (*steepest descent*)** sposta a ogni iterazione
ciascun atomo nella direzione della forza risultante:

<p align="center"><img src="../img/formula-discesa.png" width="300" alt="passo della discesa più ripida"></p>

Se l'energia scende, il passo $h_n$ aumenta; se sale, il passo viene scartato e
dimezzato. È un metodo semplice e robusto, ideale per eliminare rapidamente gli
urti iniziali fino alla soglia `emtol = 1000 kJ mol⁻¹ nm⁻¹`.

### `cutoff-scheme = Verlet` e `rvdw = 1.0`

Calcolare tutte le $N^2$ coppie non legate sarebbe proibitivo: ogni atomo
mantiene quindi una **lista dei vicini** entro un raggio di taglio (*cutoff*)
`rvdw = 1.0 nm`, aggiornata ogni `nstlist` passi. Per Lennard-Jones (che decade
come $r^{-6}$) il troncamento a 1 nm è ben giustificato, e la coda residua è
corretta analiticamente (`DispCorr`) negli stadi successivi. Lo schema moderno
`Verlet` dimensiona automaticamente un margine di sicurezza attorno al raggio
di taglio (vedi pagina 07).

### `coulombtype = PME` — elettrostatica a lungo raggio

Il potenziale elettrostatico decade lentamente come $r^{-1}$ e **non può essere
troncato bruscamente**: un semplice *cutoff* elettrostatico genera artefatti
gravi nella struttura del solvente e nella distribuzione degli ioni.

Il metodo **Particle-Mesh Ewald (PME)** scompone ogni carica puntiforme in:

1. un contributo **a corto raggio schermato**, sommato direttamente nello
   spazio reale entro `rcoulomb`;
2. una distribuzione **liscia a lungo raggio**, risolta in modo efficiente
   nello spazio reciproco su una griglia mediante trasformate di Fourier rapide
   (FFT), con costo $\mathcal{O}(N \log N)$.

| parametro | ruolo |
|---|---|
| `fourierspacing = 0.12` | spaziatura della griglia FFT (nm): più fine = più accurata e più lenta |
| `pme-order = 4` | ordine di interpolazione sulla griglia (cubica) |

> **`rcoulomb` non cambia l'accuratezza di PME**, ma sposta solo il carico tra
> spazio reale e spazio reciproco. Per questo `mdrun -tunepme` può ottimizzarlo
> automaticamente durante l'esecuzione (pagina 07).

---

## Estrarre l'energia potenziale con `gmx energy`

> [!CAUTION]
> $\color{#da3633}{\textsf{\textbf{COMMAND}}}$
> ```bash
> gmx energy -f em.edr -o potential.xvg <<< "Potential"
> ```

Il file `.edr` conserva tutte le serie temporali energetiche; useremo lo stesso
comando alla pagina 06 per verificare temperatura, pressione e densità.

---

Avanti: [06 — Equilibratura](06-equilibratura.md)
