import React, { useMemo, useState } from 'react';
import { RotateCcw, Volume2 } from 'lucide-react';
import { DiziKey } from '../types/music';
import { DIZI_KEYS } from '../data/scales';
import { useSoundEngine } from '../hooks/useSoundEngine';
import {
  BASE_TONGYIN_MIDI,
  TONGYIN_MAP,
  TONGYIN_SYSTEMS,
  TongyinId,
  formatNotePretty,
  getConcertKeyInfo,
  getFluteTongyinMidi,
  getHoleMetaForRelSemitone,
  getIntervalNameChinese,
  getJianpuForMidi,
  inferTongyinFromScale,
  midiToFreq,
  midiToNoteName,
  parseNoteToMidi,
} from '../lib/diziTransposition';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface DiziTranspositionChartProps {
  diziKey: DiziKey;
  onSelectDiziKey: (key: DiziKey) => void;
  currentNote: string;
  scaleTongyinSystem: string;
}

const LOW_MIDI = 60; // C4 (中央C)
const HIGH_MIDI = 88; // E6

const WW = 48; // white key width
const BW = 28; // black key width
const WHITE_H = 108;
const BLACK_H = 66;
const M = 28; // horizontal margin

const TOP_STRIP_Y = 10;
const TOP_STRIP_H = 44;
const TOP_BLACK_Y = 25;
const TOP_WHITE_Y = 44;

const TOP_ARC_BASE = 96;
const PIANO_TOP = 104;
const PIANO_BOTTOM = PIANO_TOP + WHITE_H; // 212
const BOT_ARC_BASE = 220;

const BOT_STRIP_Y = 264;
const BOT_STRIP_H = 46;
const BOT_WHITE_Y = 281;
const BOT_BLACK_Y = 301;

const VIEW_W = 17 * WW + M * 2; // 872
const VIEW_H = 320;

const WHITE_IDX: Record<number, number> = { 0: 0, 2: 1, 4: 2, 5: 3, 7: 4, 9: 5, 11: 6 };

interface KeyGeom {
  midi: number;
  black: boolean;
  x: number;
  w: number;
  cx: number;
}

const KEYS: KeyGeom[] = Array.from({ length: HIGH_MIDI - LOW_MIDI + 1 }, (_, i) => {
  const midi = LOW_MIDI + i;
  const pc = midi % 12;
  const oct = Math.floor((midi - LOW_MIDI) / 12);
  if (pc in WHITE_IDX) {
    const x = M + (oct * 7 + WHITE_IDX[pc]) * WW;
    return { midi, black: false, x, w: WW, cx: x + WW / 2 };
  }
  const cx = M + (oct * 7 + WHITE_IDX[pc - 1] + 1) * WW;
  return { midi, black: true, x: cx - BW / 2, w: BW, cx };
});

const keyAt = (midi: number): KeyGeom => {
  const clamped = Math.max(LOW_MIDI, Math.min(HIGH_MIDI, midi));
  return KEYS[clamped - LOW_MIDI];
};

const WRITTEN_HOLE_CHOICES: { note: string; holeTag: string }[] = [
  { note: 'G4', holeTag: '筒音' },
  { note: 'G#4', holeTag: '1半' },
  { note: 'A4', holeTag: '1孔' },
  { note: 'Bb4', holeTag: '2半' },
  { note: 'B4', holeTag: '2孔' },
  { note: 'C5', holeTag: '3孔' },
  { note: 'C#5', holeTag: '4半' },
  { note: 'D5', holeTag: '4孔' },
  { note: 'Eb5', holeTag: '5半' },
  { note: 'E5', holeTag: '5孔' },
  { note: 'F5', holeTag: '叉口' },
  { note: 'F#5', holeTag: '全开' },
];

const FLUTE_ORDER: DiziKey[] = ['qudi_c', 'qudi_d', 'qudi_e', 'bangdi_f', 'bangdi_g'];

function estimateSvgTextWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    width += ch.charCodeAt(0) > 127 ? 11 : 6.4;
  }
  return Math.ceil(width + 20);
}

/** 将任意记谱音折算到可同时显示「记谱位」与「实音位」的键盘可视区内 */
function foldIntoView(writtenMidi: number, offset: number): { shownMidi: number; foldedOctaves: number } {
  let midi = writtenMidi;
  let foldedOctaves = 0;
  while (midi + offset > HIGH_MIDI || midi > HIGH_MIDI) {
    midi -= 12;
    foldedOctaves -= 1;
  }
  while (midi < BASE_TONGYIN_MIDI && midi + 12 + offset <= HIGH_MIDI) {
    midi += 12;
    foldedOctaves += 1;
  }
  return { shownMidi: midi, foldedOctaves };
}

/** 渲染 6 个迷你音孔圆点（左六孔 → 右一孔） */
const MiniHoles: React.FC<{ holes: ('closed' | 'half' | 'open')[] }> = ({ holes }) => (
  <span className="inline-flex items-center gap-1" aria-hidden="true">
    {holes.map((state, idx) => (
      <span
        key={idx}
        className={cn(
          'inline-block size-2.5 rounded-full border transition-colors',
          state === 'closed' && 'border-brand-strong bg-brand',
          state === 'open' && 'border-muted-foreground/50 bg-transparent',
          state === 'half' &&
            'border-brand-strong bg-[linear-gradient(90deg,var(--brand)_50%,transparent_50%)]'
        )}
      />
    ))}
  </span>
);

export const DiziTranspositionChart: React.FC<DiziTranspositionChartProps> = ({
  diziKey,
  onSelectDiziKey,
  currentNote,
  scaleTongyinSystem,
}) => {
  const { playDiziNote } = useSoundEngine();

  // 手动覆盖状态绑定到当前外部练习音 / 音阶：外部切音或换音阶时自动恢复跟随
  const inferredTongyin = useMemo(
    () => inferTongyinFromScale(scaleTongyinSystem),
    [scaleTongyinSystem]
  );
  const [pickedNote, setPickedNote] = useState<{ note: string; at: string } | null>(null);
  const [pickedTongyin, setPickedTongyin] = useState<{ id: TongyinId; at: string } | null>(null);

  const activeWrittenNote =
    pickedNote && pickedNote.at === currentNote ? pickedNote.note : currentNote;
  const activeTongyinId: TongyinId =
    pickedTongyin && pickedTongyin.at === scaleTongyinSystem
      ? pickedTongyin.id
      : inferredTongyin;

  const isFollowing =
    activeWrittenNote === currentNote && activeTongyinId === inferredTongyin;

  const fluteMeta = DIZI_KEYS[diziKey];
  const fluteOffset = fluteMeta.semitoneOffset;
  const tongyinMeta = TONGYIN_MAP[activeTongyinId];
  const concertKey = useMemo(
    () => getConcertKeyInfo(diziKey, activeTongyinId),
    [diziKey, activeTongyinId]
  );

  const rawWrittenMidi = parseNoteToMidi(activeWrittenNote) ?? 72; // fallback C5
  const { shownMidi, foldedOctaves } = foldIntoView(rawWrittenMidi, fluteOffset);
  const soundingMidi = shownMidi + fluteOffset;

  const writtenKey = keyAt(shownMidi);
  const soundingKey = keyAt(soundingMidi);
  const tongyinKey = keyAt(concertKey.tongyinMidi);
  const tonicKey = keyAt(concertKey.tonicMidi);

  const relFromTongyin = soundingMidi - concertKey.tongyinMidi;
  const currentHoleMeta = getHoleMetaForRelSemitone(relFromTongyin);
  const currentJianpu = getJianpuForMidi(soundingMidi, concertKey.tonicMidi);
  const soundingFreq = midiToFreq(soundingMidi);

  const handlePickWritten = (note: string, playAudio = true) => {
    setPickedNote({ note, at: currentNote });
    if (playAudio) {
      const m = parseNoteToMidi(note);
      if (m !== null) {
        playDiziNote(midiToFreq(m + fluteOffset), 0.6);
      }
    }
  };

  const handlePickTongyin = (id: TongyinId, playTonic = true) => {
    setPickedTongyin({ id, at: scaleTongyinSystem });
    if (playTonic) {
      const nextConcert = getConcertKeyInfo(diziKey, id);
      playDiziNote(midiToFreq(nextConcert.tonicMidi), 0.55);
    }
  };

  const handleClickPianoKey = (midi: number) => {
    playDiziNote(midiToFreq(midi), 0.6);
    // 若该钢琴键落在当前笛子可吹范围内，同步将其设为选中孔位
    if (midi >= concertKey.tongyinMidi && midi - fluteOffset >= BASE_TONGYIN_MIDI) {
      const writtenName = midiToNoteName(midi - fluteOffset)
        .replace('♯', '#')
        .replace('♭', 'b');
      setPickedNote({ note: writtenName, at: currentNote });
    }
  };

  const handleMatrixCellClick = (targetFlute: DiziKey, targetTongyin: TongyinId) => {
    onSelectDiziKey(targetFlute);
    setPickedTongyin({ id: targetTongyin, at: scaleTongyinSystem });
    const nextConcert = getConcertKeyInfo(targetFlute, targetTongyin);
    playDiziNote(midiToFreq(nextConcert.tonicMidi), 0.6);
  };

  const handleResetFollow = () => {
    setPickedNote(null);
    setPickedTongyin(null);
  };

  // 顶部弧线：记谱参考位 → 当前笛子实音位
  const renderTopTranspositionArc = () => {
    const fromX = writtenKey.cx;
    const toX = soundingKey.cx;
    const labelText =
      fluteOffset === 0
        ? `${fluteMeta.shortLabel} · 记谱即实音`
        : `${fluteMeta.shortLabel} +${getIntervalNameChinese(fluteOffset)} (+${fluteOffset}半音)`;

    if (fluteOffset === 0) {
      const pillW = Math.max(132, estimateSvgTextWidth(labelText));
      const pillX = Math.max(M, Math.min(VIEW_W - M - pillW, toX - pillW / 2));
      return (
        <g className="text-brand-strong">
          <line
            x1={toX}
            x2={toX}
            y1={TOP_ARC_BASE - 16}
            y2={PIANO_TOP}
            stroke="currentColor"
            strokeWidth={1.75}
            markerEnd="url(#dizi-arrow-amber)"
          />
          <rect
            x={pillX}
            y={TOP_ARC_BASE - 36}
            width={pillW}
            height={20}
            rx={6}
            className="fill-background stroke-brand/60"
            strokeWidth={1}
          />
          <text
            x={pillX + pillW / 2}
            y={TOP_ARC_BASE - 22.5}
            textAnchor="middle"
            className="fill-brand-strong text-[10.5px] font-semibold"
          >
            {labelText}
          </text>
        </g>
      );
    }

    const midX = (fromX + toX) / 2;
    const peakY = TOP_ARC_BASE - 24;
    const pillW = Math.max(156, estimateSvgTextWidth(labelText));
    const pillX = Math.max(M, Math.min(VIEW_W - M - pillW, midX - pillW / 2));

    return (
      <g className="text-brand-strong">
        {[fromX, toX].map((x, idx) => (
          <line
            key={idx}
            x1={x}
            x2={x}
            y1={TOP_ARC_BASE}
            y2={PIANO_TOP}
            stroke="currentColor"
            strokeWidth={1}
            strokeDasharray="2 3"
            opacity={0.65}
          />
        ))}
        <path
          d={`M ${fromX} ${TOP_ARC_BASE} Q ${midX} ${peakY - 12} ${toX} ${TOP_ARC_BASE}`}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          markerEnd="url(#dizi-arrow-amber)"
        />
        <rect
          x={pillX}
          y={peakY - 14}
          width={pillW}
          height={19}
          rx={6}
          className="fill-background stroke-brand/60"
          strokeWidth={1}
        />
        <text
          x={pillX + pillW / 2}
          y={peakY - 1}
          textAnchor="middle"
          className="fill-brand-strong text-[10.5px] font-semibold"
        >
          {labelText}
        </text>
      </g>
    );
  };

  // 底部弧线：当前笛子筒音 → 当前筒音指法主音 1
  const renderBottomModulationArc = () => {
    const fromX = tongyinKey.cx;
    const toX = tonicKey.cx;
    const labelText =
      activeTongyinId === '1'
        ? `筒音作 1 · 全按筒音即 1 = ${concertKey.keyName}`
        : `${tongyinMeta.label} → 主音 1 = ${concertKey.keyName}（+${tongyinMeta.tonicOffsetFromTongyin}半音）`;

    if (fromX === toX) {
      const pillW = Math.max(166, estimateSvgTextWidth(labelText));
      const pillX = Math.max(M, Math.min(VIEW_W - M - pillW, toX - pillW / 2));
      return (
        <g className="text-sky-600 dark:text-sky-400">
          <line
            x1={toX}
            x2={toX}
            y1={PIANO_BOTTOM}
            y2={BOT_ARC_BASE + 14}
            stroke="currentColor"
            strokeWidth={1.75}
            markerEnd="url(#dizi-arrow-sky)"
          />
          <rect
            x={pillX}
            y={BOT_ARC_BASE + 16}
            width={pillW}
            height={20}
            rx={6}
            className="fill-background stroke-sky-500/60"
            strokeWidth={1}
          />
          <text
            x={pillX + pillW / 2}
            y={BOT_ARC_BASE + 29.5}
            textAnchor="middle"
            className="fill-sky-700 text-[10.5px] font-semibold dark:fill-sky-300"
          >
            {labelText}
          </text>
        </g>
      );
    }

    const midX = (fromX + toX) / 2;
    const peakY = BOT_ARC_BASE + 28;
    const pillW = Math.max(176, estimateSvgTextWidth(labelText));
    const pillX = Math.max(M, Math.min(VIEW_W - M - pillW, midX - pillW / 2));

    return (
      <g className="text-sky-600 dark:text-sky-400">
        {[fromX, toX].map((x, idx) => (
          <line
            key={idx}
            x1={x}
            x2={x}
            y1={PIANO_BOTTOM}
            y2={BOT_ARC_BASE}
            stroke="currentColor"
            strokeWidth={1}
            strokeDasharray="2 3"
            opacity={0.65}
          />
        ))}
        <path
          d={`M ${fromX} ${BOT_ARC_BASE} Q ${midX} ${peakY + 12} ${toX} ${BOT_ARC_BASE}`}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          markerEnd="url(#dizi-arrow-sky)"
        />
        <rect
          x={pillX}
          y={peakY - 4}
          width={pillW}
          height={19}
          rx={6}
          className="fill-background stroke-sky-500/60"
          strokeWidth={1}
        />
        <text
          x={pillX + pillW / 2}
          y={peakY + 9}
          textAnchor="middle"
          className="fill-sky-700 text-[10.5px] font-semibold dark:fill-sky-300"
        >
          {labelText}
        </text>
      </g>
    );
  };

  const renderPianoKey = (k: KeyGeom) => {
    const h = k.black ? BLACK_H : WHITE_H;
    const isSounding = k.midi === soundingMidi;
    const isTonic = k.midi === concertKey.tonicMidi;
    const isPlayable = k.midi >= concertKey.tongyinMidi;
    const noteName = midiToNoteName(k.midi);

    let fillClass = k.black
      ? 'fill-zinc-900 hover:fill-zinc-700 dark:fill-zinc-950 dark:hover:fill-zinc-800'
      : isPlayable
        ? 'fill-white hover:fill-zinc-100 dark:fill-zinc-200 dark:hover:fill-zinc-100'
        : 'fill-zinc-100/80 hover:fill-zinc-200/80 dark:fill-zinc-300/60';

    if (isSounding) {
      fillClass = 'fill-brand';
    } else if (isTonic) {
      fillClass = 'fill-sky-500/85 hover:fill-sky-500';
    }

    return (
      <g
        key={k.midi}
        role="button"
        tabIndex={0}
        aria-label={`钢琴 ${noteName}，点击试听实音`}
        className="cursor-pointer outline-none [&:focus-visible>rect]:stroke-ring [&:focus-visible>rect]:stroke-2"
        onClick={() => handleClickPianoKey(k.midi)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleClickPianoKey(k.midi);
          }
        }}
      >
        <title>{`钢琴实音 ${noteName} (${Math.round(midiToFreq(k.midi))} Hz)`}</title>
        <rect
          x={k.x}
          y={PIANO_TOP}
          width={k.w}
          height={h}
          rx={k.black ? 2 : 3}
          className={cn(fillClass, 'stroke-zinc-400 transition-colors dark:stroke-zinc-600')}
        />
        {/* 若实音键同时也是主音 1，在底部加天蓝条双重标识 */}
        {isSounding && isTonic && (
          <rect
            x={k.x + 3}
            y={PIANO_TOP + h - 7}
            width={k.w - 6}
            height={4}
            rx={2}
            className="pointer-events-none fill-sky-600 dark:fill-sky-300"
          />
        )}
        {/* 钢琴主音 1 标注 */}
        {isTonic && !isSounding && (
          <text
            x={k.cx}
            y={PIANO_TOP + (k.black ? BLACK_H - 9 : WHITE_H - 26)}
            textAnchor="middle"
            className="pointer-events-none font-mono text-[9.5px] font-bold fill-white"
          >
            1={concertKey.keyName}
          </text>
        )}
        {/* 钢琴 C 音锚点 */}
        {!k.black && k.midi % 12 === 0 && (
          <text
            x={k.cx}
            y={PIANO_TOP + WHITE_H - 9}
            textAnchor="middle"
            className={cn(
              'pointer-events-none text-[9px] font-medium',
              isSounding
                ? 'fill-brand-foreground font-semibold'
                : isTonic
                  ? 'fill-white font-semibold'
                  : 'fill-zinc-500'
            )}
          >
            {k.midi === 60 ? '中央C' : noteName}
          </text>
        )}
      </g>
    );
  };

  return (
    <Card className="py-5">
      <CardContent className="space-y-5 px-4 sm:px-6">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-semibold tracking-tight">
              竹笛转调与钢琴键位对应图
            </h2>
            <p className="text-xs text-muted-foreground sm:text-[13px]">
              中国竹笛通过「换笛定调（第三孔定调）」与「换指法转调（筒音作 5/2/1/6/3/4）」实现转调。点击任意钢琴键、孔位或矩阵格即可试听实音。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="font-mono font-semibold text-foreground">
              {fluteMeta.shortLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono font-semibold text-sky-600 dark:text-sky-400">
              {tongyinMeta.label} → 1 = {concertKey.keyName}
            </span>
            <span aria-hidden="true">·</span>
            <span>{isFollowing ? '跟随当前音阶' : '手动探索中'}</span>
          </div>
        </div>

        {/* Dual Controls: 筒音指法 + 孔位选音 */}
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-muted-foreground whitespace-nowrap">
              筒音指法
            </span>
            {TONGYIN_SYSTEMS.map((sys) => {
              const active = sys.id === activeTongyinId;
              const info = getConcertKeyInfo(diziKey, sys.id);
              return (
                <Button
                  key={sys.id}
                  size="sm"
                  variant={active ? 'default' : 'outline'}
                  className={cn(
                    'h-7 px-2.5 text-xs whitespace-nowrap cursor-pointer',
                    active && 'bg-sky-600 text-white hover:bg-sky-600/90 dark:bg-sky-500 dark:text-zinc-950'
                  )}
                  onClick={() => handlePickTongyin(sys.id)}
                  title={`${sys.label}：在 ${fluteMeta.shortLabel} 上演奏 1 = ${info.keyName}（${sys.halfHoleHint}）`}
                >
                  {sys.label}
                  <span className={cn('ml-1 font-mono text-[11px] opacity-80')}>
                    1={info.keyName}
                  </span>
                </Button>
              );
            })}
            {!isFollowing && (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs text-muted-foreground whitespace-nowrap cursor-pointer"
                onClick={handleResetFollow}
              >
                <RotateCcw className="size-3.5" />
                回到当前音阶
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-muted-foreground whitespace-nowrap">
              孔位 / 记谱
            </span>
            {WRITTEN_HOLE_CHOICES.map(({ note, holeTag }) => {
              const choiceMidi = parseNoteToMidi(note)!;
              const isOn = choiceMidi % 12 === shownMidi % 12;
              return (
                <Button
                  key={note}
                  size="sm"
                  variant={isOn ? 'brand' : 'outline'}
                  className="h-7 px-2 font-mono text-xs whitespace-nowrap cursor-pointer"
                  onClick={() => handlePickWritten(note)}
                  title={`记谱 ${formatNotePretty(note)} · ${holeTag}`}
                >
                  <span>{holeTag}</span>
                  <span className="ml-1 opacity-70">{formatNotePretty(note.slice(0, -1))}</span>
                </Button>
              );
            })}
          </div>
        </div>

        {/* Legend Row above SVG */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-xs bg-brand" />
              上方 / 琥珀键：{fluteMeta.shortLabel}物理孔位与钢琴实音
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-xs bg-sky-500" />
              下方 / 天蓝键：{tongyinMeta.label}首调简谱与主音 1 = {concertKey.keyName}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-xs border border-dashed border-foreground/70" />
              虚线「谱」：C 调记谱参考位
            </span>
          </div>
        </div>

        {/* Interactive Piano & Dual-Axis Transposition SVG */}
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <svg
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            className="mx-auto block w-full min-w-[640px] max-w-[920px] select-none"
            role="img"
            aria-label={`${fluteMeta.shortLabel}${tongyinMeta.label}：记谱 ${midiToNoteName(shownMidi)} 实际钢琴音高 ${midiToNoteName(soundingMidi)}，首调 1 = ${concertKey.keyName}`}
          >
            <defs>
              <marker
                id="dizi-arrow-amber"
                viewBox="0 0 10 10"
                refX={8}
                refY={5}
                markerWidth={7}
                markerHeight={7}
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" className="fill-brand-strong" />
              </marker>
              <marker
                id="dizi-arrow-sky"
                viewBox="0 0 10 10"
                refX={8}
                refY={5}
                markerWidth={7}
                markerHeight={7}
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" className="fill-sky-600 dark:fill-sky-400" />
              </marker>
            </defs>

            {/* Top Strip Background: 当前笛子物理孔位 */}
            <rect
              x={M - 4}
              y={TOP_STRIP_Y}
              width={VIEW_W - 2 * M + 8}
              height={TOP_STRIP_H}
              rx={7}
              className="fill-brand/10"
            />
            {/* Bottom Strip Background: 首调简谱 */}
            <rect
              x={M - 4}
              y={BOT_STRIP_Y}
              width={VIEW_W - 2 * M + 8}
              height={BOT_STRIP_H}
              rx={7}
              className="fill-sky-500/10"
            />

            {/* Top Strip Labels: 物理孔位映射 */}
            {KEYS.map((k) => {
              const rel = k.midi - concertKey.tongyinMidi;
              const hole = getHoleMetaForRelSemitone(rel);
              if (!hole) return null;
              const y = k.black ? TOP_BLACK_Y : TOP_WHITE_Y;
              const isSelected = k.midi === soundingMidi;
              const isThird = hole.isThirdHole && rel === 5;
              return (
                <g
                  key={`hole-${k.midi}`}
                  role="button"
                  tabIndex={0}
                  aria-label={`${fluteMeta.shortLabel} ${hole.full}，对应钢琴 ${midiToNoteName(k.midi)}`}
                  className="cursor-pointer outline-none"
                  onClick={() => handleClickPianoKey(k.midi)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleClickPianoKey(k.midi);
                    }
                  }}
                >
                  <title>{`${fluteMeta.shortLabel} ${hole.full} = 钢琴 ${midiToNoteName(k.midi)}`}</title>
                  <rect
                    x={k.cx - 15}
                    y={y - 11}
                    width={30}
                    height={15}
                    rx={4}
                    className={cn(
                      isSelected
                        ? 'fill-brand'
                        : isThird
                          ? 'fill-brand/25 stroke-brand/60'
                          : 'fill-transparent hover:fill-muted'
                    )}
                    strokeWidth={isThird && !isSelected ? 1 : 0}
                  />
                  <text
                    x={k.cx}
                    y={y}
                    textAnchor="middle"
                    className={cn(
                      'pointer-events-none text-[9.5px]',
                      isSelected
                        ? 'fill-brand-foreground font-bold'
                        : isThird
                          ? 'fill-brand-strong font-semibold'
                          : hole.isHalf
                            ? 'fill-muted-foreground/80'
                            : 'fill-foreground/85 font-medium'
                    )}
                  >
                    {hole.short}
                  </text>
                </g>
              );
            })}

            {/* Bottom Strip Labels: 当前筒音指法的首调简谱 */}
            {KEYS.map((k) => {
              if (k.midi < concertKey.tongyinMidi) return null;
              const jp = getJianpuForMidi(k.midi, concertKey.tonicMidi);
              const y = k.black ? BOT_BLACK_Y : BOT_WHITE_Y;
              const isSelected = k.midi === soundingMidi;
              const isPrimaryTonic = k.midi === concertKey.tonicMidi;
              return (
                <g
                  key={`jp-${k.midi}`}
                  role="button"
                  tabIndex={0}
                  aria-label={`${tongyinMeta.label} 简谱 ${jp.text}，对应钢琴 ${midiToNoteName(k.midi)}`}
                  className="cursor-pointer outline-none"
                  onClick={() => handleClickPianoKey(k.midi)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleClickPianoKey(k.midi);
                    }
                  }}
                >
                  <title>{`${tongyinMeta.label} 简谱 ${jp.text} = 钢琴 ${midiToNoteName(k.midi)}`}</title>
                  <rect
                    x={k.cx - 14}
                    y={y - 11}
                    width={28}
                    height={15}
                    rx={4}
                    className={cn(
                      isPrimaryTonic
                        ? 'fill-sky-600 dark:fill-sky-500'
                        : isSelected
                          ? 'fill-brand/85'
                          : 'fill-transparent hover:fill-muted'
                    )}
                  />
                  <text
                    x={k.cx}
                    y={y}
                    textAnchor="middle"
                    className={cn(
                      'pointer-events-none font-mono text-[10px]',
                      isPrimaryTonic
                        ? 'fill-white font-bold dark:fill-zinc-950'
                        : isSelected
                          ? 'fill-brand-foreground font-bold'
                          : jp.isTonic
                            ? 'fill-sky-700 font-semibold dark:fill-sky-300'
                            : 'fill-muted-foreground'
                    )}
                  >
                    {jp.text}
                  </text>
                </g>
              );
            })}

            {/* Transposition & Modulation Arcs */}
            {renderTopTranspositionArc()}
            {renderBottomModulationArc()}

            {/* Piano Keys (White first, Black on top) */}
            {KEYS.filter((k) => !k.black).map(renderPianoKey)}
            {KEYS.filter((k) => k.black).map(renderPianoKey)}

            {/* Written Pitch Marker (虚线框 + “谱”) */}
            <rect
              x={writtenKey.x + 1.5}
              y={PIANO_TOP + 1.5}
              width={writtenKey.w - 3}
              height={(writtenKey.black ? BLACK_H : WHITE_H) - 3}
              rx={2}
              className={cn(
                'pointer-events-none fill-none',
                writtenKey.black ? 'stroke-white' : 'stroke-foreground dark:stroke-zinc-900'
              )}
              strokeWidth={1.5}
              strokeDasharray="4 3"
            />
            <text
              x={writtenKey.cx}
              y={PIANO_TOP + (writtenKey.black ? BLACK_H - 10 : WHITE_H - 25)}
              textAnchor="middle"
              className={cn(
                'pointer-events-none text-[10px] font-semibold',
                writtenKey.black ? 'fill-white' : 'fill-zinc-900'
              )}
            >
              {fluteOffset === 0 ? '谱=实' : '谱'}
            </text>
          </svg>
        </div>

        {foldedOctaves !== 0 && (
          <p className="text-xs text-muted-foreground">
            当前练习音 {formatNotePretty(activeWrittenNote)} 超出图示键盘范围，已按{foldedOctaves < 0 ? '低' : '高'} {Math.abs(foldedOctaves)} 个八度示意，竹笛孔位与转调关系完全一致。
          </p>
        )}

        {/* Two Explanatory Summary Cards (Amber: 换笛实音 · Sky: 筒音转调) */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-brand/40 bg-brand/5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <span className="size-2.5 rounded-full bg-brand" />
                换笛定调 · {fluteMeta.shortLabel}
              </div>
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2.5 text-xs cursor-pointer"
                onClick={() => playDiziNote(soundingFreq, 0.65)}
                aria-label={`试听 ${fluteMeta.shortLabel} 实音 ${midiToNoteName(soundingMidi)}`}
              >
                <Volume2 className="size-3.5" /> 试听实音
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap items-baseline gap-2 font-mono tabular-nums">
              <span className="text-xs text-muted-foreground">记谱</span>
              <span className="text-2xl font-semibold">{midiToNoteName(shownMidi)}</span>
              <span className="text-muted-foreground">→</span>
              <span className="text-xs text-muted-foreground">钢琴实音</span>
              <span className="text-2xl font-semibold text-brand-strong">
                {midiToNoteName(soundingMidi)}
              </span>
              <span className="text-xs text-muted-foreground">
                ({Math.round(soundingFreq)} Hz)
              </span>
            </div>
            {currentHoleMeta && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <MiniHoles holes={currentHoleMeta.holes} />
                <span>{currentHoleMeta.full}</span>
              </div>
            )}
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {fluteMeta.shortLabel}开第三孔定调音为 <strong className="font-mono text-foreground">{fluteMeta.thirdHoleNote.split(' ')[0]}</strong>，全按筒音为 <strong className="font-mono text-foreground">{fluteMeta.tongyinNote.split(' ')[0]}</strong>；
              {fluteOffset === 0
                ? '记谱音高与钢琴完全一致。'
                : `所有孔位相比 C 调记谱整体升高${getIntervalNameChinese(fluteOffset)}（+${fluteOffset} 半音）。`}
            </p>
          </div>

          <div className="rounded-lg border border-sky-500/40 bg-sky-500/5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <span className="size-2.5 rounded-full bg-sky-500" />
                指法转调 · {tongyinMeta.label}
              </div>
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2.5 text-xs cursor-pointer"
                onClick={() => playDiziNote(midiToFreq(concertKey.tonicMidi), 0.65)}
                aria-label={`试听主音 1 = ${concertKey.keyName}`}
              >
                <Volume2 className="size-3.5" /> 试听主音 1
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap items-baseline gap-2 font-mono tabular-nums">
              <span className="text-xs text-muted-foreground">实际调号</span>
              <span className="text-2xl font-semibold text-sky-600 dark:text-sky-400">
                1 = {concertKey.keyName}
              </span>
              <span className="text-xs text-muted-foreground">({concertKey.keySig})</span>
              <span className="text-muted-foreground">·</span>
              <span className="text-xs text-muted-foreground">本音简谱</span>
              <span className="text-2xl font-semibold">{currentJianpu.text}</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              原理：{tongyinMeta.intervalDesc}（在 {fluteMeta.shortLabel} 上筒音 {midiToNoteName(concertKey.tongyinMidi)} → 主音 1 为 {midiToNoteName(concertKey.tonicMidi)}）。
              <br />
              要领：{tongyinMeta.tip}
            </p>
          </div>
        </div>

        {/* 5x6 Interactive Chinese Dizi Transposition Matrix */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold">
              竹笛「一把笛子吹多调」转调速查表（点击任意格切换并试听）
            </h3>
            <span className="text-xs text-muted-foreground">
              横向换指法（不换笛），纵向换竹笛（第三孔定调）
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[580px] border-collapse text-left text-[13px] tabular-nums">
              <thead>
                <tr className="border-b text-xs text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">竹笛调性（第三孔 / 筒音）</th>
                  {TONGYIN_SYSTEMS.map((sys) => (
                    <th
                      key={sys.id}
                      className={cn(
                        'px-2 py-2 text-center font-medium whitespace-nowrap',
                        sys.id === activeTongyinId && 'text-sky-600 dark:text-sky-400 font-semibold'
                      )}
                    >
                      {sys.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {FLUTE_ORDER.map((fk) => {
                  const meta = DIZI_KEYS[fk];
                  const isCurrentFlute = fk === diziKey;
                  const third = meta.thirdHoleNote.split(' ')[0];
                  const tongyin = meta.tongyinNote.split(' ')[0];
                  return (
                    <tr
                      key={fk}
                      className={cn(
                        'border-b last:border-0 transition-colors',
                        isCurrentFlute && 'bg-brand/5'
                      )}
                    >
                      <td className="py-2 pr-3 whitespace-nowrap">
                        <span
                          className={cn(
                            'font-semibold',
                            isCurrentFlute && 'text-brand-strong'
                          )}
                        >
                          {meta.shortLabel}
                        </span>
                        <span className="ml-2 font-mono text-xs text-muted-foreground">
                          {third} / {tongyin}
                        </span>
                      </td>
                      {TONGYIN_SYSTEMS.map((sys) => {
                        const cellInfo = getConcertKeyInfo(fk, sys.id);
                        const isCellActive = isCurrentFlute && sys.id === activeTongyinId;
                        const isCommon = sys.id === '5' || sys.id === '2' || sys.id === '1';
                        return (
                          <td key={sys.id} className="px-1 py-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => handleMatrixCellClick(fk, sys.id)}
                              className={cn(
                                'inline-flex min-w-[58px] items-center justify-center rounded-md px-2 py-1 font-mono text-xs transition-colors cursor-pointer whitespace-nowrap',
                                isCellActive
                                  ? 'bg-sky-600 font-bold text-white shadow-xs dark:bg-sky-500 dark:text-zinc-950'
                                  : isCurrentFlute
                                    ? 'bg-background border border-brand/35 font-semibold text-foreground hover:bg-brand/15'
                                    : isCommon
                                      ? 'text-foreground hover:bg-muted font-medium'
                                      : 'text-muted-foreground hover:bg-muted'
                              )}
                              title={`切换到 ${meta.shortLabel} + ${sys.label}（实音 1 = ${cellInfo.keyName} 大调，${cellInfo.keySig}）`}
                            >
                              1={cellInfo.keyName}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">
            选笛口诀：与钢琴或乐队合奏时，优先让乐曲调号落在「筒音作 5」或「筒音作 2」——例如演奏 1=G 调，可选 G 调梆笛（筒音作 5，明亮高亢）或 D 调曲笛（筒音作 2，温润抒情）。
          </p>
        </div>
      </CardContent>
    </Card>
  );
};
