// A song too big for memory (3 hours of stereo float is 4.7 GB): it stays on the disk and is read in pieces, like
// Audacity and WaveLab do. In memory are only the coarse waveform (one column per 50 ms) and a short "detail" window
// around what is shown when zoomed in.
import { createAnalyzer, type Analysis } from './master/dsp'
import { convertPcm, type WavInfo } from './wavStream'
import { scanSegment, type SegmentResult } from './dsp/scanSegment'

export const COLS_PER_SEC = 20
const PIECE_BYTES = 16 * 1024 * 1024

export interface PeakSource {
  duration: number
  sampleRate: number
  /** min/max pairs per column between `from` and `to` seconds, or null when nothing is there yet */
  peaks(from: number, to: number, cols: number): Float32Array | null
}

/** A few workers that measure stretches of the song at the same time (a 2 hour song on one thread took minutes). */
class ScanPool {
  private workers: Worker[] = []
  private idle: Worker[] = []
  private waiting: Array<() => void> = []
  private seq = 0
  private pending = new Map<number, { resolve: (r: SegmentResult) => void; reject: (e: Error) => void }>()
  readonly size: number

  constructor() {
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4
    this.size = typeof Worker === 'undefined' ? 0 : Math.max(1, Math.min(8, cores - 2))
    for (let i = 0; i < this.size; i++) {
      try {
        const w = new Worker(new URL('./dsp/worker.ts', import.meta.url), { type: 'module' })
        w.onmessage = (e: MessageEvent<{ id: number; ok: boolean; result?: SegmentResult; error?: string }>): void => {
          const p = this.pending.get(e.data.id)
          if (!p) return
          this.pending.delete(e.data.id)
          this.idle.push(w); this.waiting.shift()?.()
          if (e.data.ok) p.resolve(e.data.result!); else p.reject(new Error(e.data.error ?? 'the audio worker failed'))
        }
        w.onerror = (e): void => { for (const [, p] of this.pending) p.reject(new Error(String(e.message))); this.pending.clear() }
        this.workers.push(w); this.idle.push(w)
      } catch { break }
    }
  }

  get count(): number { return this.workers.length }

  async run(args: unknown[], bytes: Uint8Array): Promise<SegmentResult> {
    if (!this.workers.length) return (scanSegment as unknown as (...a: unknown[]) => SegmentResult)(...args)      // no workers: on this thread
    while (!this.idle.length) await new Promise<void>((r) => this.waiting.push(r))
    const w = this.idle.pop()!
    const id = ++this.seq
    return new Promise<SegmentResult>((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      w.postMessage({ id, kind: 'scanSegment', args }, [bytes.buffer])
    })
  }

  close(): void { for (const w of this.workers) w.terminate(); this.workers = []; this.idle = [] }
}

export class BigSong implements PeakSource {
  readonly frames: number
  readonly duration: number
  readonly sampleRate: number
  colFrames: number
  colsPerSec: number
  coarse: Float32Array = new Float32Array(0)
  analysis: Analysis | null = null
  private detail: { from: number; to: number; buf: AudioBuffer } | null = null
  private loading = false
  onDetail: (() => void) | null = null

  constructor(readonly path: string, readonly info: WavInfo) {
    this.sampleRate = info.rate
    this.frames = Math.floor(info.dataBytes / ((info.bits / 8) * info.channels))
    this.duration = this.frames / info.rate
    this.colFrames = Math.max(1, Math.floor(Math.round(info.rate / 10) / 2))     // 20 columns per second
    this.colsPerSec = info.rate / this.colFrames
  }

  private get frameBytes(): number { return (this.info.bits / 8) * this.info.channels }

  /** One pass over the file: the coarse waveform and the whole-song measurement, with progress. The stretches of about 90 s are read
   *  here and measured by a pool of workers at the same time; their results are put together in order. */
  async scan(onProgress: (f: number) => void, isCancelled: () => boolean): Promise<void> {
    const sr = this.sampleRate, w = this.info, fb = this.frameBytes
    const hop = Math.round(sr / 10)
    const pre = hop * 40                                                  // 4 s of run-up for the loudness filters
    const cols = Math.ceil(this.frames / this.colFrames) + 1
    this.coarse = new Float32Array(cols * 2)
    const an = createAnalyzer(sr)
    const pieceFrames = Math.max(hop, Math.floor(PIECE_BYTES / fb / hop) * hop)
    const pool = new ScanPool()
    try {
      const pending: Array<Promise<SegmentResult>> = []
      let done = 0
      const consume = async (): Promise<void> => {
        const r = await pending.shift()!
        an.pushTicks(r.ticks, { frames: r.frames, sq: r.sq, peak: r.peak, clips: r.clips })
        for (let c = 0; c < r.coarse.length / 2; c++) {
          const g = (r.firstCol + c) * 2
          if (g + 1 >= this.coarse.length) break
          if (r.coarse[c * 2] < this.coarse[g]) this.coarse[g] = r.coarse[c * 2]
          if (r.coarse[c * 2 + 1] > this.coarse[g + 1]) this.coarse[g + 1] = r.coarse[c * 2 + 1]
        }
        done += r.frames
        onProgress(Math.min(1, done / this.frames))
      }
      for (let start = 0; start < this.frames; start += pieceFrames) {
        if (isCancelled()) return
        const preFrames = Math.min(start, pre)
        const n = Math.min(pieceFrames, this.frames - start)
        const bytes = await window.api.fs.readRange(this.path, w.dataStart + (start - preFrames) * fb, (preFrames + n) * fb)
        pending.push(pool.run([bytes, w, preFrames, sr, start, this.colFrames], bytes))
        if (pending.length > Math.max(2, pool.count + 1)) await consume()
      }
      while (pending.length) { if (isCancelled()) return; await consume() }
      this.analysis = an.result()
    } finally { pool.close() }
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
    if (secPerCol < 1 / this.colsPerSec) {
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
      const s = Math.max(0, Math.floor((from + x * secPerCol) * this.colsPerSec)), e = Math.max(s + 1, Math.floor((from + (x + 1) * secPerCol) * this.colsPerSec))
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
