import { DiziKey } from '../types/music';
import { DIZI_KEYS } from '../data/scales';

export type TongyinId = '5' | '2' | '1' | '6' | '3' | '4';

export interface TongyinSystemMeta {
  id: TongyinId;
  label: string;
  shortLabel: string;
  /** Semitones from the flute's lowest note (筒音) up to middle-register 1 (do) */
  tonicOffsetFromTongyin: number;
  /** Short description of the interval between 筒音 and 1 */
  intervalDesc: string;
  /** Traditional Chinese Dizi mnemonic / playing guidance */
  tip: string;
  /** Half-hole complexity tag */
  halfHoleHint: string;
}

export const TONGYIN_SYSTEMS: TongyinSystemMeta[] = [
  {
    id: '5',
    label: '筒音作 5',
    shortLabel: '作 5 (本调)',
    tonicOffsetFromTongyin: 5,
    intervalDesc: '筒音上方纯四度（第三孔）即为 1',
    tip: '最核心的基础本调指法，开一二三孔即为笛身定调音 1；除中音 4 需叉口外其余自然流畅。',
    halfHoleHint: '无半孔 · 4 需叉口',
  },
  {
    id: '2',
    label: '筒音作 2',
    shortLabel: '作 2',
    tonicOffsetFromTongyin: 10,
    intervalDesc: '筒音下方大二度（或上方小七度叉口）即为 1',
    tip: '第二常用转调指法（如 D 笛吹 1=G、G 笛吹 1=C），开一二三孔为低音 5̣，适合温婉抒情曲目。',
    halfHoleHint: '4̣ / 4 需二孔半孔',
  },
  {
    id: '1',
    label: '筒音作 1',
    shortLabel: '作 1',
    tonicOffsetFromTongyin: 0,
    intervalDesc: '全按筒音本身即为 1',
    tip: '江南丝竹与古风常用指法，六孔全开恰好为自然 7 音，整个七声音阶几乎无需按半孔。',
    halfHoleHint: '无半孔 · 全开作 7',
  },
  {
    id: '6',
    label: '筒音作 6',
    shortLabel: '作 6',
    tonicOffsetFromTongyin: 3,
    intervalDesc: '筒音上方小三度（二孔半孔）即为 1',
    tip: '常用于深沉叙事或草原辽阔风格曲目（如《牧民新歌》转调段），重点练好二孔与五孔半孔。',
    halfHoleHint: '二孔 / 五孔半孔',
  },
  {
    id: '3',
    label: '筒音作 3',
    shortLabel: '作 3',
    tonicOffsetFromTongyin: 8,
    intervalDesc: '筒音上方小六度（五孔半孔）即为 1',
    tip: '适合低音需要下探到 3̣ 的柔和曲目，需熟练掌握一孔、二孔与五孔的侧滑半孔。',
    halfHoleHint: '一 / 二 / 五孔半孔',
  },
  {
    id: '4',
    label: '筒音作 4',
    shortLabel: '作 4',
    tonicOffsetFromTongyin: 7,
    intervalDesc: '筒音上方纯五度（开第四孔）即为 1',
    tip: '西北梆笛与现代移植作品常用指法，开第四孔即为主音 1，重点稳定第四孔半孔（7̣ / 7）。',
    halfHoleHint: '四孔半孔作 7',
  },
];

export const TONGYIN_MAP: Record<TongyinId, TongyinSystemMeta> = Object.fromEntries(
  TONGYIN_SYSTEMS.map((item) => [item.id, item])
) as Record<TongyinId, TongyinSystemMeta>;

/** Base MIDI pitch of C-flute 筒音 (G4 = 67) */
export const BASE_TONGYIN_MIDI = 67;

const NOTE_BASE_PC: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

/** Preferred display names for pitch classes in Chinese Dizi / piano transposition */
const PC_LABELS_FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const PC_KEY_SIGS: Record<number, { name: string; sig: string }> = {
  0: { name: 'C', sig: '无升降号' },
  1: { name: 'D♭', sig: '5 降' },
  2: { name: 'D', sig: '2 升' },
  3: { name: 'E♭', sig: '3 降' },
  4: { name: 'E', sig: '4 升' },
  5: { name: 'F', sig: '1 降' },
  6: { name: 'F♯', sig: '6 升' },
  7: { name: 'G', sig: '1 升' },
  8: { name: 'A♭', sig: '4 降' },
  9: { name: 'A', sig: '3 升' },
  10: { name: 'B♭', sig: '2 降' },
  11: { name: 'B', sig: '5 升' },
};

const DEGREE_LABELS = ['1', '#1', '2', '♭3', '3', '4', '#4', '5', '#5', '6', '♭7', '7'];

export function parseNoteToMidi(note: string): number | null {
  const m = /^([A-Ga-g])([#b♯♭]?)(-?\d)$/.exec(note.trim());
  if (!m) return null;
  const letter = m[1].toUpperCase();
  const acc = m[2];
  const octave = Number(m[3]);
  let pc = NOTE_BASE_PC[letter];
  if (pc === undefined) return null;
  if (acc === '#' || acc === '♯') pc += 1;
  if (acc === 'b' || acc === '♭') pc -= 1;
  return (octave + 1) * 12 + pc;
}

export function midiToNoteName(midi: number): string {
  const pc = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return `${PC_LABELS_FLAT[pc]}${octave}`;
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function formatNotePretty(note: string): string {
  return note.replace('#', '♯').replace('b', '♭');
}

export function getFluteTongyinMidi(diziKey: DiziKey): number {
  const offset = DIZI_KEYS[diziKey]?.semitoneOffset ?? 2;
  return BASE_TONGYIN_MIDI + offset;
}

export function inferTongyinFromScale(tongyinSystem: string): TongyinId {
  const m = /筒音作\s*([521634])/.exec(tongyinSystem);
  if (m) return m[1] as TongyinId;
  return '5';
}

export interface ConcertKeyInfo {
  keyName: string;
  keySig: string;
  tonicPc: number;
  tonicMidi: number;
  tongyinMidi: number;
}

export function getConcertKeyInfo(diziKey: DiziKey, tongyinId: TongyinId): ConcertKeyInfo {
  const tongyinMidi = getFluteTongyinMidi(diziKey);
  const sys = TONGYIN_MAP[tongyinId];
  const tonicMidi = tongyinMidi + sys.tonicOffsetFromTongyin;
  const tonicPc = ((tonicMidi % 12) + 12) % 12;
  const meta = PC_KEY_SIGS[tonicPc];
  return {
    keyName: meta.name,
    keySig: meta.sig,
    tonicPc,
    tonicMidi,
    tongyinMidi,
  };
}

export interface HolePositionMeta {
  short: string;
  full: string;
  isHalf: boolean;
  isThirdHole: boolean;
  /** Hole states from Hole 6 (left index) down to Hole 1 (right ring): 'closed' | 'half' | 'open' */
  holes: ('closed' | 'half' | 'open')[];
}

const BASE_OCTAVE_HOLES: HolePositionMeta[] = [
  { short: '筒音', full: '全按筒音（六孔全闭）', isHalf: false, isThirdHole: false, holes: ['closed', 'closed', 'closed', 'closed', 'closed', 'closed'] },
  { short: '1半', full: '第一孔半孔', isHalf: true, isThirdHole: false, holes: ['closed', 'closed', 'closed', 'closed', 'closed', 'half'] },
  { short: '1孔', full: '开第一孔', isHalf: false, isThirdHole: false, holes: ['closed', 'closed', 'closed', 'closed', 'closed', 'open'] },
  { short: '2半', full: '第二孔半孔', isHalf: true, isThirdHole: false, holes: ['closed', 'closed', 'closed', 'closed', 'half', 'open'] },
  { short: '2孔', full: '开一、二孔', isHalf: false, isThirdHole: false, holes: ['closed', 'closed', 'closed', 'closed', 'open', 'open'] },
  { short: '3孔', full: '开一二三孔（定调孔）', isHalf: false, isThirdHole: true, holes: ['closed', 'closed', 'closed', 'open', 'open', 'open'] },
  { short: '4半', full: '第四孔半孔', isHalf: true, isThirdHole: false, holes: ['closed', 'closed', 'half', 'open', 'open', 'open'] },
  { short: '4孔', full: '开一至四孔', isHalf: false, isThirdHole: false, holes: ['closed', 'closed', 'open', 'open', 'open', 'open'] },
  { short: '5半', full: '第五孔半孔', isHalf: true, isThirdHole: false, holes: ['closed', 'half', 'open', 'open', 'open', 'open'] },
  { short: '5孔', full: '开一至五孔（仅按六孔）', isHalf: false, isThirdHole: false, holes: ['closed', 'open', 'open', 'open', 'open', 'open'] },
  { short: '叉口', full: '开六孔按四五孔（叉口）', isHalf: false, isThirdHole: false, holes: ['open', 'closed', 'closed', 'open', 'open', 'open'] },
  { short: '全开', full: '六孔全开', isHalf: false, isThirdHole: false, holes: ['open', 'open', 'open', 'open', 'open', 'open'] },
];

export function getHoleMetaForRelSemitone(rel: number): HolePositionMeta | null {
  if (rel < 0 || rel > 24) return null;
  if (rel < 12) return BASE_OCTAVE_HOLES[rel];
  if (rel === 12) {
    return {
      short: '中筒',
      full: '中音筒音（开六孔按一至五孔）',
      isHalf: false,
      isThirdHole: false,
      holes: ['open', 'closed', 'closed', 'closed', 'closed', 'closed'],
    };
  }
  const base = BASE_OCTAVE_HOLES[rel - 12];
  if (!base) return null;
  return {
    ...base,
    short: `急${base.short}`,
    full: `${base.full}（急吹高八度）`,
  };
}

export interface JianpuInfo {
  /** Compact SVG-safe representation, e.g. "5̣", "1", "2̇" */
  text: string;
  /** Numbered degree without octave dot */
  base: string;
  /** -1 = low octave (dot below), 0 = middle, +1 = high octave (dot above) */
  octave: number;
  isTonic: boolean;
}

export function getJianpuForMidi(midi: number, tonicMidi: number): JianpuInfo {
  const diff = midi - tonicMidi;
  const octave = Math.floor(diff / 12);
  const degree = ((diff % 12) + 12) % 12;
  const base = DEGREE_LABELS[degree];
  const suffix = octave < 0 ? '̣' : octave > 0 ? '̇' : '';
  return {
    text: `${base}${suffix}`,
    base,
    octave,
    isTonic: degree === 0,
  };
}

export function getIntervalNameChinese(semitones: number): string {
  const abs = Math.abs(semitones);
  const map: Record<number, string> = {
    0: '同度（无移调）',
    1: '小二度',
    2: '大二度',
    3: '小三度',
    4: '大三度',
    5: '纯四度',
    6: '增四度',
    7: '纯五度',
    8: '小六度',
    9: '大六度',
    10: '小七度',
    11: '大七度',
    12: '纯八度',
  };
  return map[abs] ?? `${abs} 半音`;
}
