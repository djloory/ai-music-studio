// A song too big for memory (3 hours of stereo float is 4.7 GB): it stays on the disk and is read in pieces, like
// Audacity and WaveLab do. In memory are only the coarse waveform (one column per 50 ms) and a short "detail" window
// around what is shown when zoomed in.
import { createAnalyzer, type Analysis } from './master/dsp'
import { convertPcm, type WavInfo } from './wavStream'

export const COLS_PER_SEC = 20
const PIECE_BYTES = 16 * 1024 * 1024

export interface PeakSource {
  duration: number
  sampleRate: number
  /** min/max pairs per column between `from` and `to` seconds, or null when nothing is there yet */
  peaks(from: number, to: number, cols: number): Float32Array | null
}

export class BigSong implements PeakSource {
  readonly frames: number
  readonly duration: number
  readonly sampleRate: number
  coarse: Float32Array = new Float32Array(0)
  analysis: Analysis | null = null
  private detail: { from: number; to: number; buf: AudioBuffer } | null = null
  private loading = false
  onDetail: (() => void) | null = null

  constructor(readonly path: string, readonly info: WavInfo) {
    this.sampleRate = info.rate
    this.frames = Math.floor(info.dataBytes / ((info.bits / 8) * info.channels))
    this.duration = this.frames / info.rate
  }

  private get frameBytes(): number { return (this.info.bits / 8) * this.info.channels }

  /** One pass over the file: the coarse waveform and the whole-song measurement, with progress. */
  async scan(onProgress: (f: number) => void, isCancelled: () => boolean): Promise<void> {
    const sr = this.sampleRate, w = this.info
    const colFrames = Math.max(1, Math.floor(sr / COLS_PER_SEC))
    const cols = Math.ceil(this.frames / colFrames)
    this.coarse = new Float32Array(cols * 2)
    const an = createAnalyzer(sr)
    const pieceFrames = Math.floor(PIECE_BYTES / this.frameBytes / colFrames) * colFrames
    const out = [new Float32Array(pieceFrames), new Float32Array(pieceFrames)]
    let done = 0
    while (done < this.frames) {
      if (isCancelled()) return
      const n = Math.min(pieceFrames, this.frames - done)
      const bytes = await window.api.fs.readRange(this.path, w.dataStart + done * this.frameBytes, n * this.frameBytes)
      const got = convertPcm(bytes, w, out, 0)
      if (got === 0) break
      for (let i = 0; i < got; i++) {
        const col = (done + i) / colFrames | 0
        const l = out[0][i], r = out[1][i]
        const lo = l < r ? l : r, hi = l > r ? l : r
        if (lo < this.coarse[col * 2]) this.coarse[col * 2] = lo
        if (hi > this.coarse[col * 2 + 1]) this.coarse[col * 2 + 1] = hi
      }
      an.push([out[0], out[1]], got)
      done += got
      onProgress(done / this.frames)
      await new Promise((r) => setTimeout(r, 0))               // let the window draw between pieces
    }
    this.analysis = an.result()
  }

  /** seconds [from, from+len) as an AudioBuffer (stereo) */
  async read(from: number, len: number): Promise<AudioBuffer> {
    const a = Math.max(0, Math.min(this.frames, Math.floor(from * this.sampleRate)))
    const n = Math.max(1, Math.min(this.frames - a, Math.floor(len * this.sampleRate)))
    const buf = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: this.sampleRate })
    const out = [buf.getChannelData(0), buf.getChannelData(1)]
    const bytes = await window.api.fs.readRange(this.path, this.info.dataStart + a * this.frameBytes, n * this.frameBytes)
    convertPcm(bytes, this.info, out, 0)
    return buf
  }

  /** 8 pieces spread over the song (for the "after" measurement and the assistant) */
  async sample(partSeconds = 60, parts = 8): Promise<AudioBuffer> {
    const sr = this.sampleRate, part = Math.floor(partSeconds * sr)
    if (this.frames <= part * parts) return this.read(0, this.duration)
    const out = new AudioBuffer({ numberOfChannels: 2, length: part * parts, sampleRate: sr })
    for (let i = 0; i < parts; i++) {
      const from = Math.floor(((this.frames - part) * i) / (parts - 1))
      const b = await this.read(from / sr, partSeconds)
      for (let c = 0; c < 2; c++) out.getChannelData(c).set(b.getChannelData(c).subarray(0, part), i * part)
    }
    return out
  }

  peaks(from: number, to: number, cols: number): Float32Array | null {
    if (!this.coarse.length) return null
    const span = to - from
    const out = new Float32Array(cols * 2)
    const secPerCol = span / cols
    const d = this.detail
    if (secPerCol < 1 / COLS_PER_SEC) {
      // finer than the coarse picture: from the detail window, loaded while the view stays there
      if (d && from >= d.from && to <= d.to) {
        const ch = [d.buf.getChannelData(0), d.buf.getChannelData(1)]
        const sr = this.sampleRate
        for (let x = 0; x < cols; x++) {
          const s = Math.floor((from - d.from + x * secPerCol) * sr), e = Math.max(s + 1, Math.floor((from - d.from + (x + 1) * secPerCol) * sr))
          let lo = 0, hi = 0
          for (const c of ch) for (let i = s; i < e && i < c.length; i++) { const v = c[i]; if (v < lo) lo = v; if (v > hi) hi = v }
          out[x * 2] = lo; out[x * 2 + 1] = hi
        }
        return out
      }
      this.wantDetail(from, to)
    }
    for (let x = 0; x < cols; x++) {
      const s = Math.max(0, Math.floor((from + x * secPerCol) * COLS_PER_SEC)), e = Math.max(s + 1, Math.floor((from + (x + 1) * secPerCol) * COLS_PER_SEC))
      let lo = 0, hi = 0
      for (let i = s; i < e && i * 2 < this.coarse.length; i++) { if (this.coarse[i * 2] < lo) lo = this.coarse[i * 2]; if (this.coarse[i * 2 + 1] > hi) hi = this.coarse[i * 2 + 1] }
      out[x * 2] = lo; out[x * 2 + 1] = hi
    }
    return out
  }

  private wantDetail(from: number, to: number): void {
    if (this.loading) return
    this.loading = true
    const pad = Math.max(10, (to - from) * 1.5)
    const a = Math.max(0, from - pad), b = Math.min(this.duration, to + pad)
    void this.read(a, b - a).then((buf) => { this.detail = { from: a, to: b, buf }; this.loading = false; this.onDetail?.() }).catch(() => { this.loading = false })
  }
}
