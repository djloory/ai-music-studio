// The songs of the Mastering page: decoding a file at the processing rate and the edits made to each song.
import type { EditOp } from '../../audio/master/edit'
import { convertPcm, parseWavHeader, wavSupported } from '../../audio/wavStream'

// edits of each open song (this session): the original file is never changed
export const editsByPath = new Map<string, { ops: EditOp[]; redo: EditOp[] }>()

export const SR = 48000                                     // the processing rate; the export converts to the chosen rate

const BIG = 64 * 1024 * 1024          // from this size a WAV is read in pieces (with progress) instead of in one go
const PIECE = 16 * 1024 * 1024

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
