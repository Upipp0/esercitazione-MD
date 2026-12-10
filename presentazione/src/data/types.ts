/**
 * Strict types for the datasets baked by scripts/build_presentation_data.py
 * (scripts/baker/bake_structures.py + scripts/baker/bake_dynamics.py).
 *
 * Conventions: coordinates in Å; flat coordinate arrays are [x0, y0, z0, x1, ...];
 * flat bond arrays are [i0, j0, i1, j1, ...] with 0-based atom indices.
 */

export type Vec3 = [number, number, number];
export type SsCode = 'H' | 'E' | 'C';
export type Pair = [number, number];

/** Column-oriented atom table. */
export interface AtomColumns {
  resId: number[];
  name: string[];
  elem: string[];
  /** flat xyz, length 3 × nAtoms */
  coords: number[];
}

/** Small rigid fragment (AltLoc conformer, crystal heteroatoms). */
export interface MiniMolecule {
  names: string[];
  elem: string[];
  coords: number[];
  bonds: number[];
}

// ----------------------------------------------------------------------------- 3htb_crystal.json
export interface Htb3Residue {
  id: number;
  name: string;
  code1: string;
  ss: SsCode;
  bfactor: number;
  /** RMSF over the 5 ns reference run, Å */
  rmsf: number | null;
  inPocket: boolean;
  isMutated: boolean;
  note: string;
  ca: Vec3;
}

export interface Htb3Mutation {
  id: number;
  from: string;
  to: string;
  label: string;
}

export interface SsRange {
  type: 'H' | 'E';
  start: number;
  end: number;
}

export interface Htb3CrystalData {
  meta: {
    pdb: string;
    chain: string;
    units: string;
    rmsfUnits: string;
    /** crystal-frame centroid subtracted from every 3HTB coordinate */
    center: Vec3;
    nAtoms: number;
    nResidues: number;
  };
  mutations: Htb3Mutation[];
  ssRanges: SsRange[];
  residues: Htb3Residue[];
  atoms: AtomColumns;
  bonds: number[];
  /** [x, y, z, parentHeavyAtomIndex] */
  hydrogens: [number, number, number, number][];
  altLoc: {
    gln102A: MiniMolecule;
    gln102B: MiniMolecule;
    totalAltB: number;
    residuesWithAltB: number[];
  };
  crystalExtras: {
    /** flat xyz of crystal water oxygens */
    hoh: number[];
    po4: MiniMolecule;
    bme: MiniMolecule;
  };
}

// ----------------------------------------------------------------------------- jz4_full.json
export interface Jz4Atom {
  i: number;
  name: string;
  type: string;
  elem: string;
  charge: number;
  mass: number;
  /** centred on the JZ4 centroid */
  local: Vec3;
  /** in the centred 3HTB frame */
  inProt: Vec3;
}

export interface Jz4Bond {
  a: Pair;
  funct: number;
  /** nm */
  r0: number;
  /** kJ mol⁻¹ nm⁻² */
  k: number;
}

export interface Jz4Angle {
  a: [number, number, number];
  funct: number;
  /** degrees */
  theta0: number;
  /** kJ mol⁻¹ rad⁻² */
  k: number;
}

export interface Jz4Dihedral {
  a: [number, number, number, number];
  funct: number;
  phase: number;
  kd: number;
  pn: number;
  isImproper: boolean;
}

export interface Jz4AtomType {
  name: string;
  atnum: number;
  elem: string;
  mass: number;
  sigma: number;
  epsilon: number;
}

export type TopolSectionKey =
  | 'include'
  | 'moleculetype'
  | 'atoms'
  | 'bonds'
  | 'angles'
  | 'dihedrals'
  | 'pairs'
  | 'molecules';

export interface TopolSection {
  key: TopolSectionKey;
  directive: string;
  clicksRequired: 0 | 1 | 2 | 3 | 4;
  title: string;
  description: string;
  snippet: string;
}

export interface Jz4FullData {
  meta: {
    name: string;
    description: string;
    units: string;
    forceField: string;
    nHeavy: number;
  };
  atoms: Jz4Atom[];
  bonds: Jz4Bond[];
  angles: Jz4Angle[];
  dihedrals: Jz4Dihedral[];
  pairs: Pair[];
  atomtypes: Jz4AtomType[];
  topolSections: TopolSection[];
}

// ----------------------------------------------------------------------------- em_clash.json
/** ['w', k] → water atom k (coords at waters*[3k..3k+2]); ['p', k] → proteinAtoms index k */
export type EmAtomRef = ['w' | 'p', number];

export interface EmHBond {
  donor: EmAtomRef;
  h: EmAtomRef;
  acceptor: EmAtomRef;
  dDA: number;
  dHA: number;
  angle: number;
  isPrimary: boolean;
}

export interface EmClashData {
  meta: {
    units: string;
    center: Vec3;
    clashCutoff: number;
    proteinRadius: number;
    waterRadius: number;
    waterGeometry: { rOH: number; angleHOH: number };
    hbondCriteria: { dDA: Pair; dHAmax: number; angleMin: number };
  };
  target: { resId: number; resName: string; atom: string; index: number };
  clashWater: { resId: number; index: number };
  clashDistPre: number;
  distPost: number;
  clashCountPre: number;
  clashCountPost: number;
  proteinResidues: { id: number; name: string; isTarget: boolean }[];
  proteinAtoms: {
    resId: number[];
    name: string[];
    elem: string[];
    coordsPre: number[];
    coordsPost: number[];
  };
  proteinBonds: number[];
  waterResIds: number[];
  /** flat, 9 floats per water (OW, HW1, HW2) */
  watersPre: number[];
  watersPost: number[];
  hbondsPost: EmHBond[];
}

// ----------------------------------------------------------------------------- analysis_5ns.json
export interface AnalysisSummary {
  rmsdBackboneMean: number;
  /** [mean, std] over the second half, nm */
  rmsdBackboneSecondHalf: Pair;
  rmsdJz4Mean: number;
  rmsdJz4SecondHalf: Pair;
  rmsfPocket: number;
  rmsfRest: number;
  hbOccupancyPct: number;
  hbDistMean: number;
  pocketCount: number;
  frames: number;
}

export interface TimeSeries {
  t: number[];
  y: number[];
}

export interface Analysis5nsData {
  meta: { units: { distance: string; time: string }; source: string };
  rmsdBackbone: TimeSeries;
  rmsdJz4: TimeSeries;
  hbnum: TimeSeries;
  rmsf: { resId: number[]; y: number[] };
  hbdist: { r: number[]; p: number[] };
  pocketResidues: number[];
  summary250ps: AnalysisSummary;
  summary5ns: AnalysisSummary;
}

// ----------------------------------------------------------------------------- mjl_closed_open.json
export type HisTautomer = 'HIE' | 'HID' | 'HIP';

export interface MjlResidue {
  id: number;
  name: string;
  code1: string;
  ssClosed: SsCode;
  ssOpen: SsCode;
  caClosed: Vec3 | null;
  caOpen: Vec3 | null;
  isLid: boolean;
  isTriad: boolean;
  isDisulfide: boolean;
  isHis: boolean;
  hisTautomer: HisTautomer | null;
}

export interface MjlKeyGroup {
  resId: number[];
  name: string[];
  elem: string[];
  closed: number[];
  open: number[];
  bonds: number[];
}

export interface MjlClosedOpenData {
  meta: {
    units: string;
    closedModel: string;
    openModel: string;
    residueRange: Pair;
    coreResidues: number;
    lidRange: Pair;
    lidRmsdA: number;
    triad: number[];
    disulfidePairs: Pair[];
    hisTautomers: Record<string, HisTautomer>;
    matureOffset: number;
  };
  sequences: { precursor: string; mature: string; precursorLen: number; matureLen: number };
  residues: MjlResidue[];
  keyAtoms: {
    triad: MjlKeyGroup;
    disulfides: MjlKeyGroup;
    his144: MjlKeyGroup;
    lid: MjlKeyGroup;
  };
}

// ----------------------------------------------------------------------------- box_dodeca_b64.ts
export interface BoxInfo {
  dodecaVolNm3: number;
  cubeVolNm3: number;
  waterCount: number;
  naCount: number;
  clCount: number;
  /** GROMACS box vectors (3 or 9 values), Å */
  boxVectorsA: number[];
  scale: number;
}

// ----------------------------------------------------------------------------- traj_5ns_b64.ts
export type TrajAtomRole = 'ca' | 'pocket' | 'jz4';

export interface TrajMeta {
  nFrames: number;
  nAtoms: number;
  scale: number;
  timesNs: number[];
  atomResId: number[];
  atomName: string[];
  atomElem: string[];
  atomRole: TrajAtomRole[];
  caIndices: number[];
  pocketBonds: number[];
  jz4Indices: number[];
  jz4Bonds: number[];
  hbondGlnDistA: number[];
  hbondAlaDistA: number[];
}

// ----------------------------------------------------------------------------- surfaces_b64.ts
export interface SurfaceEntry {
  /** Int16 little-endian xyz × scale */
  vB64: string;
  /** Uint16 little-endian triangle indices */
  iB64: string;
  scale: number;
  nVerts: number;
  nTris: number;
}

export interface SurfacesBundle {
  htb3: SurfaceEntry;
  mjlClosed: SurfaceEntry;
  mjlOpen: SurfaceEntry;
}
