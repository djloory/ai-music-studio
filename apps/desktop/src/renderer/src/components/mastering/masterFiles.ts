// The songs of the Mastering page: decoding a file at the processing rate and the edits made to each song.
import type { EditOp } from '../../audio/master/edit'
import { convertPcm, parseWavHeader, wavSupported } from '../../audio/wavStream'
import { BigSong } from '../../audio/bigSong'
import { wavFloatHeader } from '../../audio/wavStream'
import { renderChain, type Chain } from '../../audio/master/chain'

// edits of each open song (this session): the original file is never changed
export const editsByPath = new Map<string, { ops: EditOp[]; redo: EditOp[] }>()

export const SR = 48000                                     // the processing rate; the export converts to the chosen rate

const BIG = 64 * 1024 * 1024          // from this size a WAV is read in pieces (with progress) instead of in one go
const PIECE = 16 * 1024 * 1024

const IN_MEMORY_MAX = 3.0e9           // float bytes (stereo): above this (about 2 h 10 min at 48 kHz) a WAV stays on the disk

/** A WAV too big to hold in memory is not decoded: it is played and measured from the disk (see audio/bigSong.ts). */
export async function openBigSong(path: string): Promise<BigSong | null> {
  if (!/\.wav$/i.test(path)) return null
  const size = await window.api.fs.size(path)
  let test = false
  try { test = localStorage.getItem('ams-test-big') === '1' } catch { /* storage unavailable */ }      // browser tests: treat any WAV as too big
  if (size < BIG && !test) return null
  const w = parseWavHeader(await window.api.fs.readRange(path, 0, 1 << 20), size)
  if (!w || !wavSupported(w)) return null
  const frames = Math.floor(w.dataBytes / ((w.bits / 8) * w.channels))
  return test || frames * 8 > IN_MEMORY_MAX ? new BigSong(path, w) : null
}

/** Opens a song; onProgress gets 0..1 while a big WAV is read (other formats cannot report progress). */
export async function decodeFile(path: string, onProgress?: (fraction: number) => void): Promise<AudioBuffer> {
  if (/\.wav$/i.test(path)) {
    const size = await window.api.fs.size(path)
    if (size >= BIG) {
      const head = await window.api.fs.readRange(path, 0, 1 << 20)
      const w = parseWavHeader(head, size)
      if (w && wavSupported(w)) return decodeBigWav(path, w, onProgress)
    }
  }
  onProgress?.(-1)
  const bytes: Uint8Array = await window.api.fs.readFile(path)
  const ctx = new OfflineAudioContext(2, 1, SR)
  const buf = await ctx.decodeAudioData(new Uint8Array(bytes).buffer)
  if (buf.numberOfChannels >= 2) return buf
  const st = new AudioBuffer({ numberOfChannels: 2, length: buf.length, sampleRate: buf.sampleRate })   // mono → both sides
  st.copyToChannel(buf.getChannelData(0), 0); st.copyToChannel(buf.getChannelData(0), 1)
  return st
}

async function decodeBigWav(path: string, w: ReturnType<typeof parseWavHeader> & object, onProgress?: (f: number) => void): Promise<AudioBuffer> {
  const frameBytes = (w.bits / 8) * w.channels
  const frames = Math.floor(w.dataBytes / frameBytes)
  // the AudioBuffer is filled directly: a separate array first and a copy after would need twice the memory
  let buf: AudioBuffer
  try { buf = new AudioBuffer({ numberOfChannels: 2, length: Math.max(1, frames), sampleRate: w.rate }) }
  catch { throw new Error(`this song is too long for the memory of this computer (${(frames / w.rate / 3600).toFixed(1)} hours, about ${(frames * 8 / 1e9).toFixed(1)} GB needed); close other programs or cut it into parts`) }
  const out = [buf.getChannelData(0), buf.getChannelData(1)]
  const piece = Math.floor(PIECE / frameBytes) * frameBytes
  let done = 0
  while (done < frames) {
    const want = Math.min(piece, (frames - done) * frameBytes)
    const bytes = await window.api.fs.readRange(path, w.dataStart + done * frameBytes, want)
    const n = convertPcm(bytes, w, out, done)
    if (n === 0) break
    done += n
    onProgress?.(done / frames)
  }
  return buf
}

export const chansOf = (b: AudioBuffer): Float32Array[] => [b.getChannelData(0), b.getChannelData(1)]

const LONG = 20 * 60                 // seconds: above this the measurements look at 8 pieces spread over the song
const PART = 150

/** For very long songs (a DJ set): 8 pieces of 2.5 minutes spread over the song, so the loudness and tone measurements finish in seconds
 *  and fit into memory (copying 3 GB into the audio worker is what made the page stay empty). Short songs are returned as they are. */
export function measureSample(buf: AudioBuffer): { buf: AudioBuffer; sampled: boolean } {
  if (buf.duration <= LONG) return { buf, sampled: false }
  const sr = buf.sampleRate, part = Math.floor(PART * sr), n = 8
  const out = new AudioBuffer({ numberOfChannels: 2, length: part * n, sampleRate: sr })
  for (let c = 0; c < 2; c++) {
    const src = buf.getChannelData(Math.min(c, buf.numberOfChannels - 1)), dst = out.getChannelData(c)
    for (let i = 0; i < n; i++) {
      const from = Math.floor(((buf.length - part) * i) / (n - 1))
      dst.set(src.subarray(from, from + part), i * part)
    }
  }
  return { buf: out, sampled: true }
}

/** The master of a song on the disk: rendered 5 minutes at a time (10 s of run-up each, so compressor and limiter are settled at
 *  the seam) into one temp float WAV, which the backend converts to the chosen formats from the file. Returns the temp path. */
export async function renderBigSong(song: BigSong, chain: Chain, onProgress: (f: number) => void, PART = 300): Promise<string> {
  const sr = song.sampleRate, PRE = 10, POST = 1
  const path = await window.api.files.beginTemp(wavFloatHeader(song.frames, sr), `master-${Date.now()}.wav`)
  try {
    let written = 0
    for (let s = 0; written < song.frames; s += PART) {
      const from = Math.max(0, s - PRE), to = Math.min(song.duration, s + PART + POST)
      const out = await renderChain(await song.read(from, to - from), chain)
      const a = Math.round((s - from) * sr), n = Math.min(Math.round(PART * sr), song.frames - written)
      const L = out.getChannelData(0), R = out.getChannelData(1)
      const f = new Float32Array(n * 2)
      for (let i = 0; i < n; i++) { f[i * 2] = L[a + i]; f[i * 2 + 1] = R[a + i] }
      await window.api.files.appendTemp(path, new Uint8Array(f.buffer))
      written += n
      onProgress(written / song.frames)
    }
    return path
  } catch (e) {
    await window.api.files.removeTemp(path)
    throw e
  }
}
