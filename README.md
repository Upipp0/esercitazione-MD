# Modellazione e dinamica molecolare di proteine

### Esercitazione pratica su Bombina

Questa guida è divisa in due parti complementari:

1. **Parte 1 — Modellazione molecolare**: come costruire, rilassare e validare
   la struttura tridimensionale di una proteina partendo dalla sola sequenza
   amminoacidica (caso studio: **lipasi di *Mucor javanicus*, MJL**, esempio
   indipendente dal sistema della Parte 2).
2. **Parte 2 — Dinamica molecolare di un complesso proteina–ligando**:
   esercitazione pratica completa su Bombina, dalla struttura cristallografica
   alla traiettoria e all'analisi quantitativa.

![il sistema simulato](img/00-sistema.png)

Il sistema della Parte 2 è il **lisozima T4 L99A/M102Q con 2-propilfenolo**
([PDB 3HTB](https://www.rcsb.org/structure/3HTB)): **33 382 atomi** totali
(2 636 per proteina e ligando, il resto acqua e ioni). È abbastanza piccolo da
completare l'intera esercitazione in un pomeriggio senza GPU, e pone una
domanda precisa a cui risponderai alla fine:

> Il lisozima è un mutante ingegnerizzato: `Leu99 → Ala` scava una cavità nel
> nucleo idrofobico, mentre `Met102 → Gln` vi introduce un unico gruppo polare.
> L'ossidrile del ligando riesce a trovare quella glutammina e a mantenervi un
> legame a idrogeno?

---

## Programma

### Parte 1 — Modellazione molecolare (caso studio)

| | |
|---|---|
| [Parte 1 – Modellazione molecolare (MJL)](guida/parte1-modellazione-molecolare.md) | dalla sequenza al modello 3D: dominio maturo, trappola del coperchio chiuso, omologia su stampo aperto, protonazione, rilassamento e controllo del *template bias* |

### Parte 2 — Dinamica molecolare (4 ore)

| | | |
|---|---|---|
| 0:00 | [00 – Prima di iniziare](guida/00-prima-di-iniziare.md) | accesso, moduli, che cos'è un campo di forze |
| 0:20 | [01 – La struttura di partenza](guida/01-la-struttura-di-partenza.md) | anatomia di un file PDB e pulizia iniziale |
| 0:45 | [02 – La topologia della proteina](guida/02-la-topologia-della-proteina.md) | `pdb2gmx`, file `.top` e `.gro` |
| 1:15 | [03 – Inserire il ligando](guida/03-inserire-il-ligando.md) | parametrizzazione GAFF2/AM1-BCC e inclusione in topologia |
| 1:45 | [04 – Scatola, acqua e ioni](guida/04-scatola-acqua-ioni.md) | condizioni al contorno periodiche, solvatazione e neutralizzazione |
| 2:05 | [05 – Minimizzazione dell'energia](guida/05-minimizzazione.md) | *steepest descent*, raggi di taglio e PME |
| 2:25 | [06 – Equilibratura](guida/06-equilibratura.md) | NVT, NPT, termostati e barostati |
| 2:55 | [07 – Produzione e prestazioni](guida/07-produzione-e-prestazioni.md) | simulazione di produzione e ottimizzazione di `mdrun` |
| 3:20 | [08 – Analisi](guida/08-analisi.md) | RMSD, RMSF, legami a idrogeno, contatti e grafici |

Ogni pagina indica esattamente i comandi da eseguire, l'output atteso e la
teoria necessaria nel momento in cui serve.

---

## Configurazione iniziale su Bombina

```bash
ssh <tuo-username>@bombina.deb.unitus.it

git clone https://github.com/Upipp0/esercitazione-MD.git
cd esercitazione-MD

module use /modules
module load gromacs/2026.2
gmx --version | head -3
```

Se l'ultimo comando stampa `GROMACS version: 2026.2`, l'ambiente è pronto.

> **Bombina non dispone di un gestore di code.** Ogni comando parte subito
> sugli stessi 32 thread hardware condivisi da tutta l'aula. Rispetta il numero
> di thread indicato dalla guida (`-nt 2`): occupare l'intera macchina blocca
> il lavoro degli altri, e l'esercitazione è calibrata per completarsi in tempo
> con due soli thread.

---

## Contenuto del repository

| | |
|---|---|
| `guida/` | la Parte 1 sulla modellazione e le nove pagine della Parte 2 |
| `input/` | struttura cristallografica `3HTB.pdb` e parametri del ligando già pronti |
| `mdp/` | file di configurazione GROMACS commentati per ogni stadio |
| `scripts/` | script per grafici, analisi e recupero rapido (`catch_up.sh`) |
| `reference/` | traiettoria di riferimento da 5 ns già completata con la relativa analisi |
| `img/` | tutte le figure della guida |
| `scripts/figure/` | gli script PyMOL e matplotlib che generano le figure |

Tutte le figure molecolari e i grafici provengono direttamente da questi dati
(PyMOL e matplotlib) e possono essere rigenerati sulla tua traiettoria. Per
esempio:

```bash
pymol -cq scripts/figure/fig_minimizzazione.py -- run/solv_ions.gro run/em.gro img
```

**`reference/` è la tua rete di sicurezza.** L'analisi della pagina 08 si
esegue sulla traiettoria che produci tu; se però la tua corsa fosse in ritardo
o volessi una statistica migliore rispetto ai 250 ps didattici, gli stessi
identici comandi funzionano sulla traiettoria di riferimento da 5 ns.

---

## Risultato finale

Al termine dell'esercitazione otterrai una figura completa come questa:

![analisi](reference/analysis/analysis.png)

e saprai interpretare fisicamente ciascuno dei quattro pannelli.

---

### Nota sui nomi di file e cartelle

La guida è in italiano, mentre i nomi di cartelle (`input`, `mdp`, `scripts`,
`reference`) e file sono in inglese per mantenere i comandi compatti,
standardizzati e pronti per il copia-incolla.
