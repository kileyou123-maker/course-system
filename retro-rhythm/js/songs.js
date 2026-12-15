import { arrange } from './arrange.js';

// 歌單與譜面。只使用旋律（作曲者逝世逾 50 年、台灣已屬公共領域），不含歌詞與錄音。
// melody 為簡譜：度數 1-7，前置 . 為低八度、後置 ' 為高八度，# / b 升降，0 為休止；冒號後為拍數。
// level 1–10：每首歌難度不同，影響速度、長按與和弦出現的頻率。
export const SONGS = [
  { id: 'akatombo', title: '紅蜻蜓', composer: '山田耕筰', year: 1927, key: 'F', bpm: 60, level: 1, meter: 3, duration: 45,
    melody: ".5:0.5 1:0.5 1:1.5 2:0.5 3:0.5 5:0.5 1':0.5 6:0.5 5:1 6:0.5 1:0.5 1:1 2:1 3:2 0:1 3:0.5 6:0.5 5:1.5 6:0.5 1':0.5 6:0.5 5:0.5 6:0.5 5:0.5 3:0.5 5:0.5 3:0.5 1:0.5 3:0.5 2:0.5 1:0.5 1:2 0:1" },
  { id: 'u-ia-hue', title: '雨夜花', composer: '鄧雨賢', year: 1934, key: 'A', bpm: 88, level: 2, meter: 3, duration: 45,
    melody: ".5:0.5 .6:0.5 .5:1 3:1 3:0.5 2:0.5 1:0.5 .6:0.5 .5:1 1:0.5 2:0.5 3:1 5:0.5 1:0.25 2:0.25 3:0.5 3:0.5 2:5 5:0.5 5:0.5 5:0.5 3:0.25 5:0.25 3:1 3:0.5 2:0.25 3:0.25 2:0.5 1:0.5 .6:1 .5:0.5 .6:0.5 .5:1 3:1 3:0.5 2:0.5 1:5" },
  { id: 'bang-tshun-hong', title: '望春風', composer: '鄧雨賢', year: 1933, key: 'F', bpm: 76, level: 3, meter: 4, duration: 45,
    melody: ".5:1.5 .5:0.5 .6:1 1:1 2:1 1:0.5 2:0.5 3:2 5:1.5 3:0.5 3:0.5 2:0.5 1:1 2:3 0:1 3:1.5 5:0.5 5:1 3:0.5 5:0.5 1:1.5 2:0.5 2:2 .5:1.5 3:0.5 3:0.5 5:0.5 2:0.5 1:0.5 1:3 0:1 2:1.5 2:0.5 3:1 2:0.5 1:0.5 .6:1 .6:0.5 .5:0.5 1:2 .6:1.5 1:0.5 2:0.5 1:0.5 3:1 5:3 0:1 5:1.5 5:0.5 6:1 5:0.5 3:0.5 3:1 2:0.5 1:0.5 .6:2 .5:1.5 3:0.5 3:1 2:0.5 1:0.5 1:3 0:1" },
  { id: 'auld-lang-syne', title: '驪歌', composer: '蘇格蘭民謠', year: 1788, key: 'F', bpm: 84, level: 4, meter: 4, duration: 45,
    melody: "0:3 .5:1 1:1.5 1:0.5 1:1 3:1 2:1.5 1:0.5 2:1 3:1 1:1.5 1:0.5 3:1 5:1 6:3 6:1 5:1.5 3:0.5 3:1 1:1 2:1.5 1:0.5 2:1 3:1 1:1.5 .6:0.5 .6:1 .5:1 1:3 6:1 5:1.5 3:0.5 3:1 1:1 2:1.5 1:0.5 2:1 6:1 5:1.5 3:0.5 3:1 5:1 6:3 6:1 5:1.5 3:0.5 3:1 1:1 2:1.5 1:0.5 2:1 3:1 1:1.5 .6:0.5 .6:1 .5:1 1:3 0:1" },
  { id: 'tshui-sim-hue', title: '碎心花', composer: '鄧雨賢', year: 1935, key: 'E', bpm: 80, level: 5, meter: 4, duration: 45,
    melody: "0:1 5:1 6:1 5:0.5 6:0.25 5:0.25 3:4 0:1 6:0.5 1':0.5 6:1 6:0.5 5:0.5 5:4 0:1 1:1 .6:1 1:0.5 .6:0.25 1:0.25 2:4 0:1 3:0.5 5:0.5 3:1 2:0.5 3:0.25 2:0.25 1:4 0:1 3:1 5:1 6:0.5 5:0.25 6:0.25 1':4 0:1 6:0.5 1':0.5 6:0.5 5:0.5 3:1 5:4 0:1 3:0.5 5:0.5 3:1 2:0.5 1:0.5 .6:4 0:1 .5:0.5 .6:0.5 .5:1 .6:0.5 .5:0.25 .6:0.25 1:4" },
  { id: 'tshun-siau-gim', title: '春宵吟', composer: '鄧雨賢', year: 1935, key: 'F', bpm: 80, level: 6, meter: 4, duration: 50,
    melody: "1:2 2:1 3:1 .6:0.5 .5:0.5 .6:0.25 .5:0.25 .6:0.25 1:0.25 .5:2 5:1 3:0.5 5:0.5 3:1 3:0.5 5:0.5 2:3 3:1 .5:2 1:2 2:1 5:1 3:1 .6:1 .5:2 3:2 .5:1 .5:0.5 .3:0.5 .5:1 .6:1 1:3 .5:1 2:1 2:0.5 3:0.5 2:1 1:1 .6:1 .5:1 1:2 .6:1 .6:0.5 .7:0.5 .6:1 .5:1 3:3 5:0.5 3:0.5 2:1 2:0.5 1:0.5 2:1 3:1 5:4 2:1 2:0.5 3:0.5 2:1 1:1 .6:1 .5:1 1:2 2:1 5:1 3:1 .6:1 .5:4" },
  { id: 'boo-li-hue', title: '茉莉花', composer: '民謠', year: 1900, key: 'C', bpm: 96, level: 7, meter: 4, duration: 50,
    melody: "3:1 3:0.5 5:0.5 6:0.5 1':0.5 1':0.5 6:0.5 5:1 5:0.5 6:0.5 5:1 0:1 3:1 3:0.5 5:0.5 6:0.5 1':0.5 1':0.5 6:0.5 5:1 5:0.5 6:0.5 5:1 0:1 5:1 5:1 5:1 3:0.5 5:0.5 6:1 6:1 5:2 3:1 2:0.5 3:0.5 5:1 3:0.5 2:0.5 1:1 1:0.5 2:0.5 1:2 3:0.5 2:0.5 1:0.5 3:0.5 2:1.5 3:0.5 5:1 6:0.5 1':0.5 5:2 2:1 3:0.5 5:0.5 2:0.5 3:0.5 1:0.5 .6:0.5 .5:2 .6:1 1:1 2:1.5 3:0.5 1:0.5 2:0.5 1:0.5 .6:0.5 .5:2 0:2" },
  { id: 'gueh-ia-tshiu', title: '月夜愁', composer: '鄧雨賢', year: 1933, key: 'Gb', bpm: 100, level: 8, meter: 2, duration: 50,
    melody: "0:0.5 .3:0.5 .5:0.5 .6:0.5 .5:2 0:0.5 .6:0.25 .5:0.25 1:0.5 2:0.5 3:2 0:0.5 4:0.5 3:0.5 4:0.5 5:2 0:0.5 .6:0.25 .5:0.25 .5:0.5 2:0.5 2:2 0:0.5 3:0.25 2:0.25 2:0.5 1:0.5 1:2 0:0.5 3:0.25 4:0.25 5:0.5 6:0.5 5:0.5 3:0.25 2:0.25 1:0.5 2:0.5 1:0.5 .6:0.25 1:0.25 .6:0.5 .5:0.5 .5:1.5 5:0.5 3:2 0:0.5 2:0.25 3:0.25 2:0.25 1:0.25 .5:0.25 .6:0.25 1:2" },
  { id: 'tho-hue-khip-hiat-ki', title: '桃花泣血記', composer: '王雲峰', year: 1932, key: 'C', bpm: 100, level: 9, meter: 2, duration: 55,
    melody: "0:0.5 1':1 5:0.5 6:1 5:1 0:0.5 1':1 5:0.5 6:0.5 5:0.5 3:1 0:0.5 1':1 5:0.5 6:1 5:1 5:0.5 3:1 2:0.5 1:0.5 2:0.5 1:1 0:0.5 1':1 2':0.5 3':1 1':1 1':0.5 6:1 3:0.5 5:2 0:0.5 1:1 2:0.5 3:0.5 5:0.5 6:0.5 5:1 2':1 1':0.5 1':2" },
  { id: 'su-kui-ang', title: '四季紅', composer: '鄧雨賢', year: 1938, key: 'F', bpm: 120, level: 10, meter: 4, duration: 60,
    melody: ".5:1 1:0.5 .7:0.5 1:1.5 2:0.5 3:0.5 2:0.5 1:0.5 2:0.5 3:2 .5:1 3:1 3:1.5 4:0.5 3:1 2:0.5 1:0.5 2:2 1:1 2:0.5 3:0.5 2:1 1:1 2:0.5 1:0.5 .7:0.5 .6:0.5 1:0.5 .5:1.5 .3:1 .5:0.5 .6:0.5 .5:1 2:0.5 .7:0.5 1:4 5:1 2:0.5 3:0.5 5:2 5:0.5 5:0.5 2:0.5 3:0.5 2:2 1:1 .6:0.5 1:0.5 .5:2 .5:1 2:0.5 3:0.5 1:2 5:1 5:1 6:1 6:1 5:1.5 6:0.5 5:1 2:0.5 3:0.5 5:4" },
];

const DEGREE = [0, 2, 4, 5, 7, 9, 11];
const KEYS = { C: 60, D: 62, Eb: 63, E: 64, F: 65, Gb: 66, G: 67, A: 69, Bb: 70 };

export function parseMelody(text, key = 'C') {
  const root = KEYS[key] ?? 60;
  return text.trim().split(/\s+/).map(tok => {
    const m = tok.match(/^(\.*)([#b]?)([0-7])('*):([\d.]+)$/);
    if (!m) throw new Error('簡譜格式錯誤：' + tok);
    const [, low, acc, deg, high, beats] = m;
    if (deg === '0') return { midi: null, beats: +beats };
    const midi = root + DEGREE[+deg - 1] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0) + 12 * (high.length - low.length);
    return { midi, beats: +beats };
  });
}

function rng(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 原曲速度與拍號下的時間資訊（毫秒）
export function songTiming(song) {
  const notes = parseMelody(song.melody, song.key);
  const meter = song.meter || 4;
  const beatMs = 60000 / song.bpm;
  const keyRoot = (KEYS[song.key] ?? 60) % 12 + 60;
  const arr = arrange(notes, keyRoot, meter);
  return { notes, meter, beatMs, lead: meter * beatMs, arr };
}

// 旋律轉成方塊：一律照原曲節奏。簡單的歌把短音併成一塊，點一下會照原節奏彈出整組音。
export function buildChart(song, durationMs) {
  const lv = song.level;
  const { notes, meter, beatMs, lead, arr } = songTiming(song);
  const minBeats = lv <= 3 ? 1 : 0.5;
  const holdFrom = lv >= 7 ? 1.5 : lv >= 4 ? 2 : Infinity;
  const chordRate = lv >= 6 ? (lv - 5) * 0.05 : 0;
  const rand = rng(song.id);
  const tiles = [];
  let prev = -1;
  let id = 0;
  const pickCol = avoid => {
    let c;
    do c = Math.floor(rand() * 4); while (c === prev || c === avoid);
    return c;
  };
  for (let loop = 0; loop < 60; loop++) {
    const base = loop * arr.lengthBeats;
    if (lead + base * beatMs > durationMs) break;
    let group = null;
    const flush = () => {
      if (!group) return;
      const col = pickCol();
      const t = lead + group.at * beatMs;
      if (t < durationMs) {
        tiles.push({ id: id++, t, dur: group.span * beatMs, col, hold: group.hold, midi: group.notes[0].midi,
          notes: group.notes.map(n => ({ midi: n.midi, off: (n.at - group.at) * beatMs, dur: n.beats * beatMs })) });
        if (!group.hold && group.span >= 1 && rand() < chordRate) {
          tiles.push({ id: id++, t, dur: group.span * beatMs, col: pickCol(col), hold: false, midi: group.notes[0].midi - 12,
            notes: [{ midi: group.notes[0].midi - 12, off: 0, dur: group.span * beatMs }] });
        }
      }
      prev = col;
      group = null;
    };
    let at = base;
    for (const n of notes) {
      if (n.midi == null) { flush(); at += n.beats; continue; }
      if (n.beats >= holdFrom) {
        flush();
        group = { at, span: n.beats, hold: true, notes: [{ ...n, at }] };
        flush();
      } else {
        group ??= { at, span: 0, hold: false, notes: [] };
        group.notes.push({ ...n, at });
        group.span += n.beats;
        if (group.span >= holdFrom - 1e-6) group.hold = true;
        if (group.span >= minBeats - 1e-6) flush();
      }
      at += n.beats;
    }
    flush();
  }
  tiles.sort((a, b) => a.t - b.t || a.col - b.col);
  // 點擊方塊統一一個大小（最多一拍），只有長按方塊有長短；同一欄靠太近就縮小，避免疊在一起
  let minGap = Infinity;
  const lastInCol = [];
  for (const t of tiles) {
    const prev = lastInCol[t.col];
    if (prev && !prev.hold) minGap = Math.min(minGap, t.t - prev.t);
    lastInCol[t.col] = t;
  }
  const tapMs = Math.min(beatMs, minGap * 0.9);
  return { tiles, beatMs, tapMs, lead, meter, arr, visibleBeats: lv >= 7 ? 3.4 : 4 };
}

export const songById = id => SONGS.find(s => s.id === id);
