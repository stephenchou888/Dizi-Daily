import { describe, expect, it } from 'vitest';
import {
  getConcertKeyInfo,
  getHoleMetaForRelSemitone,
  getJianpuForMidi,
  inferTongyinFromScale,
  midiToNoteName,
  parseNoteToMidi,
} from './diziTransposition';

describe('diziTransposition', () => {
  it('computes accurate concert keys (1 = ?) for Dizi flute key × 筒音指法', () => {
    // C调曲笛 (筒音 G4, 第三孔 C5)
    expect(getConcertKeyInfo('qudi_c', '5').keyName).toBe('C');
    expect(getConcertKeyInfo('qudi_c', '2').keyName).toBe('F');
    expect(getConcertKeyInfo('qudi_c', '1').keyName).toBe('G');
    expect(getConcertKeyInfo('qudi_c', '6').keyName).toBe('B♭');
    expect(getConcertKeyInfo('qudi_c', '3').keyName).toBe('E♭');
    expect(getConcertKeyInfo('qudi_c', '4').keyName).toBe('D');

    // D调曲笛 (筒音 A4, 第三孔 D5)
    expect(getConcertKeyInfo('qudi_d', '5').keyName).toBe('D');
    expect(getConcertKeyInfo('qudi_d', '2').keyName).toBe('G');
    expect(getConcertKeyInfo('qudi_d', '1').keyName).toBe('A');
    expect(getConcertKeyInfo('qudi_d', '6').keyName).toBe('C');
    expect(getConcertKeyInfo('qudi_d', '3').keyName).toBe('F');
    expect(getConcertKeyInfo('qudi_d', '4').keyName).toBe('E');

    // F调梆笛 (筒音 C5, 第三孔 F5)
    expect(getConcertKeyInfo('bangdi_f', '5').keyName).toBe('F');
    expect(getConcertKeyInfo('bangdi_f', '2').keyName).toBe('B♭');
    expect(getConcertKeyInfo('bangdi_f', '1').keyName).toBe('C');

    // G调梆笛 (筒音 D5, 第三孔 G5)
    expect(getConcertKeyInfo('bangdi_g', '5').keyName).toBe('G');
    expect(getConcertKeyInfo('bangdi_g', '2').keyName).toBe('C');
    expect(getConcertKeyInfo('bangdi_g', '1').keyName).toBe('D');
  });

  it('maps piano MIDI to movable-do jianpu for D调曲笛 筒音作 2 (1 = G)', () => {
    const info = getConcertKeyInfo('qudi_d', '2');
    // 筒音 A4 (69) -> 2̣
    expect(getJianpuForMidi(69, info.tonicMidi).text).toBe('2̣');
    // 第三孔 D5 (74) -> 5̣
    expect(getJianpuForMidi(74, info.tonicMidi).text).toBe('5̣');
    // 叉口 G5 (79) -> 1 (tonic)
    const tonicJp = getJianpuForMidi(79, info.tonicMidi);
    expect(tonicJp.text).toBe('1');
    expect(tonicJp.isTonic).toBe(true);
  });

  it('parses and formats notes & identifies third hole', () => {
    expect(parseNoteToMidi('C4')).toBe(60);
    expect(parseNoteToMidi('A4')).toBe(69);
    expect(midiToNoteName(69)).toBe('A4');
    expect(getHoleMetaForRelSemitone(0)?.short).toBe('筒音');
    expect(getHoleMetaForRelSemitone(5)?.isThirdHole).toBe(true);
    expect(inferTongyinFromScale('筒音作 2 · 抒情')).toBe('2');
  });
});
