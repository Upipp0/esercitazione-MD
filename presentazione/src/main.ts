/**
 * Missione Bombina-IV — M1 shell: persistent starship lab (SpaceScene),
 * procedural audio (AudioEngine), smoked-glass HUD (HudShell) and the
 * chapter/beat camera rail (StoryEngine) with 11 station placeholders.
 * The decoded 3HTB specimen stays mounted on `space.stageGroup`.
 */
import './style.css';
import * as THREE from 'three';

import htb3Raw from './data/3htb_crystal.json';
import jz4Raw from './data/jz4_full.json';
import { SURFACES } from './data/surfaces_b64';
import type { Htb3CrystalData, Jz4FullData, SurfacesBundle } from './data/types';

import { SpaceScene } from './engine/SpaceScene';
import { AudioEngine } from './engine/AudioEngine';
import { StoryEngine } from './engine/StoryEngine';
import type { CameraPose, ChapterDef } from './engine/StoryEngine';
import { HudShell } from './ui/HudShell';
import { ProteinViewer } from './mol/MolViewer';
import type { SelectionTarget } from './mol/MolViewer';
import { MolecularPicker, SpecimenPanel, residueInfo3HTB } from './mol/Picking';
import type { ToolbarAction } from './mol/Picking';
import { SequenceBar } from './mol/SequenceBar';
import type { SequenceItem } from './mol/SequenceBar';
import { mountInteractiveFormula } from './math3b1b/MathOverlay';
import type { FormulaTerm, InteractiveFormulaHandle } from './math3b1b/MathOverlay';
import { createPotentialPlot, POTENTIAL_COLORS } from './math3b1b/PlotCanvas';
import type { PotentialKind, PotentialPlotHandle } from './math3b1b/PlotCanvas';

// ----------------------------------------------------------------------------- data
const htb3 = htb3Raw as unknown as Htb3CrystalData;
const jz4 = jz4Raw as unknown as Jz4FullData;
const surfaces = SURFACES as unknown as SurfacesBundle;

// ----------------------------------------------------------------------------- engines
const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('#app not found');

const space = new SpaceScene(app);
const audio = new AudioEngine();
const hud = new HudShell(document.body);

// ----------------------------------------------------------------------------- specimen (3HTB + JZ4)
const viewer = new ProteinViewer(htb3, jz4, surfaces.htb3);
space.stageGroup.add(viewer.root);

// JZ4 centroid → pocket camera target
const pocketVec = new THREE.Vector3();
for (const a of jz4.atoms) pocketVec.add(new THREE.Vector3(a.inProt[0], a.inProt[1], a.inProt[2]));
pocketVec.multiplyScalar(1 / Math.max(jz4.atoms.length, 1));
const P: [number, number, number] = [pocketVec.x, pocketVec.y, pocketVec.z];

const pose = (pos: [number, number, number], target: [number, number, number] = [0, 0, 0], fov?: number): CameraPose => ({
  pos,
  target,
  fov,
});
const nearPocket = (dx: number, dy: number, dz: number): [number, number, number] => [P[0] + dx, P[1] + dy, P[2] + dz];

// ----------------------------------------------------------------------------- stations
const chapters: ChapterDef[] = [
  {
    id: 'intro',
    shortLabel: 'Intro',
    title: 'Briefing di missione',
    stationName: 'Ponte di Osservazione',
    mood: 'bridge',
    beats: [
      {
        id: 'benvenuti',
        title: 'Benvenuti a bordo della Bombina-IV',
        subtitle: 'Dinamica molecolare del lisozima T4 L99A/M102Q con il ligando JZ4',
        bodyHtml:
          '<p>Davanti a voi galleggia il <strong>lisozima T4</strong> (PDB <code>3HTB</code>) con il ligando <em>JZ4</em> ' +
          '(arancione) nella cavità idrofobica e i residui mutati <strong>Ala99</strong> e <strong>Gln102</strong> (blu).</p>' +
          '<p>In quattro ore percorreremo l\'intera pipeline GROMACS: dalla struttura cristallografica a 5 ns di traiettoria.</p>',
        presenterNote:
          'Presentare la missione: domanda guida «L\'ossidrile di JZ4 trova davvero la Gln102?». Mostrare i comandi da tastiera e il controllo audio.',
        camera: pose([0, 10, 76]),
      },
      {
        id: 'comandi',
        title: 'Come si naviga',
        bodyHtml:
          '<ul><li><code>←</code>/<code>→</code> passo precedente / successivo, <code>Shift</code> per saltare stazione</li>' +
          '<li><code>R</code> riallinea la vista · <code>L</code> modalità aula · <code>M</code> musica</li>' +
          '<li><code>P</code> note del relatore · <code>C</code> comando da eseguire su Bombina</li></ul>' +
          '<p>Trascinate per ruotare il campione, rotella per lo zoom.</p>',
        presenterNote: 'Far provare agli studenti la rotazione libera: il volo di camera si interrompe appena si trascina.',
        camera: pose([-46, 22, 52]),
      },
    ],
  },
  {
    id: '00',
    shortLabel: '00',
    title: 'Prima di iniziare',
    stationName: 'Banco di Calibrazione',
    mood: 'bridge',
    ...(() => {
      let formulaHandle: InteractiveFormulaHandle | null = null;
      let potPlot: PotentialPlotHandle | null = null;
      let activeKind: PotentialKind = 'bond';
      const FF_TERMS: FormulaTerm[] = [
        { id: 'bond', label: 'Legami', tex: 'V_{\\text{leg}}', color: POTENTIAL_COLORS.bond, description: 'Molle armoniche k_b(r − r₀)² lungo ogni legame covalente.' },
        { id: 'angle', label: 'Angoli', tex: 'V_{\\text{ang}}', color: POTENTIAL_COLORS.angle, operatorBefore: '+', description: 'Molle armoniche k_θ(θ − θ₀)² fra tre atomi consecutivi.' },
        { id: 'dihedral', label: 'Diedri', tex: 'V_{\\text{died}}', color: POTENTIAL_COLORS.dihedral, operatorBefore: '+', description: 'Barriere periodiche di torsione attorno ai legami centrali.' },
        { id: 'lj', label: 'Lennard-Jones', tex: 'V_{\\text{LJ}}', color: POTENTIAL_COLORS.lj, operatorBefore: '+', description: 'Repulsione r⁻¹² a corto raggio e attrazione dispersiva r⁻⁶.' },
        { id: 'coulomb', label: 'Coulomb', tex: 'V_{\\text{Coul}}', color: POTENTIAL_COLORS.coulomb, operatorBefore: '+', description: 'Interazioni elettrostatiche tra cariche parziali qᵢqⱼ / rᵢⱼ.' },
      ];
      const cleanup = (): void => {
        formulaHandle?.dispose();
        formulaHandle = null;
        potPlot?.dispose();
        potPlot = null;
      };
      return {
        unmount: () => cleanup(),
        update: (_dt: number, elapsed: number) => {
          if (!potPlot) return;
          const xNorm = 0.5 + 0.38 * Math.sin(elapsed * 1.45);
          potPlot.setBead(xNorm);
        },
        beats: [
          {
            id: 'bombina',
            title: 'Calibrazione del campo di forze',
            bodyHtml:
              '<p>Su <strong>Bombina</strong> (16 core, AVX-512, nessuna GPU) integriamo Newton con il potenziale <em>amber99sb-ildn</em>.</p>' +
              '<p>Clicca o sfiora un termine della formula per esplorarne la curva energetica:</p>',
            presenterNote: 'Spiegare perché useremo sempre -nt 2 e collegare i 5 termini del campo di forze alle curve 3B1B.',
            bombinaCmd: 'module use /modules\nmodule load gromacs/2026.2\ngmx --version | head -20',
            camera: pose([38, 14, 62]),
            onEnter: (ctx) => {
              cleanup();
              activeKind = 'bond';
              formulaHandle = mountInteractiveFormula(
                ctx.hud.mathSlot,
                'V(\\mathbf{r}) =',
                FF_TERMS,
                (id) => {
                  activeKind = id as PotentialKind;
                  potPlot?.setKind(activeKind);
                  ctx.audio.playClick();
                },
                'bond',
              );
              potPlot = createPotentialPlot(ctx.hud.mathSlot, { height: 158 });
              potPlot.setKind(activeKind);
            },
            onExit: () => cleanup(),
          },
        ],
      };
    })(),
  },
  {
    id: '01',
    shortLabel: '01',
    title: 'La struttura di partenza',
    stationName: 'Scanner Cristallografico',
    mood: 'scanner',
    beats: [
      {
        id: 'pdb',
        title: 'Scansione di 3HTB',
        bodyHtml:
          '<p>Il file PDB contiene 1364 atomi di proteina, acque cristallografiche, <code>PO4</code>, <code>BME</code> e il ligando.</p>' +
          '<p>Teniamo proteina e JZ4, scartiamo il resto e risolviamo le conformazioni alternative (<code>altLoc</code>).</p>',
        presenterNote: 'Far notare la cavità idrofobica sotto la superficie traslucida.',
        bombinaCmd: "cd ~/esercitazione-MD/run\ncp ../input/3HTB.pdb .\ngrep -c '^ATOM' 3HTB.pdb\ngrep '^HETATM' 3HTB.pdb | cut -c18-20 | sort | uniq -c",
        camera: pose([0, 58, 48]),
      },
      {
        id: 'cavita',
        title: 'La cavità di Ala99 e Gln102',
        bodyHtml:
          '<p>Le mutazioni <strong>L99A</strong> e <strong>M102Q</strong> creano una tasca polare in cui si inserisce JZ4.</p>',
        presenterNote: 'Zoom sulla tasca: arancione = JZ4, blu = residui mutati.',
        camera: pose(nearPocket(18, 10, 26), P, 40),
      },
    ],
  },
  {
    id: '02',
    shortLabel: '02',
    title: 'La topologia della proteina',
    stationName: 'Sala Topologia',
    mood: 'topology',
    beats: [
      {
        id: 'pdb2gmx',
        title: 'pdb2gmx e topol.top',
        bodyHtml:
          '<p><code>gmx pdb2gmx</code> aggiunge gli idrogeni, assegna i parametri <em>amber99sb-ildn</em> e scrive ' +
          '<code>topol.top</code> con le direttive <code>[ atoms ]</code>, <code>[ bonds ]</code>, <code>[ angles ]</code>, <code>[ dihedrals ]</code>.</p>',
        presenterNote: 'Carica netta della proteina: +6 e. Ricordare l\'accoppiamento campo di forze / modello d\'acqua (tip3p).',
        bombinaCmd:
          'gmx pdb2gmx -f protein.pdb \\\n            -o protein_processed.gro \\\n            -p topol.top \\\n            -i posre.itp \\\n            -ff amber99sb-ildn \\\n            -water tip3p',
        camera: pose([-58, 8, 44]),
      },
    ],
  },
  {
    id: '03',
    shortLabel: '03',
    title: 'Inserire il ligando',
    stationName: 'Fucina del Ligando',
    mood: 'forge',
    beats: [
      {
        id: 'jz4',
        title: 'Forgiare JZ4',
        bodyHtml:
          '<p>Dai 10 atomi pesanti cristallografici Open Babel aggiunge gli idrogeni; <em>acpype</em> con GAFF2 e cariche AM1-BCC ' +
          'genera la topologia del ligando.</p><p>L\'ordine degli <code>#include</code> in <code>topol.top</code> è decisivo.</p>',
        presenterNote: 'Errore tipico: [ atomtypes ] dopo [ moleculetype ] → «Atomtype c3 not found».',
        bombinaCmd: 'obabel -ipdb jz4_crystal.pdb -omol2 -O jz4_h.mol2 -h\nacpype -i jz4_h.mol2 -b JZ4 -n 0 -a gaff2 -c bcc',
        camera: pose(nearPocket(-20, 6, 24), P, 38),
      },
    ],
  },
  {
    id: '04',
    shortLabel: '04',
    title: 'Scatola, acqua e ioni',
    stationName: 'Stanza Olografica PBC',
    mood: 'hologram',
    beats: [
      {
        id: 'box',
        title: 'Contenimento periodico',
        bodyHtml:
          '<p>Il complesso viene centrato in un <strong>dodecaedro rombico</strong> a 1.0 nm dai bordi, riempito di acqua TIP3P ' +
          'e neutralizzato con ioni Na⁺/Cl⁻.</p>',
        presenterNote: 'Dodecaedro vs cubo: circa −29% di volume, migliaia di acque in meno.',
        bombinaCmd:
          'gmx editconf -f complex.gro -o box.gro -c -d 1.0 -bt dodecahedron\ngmx solvate -cp box.gro -cs spc216.gro -o solv.gro -p topol.top\ngmx grompp -f ../mdp/ions.mdp -c solv.gro -p topol.top -o ions.tpr -maxwarn 1',
        camera: pose([0, 34, 70]),
      },
    ],
  },
  {
    id: '05',
    shortLabel: '05',
    title: 'Minimizzazione dell\'energia',
    stationName: 'Nucleo Energetico',
    mood: 'energy',
    beats: [
      {
        id: 'em',
        title: 'Discesa più ripida',
        bodyHtml:
          '<p>La minimizzazione (steepest descent) elimina i contatti troppo stretti finché la forza massima scende sotto ' +
          '<code>1000 kJ mol⁻¹ nm⁻¹</code>. Le interazioni elettrostatiche a lungo raggio sono trattate con PME.</p>',
        presenterNote: 'Esempio reale: il clash SOL–Lys48 passa da 1.74 Å a 2.86 Å.',
        bombinaCmd: 'gmx grompp -f ../mdp/em.mdp -c solv_ions.gro -p topol.top -o em.tpr\ngmx mdrun -deffnm em -nt 2',
        camera: pose([52, -6, 50]),
      },
    ],
  },
  {
    id: '06',
    shortLabel: '06',
    title: 'Equilibratura',
    stationName: 'Camera Termo-Barica',
    mood: 'thermal',
    beats: [
      {
        id: 'nvt-npt',
        title: 'NVT e NPT',
        bodyHtml:
          '<p>Con proteina e ligando trattenuti da restrizioni di posizione, il solvente si assesta: prima a temperatura costante ' +
          '(<em>v-rescale</em>, NVT), poi anche a pressione costante (<em>c-rescale</em>, NPT).</p>',
        presenterNote: 'Mostrare le fluttuazioni di temperatura (±3 K) e la densità finale.',
        bombinaCmd:
          'gmx grompp -f ../mdp/nvt.mdp -c em.gro -r em.gro -p topol.top -n index.ndx -o nvt.tpr\ngmx mdrun -deffnm nvt -nt 2',
        camera: pose([-40, 26, -58]),
      },
    ],
  },
  {
    id: '07',
    shortLabel: '07',
    title: 'Produzione e prestazioni',
    stationName: 'Console Integratore',
    mood: 'warp',
    beats: [
      {
        id: 'md',
        title: 'Pronti al salto',
        bodyHtml:
          '<p>L\'integratore leap-frog avanza di <code>2 fs</code> per passo: 2 500 000 passi per 5 ns di produzione.</p>' +
          '<p>Premete <code>→</code> per il salto nell\'iperspazio verso l\'osservatorio della traiettoria.</p>',
        presenterNote: 'Attenzione a -ntomp senza -nt: 16 rank × 2 thread = 32 thread sulla macchina condivisa.',
        bombinaCmd: 'gmx grompp -f ../mdp/md.mdp -c npt.gro -t npt.cpt -p topol.top -n index.ndx -o md.tpr\ngmx mdrun -deffnm md -nt 2',
        camera: pose([0, 6, 72]),
      },
    ],
  },
  {
    id: '08',
    shortLabel: '08',
    title: 'Analisi della traiettoria',
    stationName: 'Osservatorio 5 ns',
    mood: 'observatory',
    warpBefore: true,
    beats: [
      {
        id: 'pbc',
        title: 'Arrivo all\'osservatorio',
        bodyHtml:
          '<p>5 ns dopo: ricomponiamo le molecole spezzate dalle condizioni periodiche e centriamo la proteina prima di ogni analisi.</p>',
        presenterNote: 'Senza -pbc mol -center l\'RMSD mostra salti artificiali.',
        bombinaCmd:
          "printf 'Protein\\nSystem\\n' | gmx trjconv -s analysis/pl.tpr -f md.xtc \\\n       -o analysis/traj.xtc -pbc mol -center",
        camera: pose([30, 20, 60]),
      },
      {
        id: 'rmsd',
        title: 'RMSD e legame a idrogeno',
        bodyHtml:
          '<p>RMSD dello scheletro e di JZ4, RMSF per residuo e occupazione del legame a idrogeno con <strong>Gln102</strong>.</p>',
        presenterNote: 'Confrontare 250 ps (38%) e 5 ns (61%) di occupazione.',
        bombinaCmd:
          "printf 'Backbone\\nJZ4\\n' | gmx rms -s analysis/pl.tpr -f analysis/traj.xtc \\\n        -o analysis/rmsd_jz4.xvg -tu ns",
        camera: pose(nearPocket(-14, 16, 28), P, 42),
      },
    ],
  },
  {
    id: 'extra',
    shortLabel: 'Extra',
    title: 'Modellazione molecolare',
    stationName: 'Cupola di Bio-Modellazione',
    mood: 'dome',
    beats: [
      {
        id: 'mjl',
        title: 'Lipasi di Mucor javanicus',
        bodyHtml:
          '<p>Caso studio indipendente: dal precursore di 395 aa al dominio maturo di 268 aa, modelli a coperchio chiuso e aperto, ' +
          'triade catalitica <strong>Ser145–Asp204–His256</strong> e protonazione degli istidini.</p>',
        presenterNote: 'Il campione 3HTB resta visibile come segnaposto finché la cupola MJL non viene montata (M7).',
        bombinaCmd: "grep -v '^>' ../input/mjl_precursor.fasta | tr -d '\\n' | wc -c",
        camera: pose([-30, 44, 56]),
      },
    ],
  },
];

// ----------------------------------------------------------------------------- story
const story = new StoryEngine(space, audio, hud, chapters);

// ----------------------------------------------------------------------------- interactive RCSB viewer
const residueById = new Map(htb3.residues.map((r) => [r.id, r] as const));
const mutationById = new Map(htb3.mutations.map((m) => [m.id, m] as const));

const picker = new MolecularPicker(space, audio);
const seqBar = new SequenceBar(hud.bottomSlot);

const applySelection = (sel: SelectionTarget): void => {
  viewer.selectResidue(sel);
  panel.setInfo(residueInfo3HTB(htb3, sel));
  seqBar.setSelected(sel);
};

const onToolbar = (action: ToolbarAction): void => {
  audio.playClick();
  const s = viewer.getVisibilityState();
  switch (action) {
    case 'surface':
      viewer.setSurfaceVisible(!s.surface);
      break;
    case 'cartoon':
      viewer.setCartoonVisible(!s.cartoon);
      break;
    case 'pocket':
      viewer.setPocketVisible(!s.pocket);
      break;
    case 'hbonds':
      viewer.setInteractionsVisible(!s.hbonds, s.hydro);
      break;
    case 'hydro':
      viewer.setInteractionsVisible(s.hbonds, !s.hydro);
      break;
    case 'reset':
      story.resetCamera();
      applySelection(null);
      break;
  }
  panel.syncToolbar(viewer.getVisibilityState());
};

const panel = new SpecimenPanel(hud.rightSlot, {
  onToolbar,
  onCenter: () => {
    audio.playClick();
    const sel = viewer.getSelected();
    if (sel !== null) story.flyTo(viewer.getFocusPose(sel));
  },
  onClear: () => {
    audio.playClick();
    applySelection(null);
  },
});
panel.syncToolbar(viewer.getVisibilityState());

const seqItems: SequenceItem[] = htb3.residues.map((r) => ({
  id: r.id,
  code1: r.code1,
  label: `${r.name} ${r.id}`,
  ss: r.ss,
  inPocket: r.inPocket,
  isHighlighted: r.isMutated || mutationById.has(r.id),
  badge: mutationById.get(r.id)?.label,
}));
seqItems.push({ id: 'JZ4', code1: 'JZ4', label: 'JZ4 · 2-propilfenolo', ss: 'L', inPocket: true, badge: 'ligando' });
seqBar.setItems(`Sequenza ${htb3.meta.pdb} · ${htb3.residues.length} aa + JZ4`, seqItems);
seqBar.onSelect((id) => {
  audio.playAtomSelect(0);
  applySelection(id);
  story.flyTo(viewer.getFocusPose(id));
});

picker.bindProtein(
  () => viewer.getPickables(),
  (hit) => viewer.resolveHit(hit),
  (t) => {
    if (t === 'JZ4') return 'JZ4 · ligando (2-propilfenolo)';
    const r = residueById.get(t);
    if (!r) return `Residuo ${t}`;
    const mut = mutationById.get(t);
    return mut ? `${r.name} ${t} · ${mut.label}` : `${r.name} ${t}`;
  },
  (sel) => applySelection(sel),
  (t) => viewer.hoverResidue(t),
);

const unlockAudio = (): void => {
  audio.unlock();
  const s = audio.getState();
  hud.setAudioState({ musicEnabled: s.musicEnabled, sfxEnabled: s.sfxEnabled, musicVolume: s.musicVolume });
};
window.addEventListener('pointerdown', unlockAudio, { passive: true });
window.addEventListener('keydown', unlockAudio);

story.start();

let last = performance.now();
const t0 = last;
space.renderer.setAnimationLoop(() => {
  const now = performance.now();
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  const elapsed = (now - t0) / 1000;
  story.update(dt, elapsed);
  space.update(dt, elapsed);
});
