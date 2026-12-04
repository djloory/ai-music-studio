// One stretch of a big WAV, measured on its own (so a pool of workers can measure the pieces of a 3 hour song at the same time).
// The loudness filters need a few seconds to settle, so every stretch comes with a run-up (preFrames) taken from the end of the
// stretch before; what happens in the run-up is not counted. The gating over the whole song is done afterwards, in order, from the
// sums of each 100 ms (see createAnalyzer().pushTicks in audio/master/dsp.ts).
import { MeterCore, kWeighting, truePeakTaps } from '../master/dsp'
import { convertPcm, type WavInfo } from '../wavStream'

export interface SegmentResult {
  ticks: Float64Array       // 6 numbers per 100 ms: K-weighted power, mean square, L², R², L·R, true peak
  frames: number            // frames counted (without the run-up)
  sq: number                // sum of squares of both channels
  peak: number              // sample peak
  clips: number[]           // frame offsets (from the start of the counted part) where a channel reaches 0 dBFS
  firstCol: number          // coarse waveform: the column of the first counted frame (global), then min/max pairs
  coarse: Float32Array
}

export function scanSegment(bytes: Uint8Array, w: WavInfo, preFrames: number, sr: number, startFrame: number, colFrames: number): SegmentResult {
  const fb = (w.bits / 8) * w.channels
  const total = Math.floor(bytes.length / fb)
  const out = [new Float32Array(total), new Float32Array(total)]
  convertPcm(bytes, w, out, 0)
  const meter = new MeterCore({ sr, k: kWeighting(sr), tp: truePeakTaps(), raw: true })
  for (let o = 0; o < total; o += 4096) {
    const e = Math.min(total, o + 4096)
    meter.process([out[0].subarray(o, e), out[1].subarray(o, e)], e - o)
  }
  const hop = Math.round(sr / 10)
  const skip = Math.round(preFrames / hop) * 6
  const ticks = Float64Array.from((meter.rawTicks as number[]).slice(skip))
  const frames = total - preFrames
  const firstCol = Math.floor(startFrame / colFrames)
  const cols = Math.floor((startFrame + Math.max(0, frames - 1)) / colFrames) - firstCol + 1
  const coarse = new Float32Array(Math.max(1, cols) * 2)
  let sq = 0, peak = 0
  const clips: number[] = []
  const lastClip = [-1e9, -1e9]
  const L = out[0], R = out[1]
  for (let i = preFrames; i < total; i++) {
    const l = L[i], r = R[i]
    const col = Math.floor((startFrame + i - preFrames) / colFrames) - firstCol
    const lo = l < r ? l : r, hi = l > r ? l : r
    if (lo < coarse[col * 2]) coarse[col * 2] = lo
    if (hi > coarse[col * 2 + 1]) coarse[col * 2 + 1] = hi
    sq += l * l + r * r
    const al = l < 0 ? -l : l, ar = r < 0 ? -r : r
    if (al > peak) peak = al
    if (ar > peak) peak = ar
    if (al >= 0.99999 && i - lastClip[0] > sr * 0.05) { if (clips.length < 400) clips.push(i - preFrames); lastClip[0] = i }
    if (ar >= 0.99999 && i - lastClip[1] > sr * 0.05) { if (clips.length < 400) clips.push(i - preFrames); lastClip[1] = i }
  }
  return { ticks, frames, sq, peak, clips, firstCol, coarse }
}
