import React, { useEffect, useRef } from 'react'
import { themeColor } from '../../lib/themeColor'
import type { EqParams } from '../../audio/master/chain'
import { masterPlayer } from '../../audio/master/player'
import { tr, trf } from '../../i18n/tr'

// The EQ's curve (what the seven filters do together) with the live spectrum of the song behind it.
// The filters are points on the curve: drag a point for frequency and gain, mouse wheel on it for the width (Q),
// double-click resets it, a click on the line takes a free bell filter to that frequency.

const N = 256
const H = 220
const GMAX = 12
const freqs = new Float32Array(N).map((_, i) => 20 * Math.pow(1000, i / (N - 1)))
let probe: OfflineAudioContext | null = null

function response(p: EqParams): Float32Array {
  probe ??= new OfflineAudioContext(1, 1, 48000)
  const sr = probe.sampleRate
  const total = new Float32Array(N).fill(0)
  const mag = new Float32Array(N), ph = new Float32Array(N)
  const add = (type: BiquadFilterType, f: number, q: number, g: number): void => {
    const b = probe!.createBiquadFilter()
    b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = g
    b.getFrequencyResponse(freqs, mag, ph)
    for (let i = 0; i < N; i++) total[i] += 20 * Math.log10(Math.max(1e-6, mag[i]))
  }
  if (p.lowCut > 0) add('highpass', p.lowCut, 0.7071, 0)
  add('lowshelf', p.lowF, 0, p.lowG)
  add('peaking', p.p1F, p.p1Q, p.p1G); add('peaking', p.p2F, p.p2Q, p.p2G); add('peaking', p.p3F, p.p3Q, p.p3G)
  add('highshelf', p.highF, 0, p.highG)
  if (p.highCut > 0) add('lowpass', Math.min(p.highCut, sr / 2 - 1), 0.7071, 0)
  return total
}

type Id = 'lc' | 'ls' | 'b1' | 'b2' | 'b3' | 'hs' | 'hc'
const COLORS: Record<Id, string> = { lc: '#ef6b6b', ls: '#f5a623', b1: '#e5c04a', b2: '#6fcf7a', b3: '#4fb8e8', hs: '#c07bff', hc: '#7b8cff' }
const BELLS = ['b1', 'b2', 'b3'] as const
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v))
const r1 = (v: number): number => Math.round(v * 10) / 10
const bellKey = (id: 'b1' | 'b2' | 'b3'): { f: 'p1F' | 'p2F' | 'p3F'; g: 'p1G' | 'p2G' | 'p3G'; q: 'p1Q' | 'p2Q' | 'p3Q' } =>
  id === 'b1' ? { f: 'p1F', g: 'p1G', q: 'p1Q' } : id === 'b2' ? { f: 'p2F', g: 'p2G', q: 'p2Q' } : { f: 'p3F', g: 'p3G', q: 'p3Q' }

const spec = new Float32Array(4096)

export function EqCurve({ p, onChange, disabled }: { p: EqParams; onChange: (p: EqParams) => void; disabled?: boolean }): React.ReactElement {
  const ref = useRef<HTMLCanvasElement>(null)
  const curve = useRef<Float32Array>(response(p))
  const pr = useRef(p); pr.current = p
  const cb = useRef(onChange); cb.current = onChange
  const off = useRef(!!disabled); off.current = !!disabled
  const hot = useRef<Id | null>(null)
  const drag = useRef<Id | null>(null)
  const mouse = useRef<{ x: number; y: number } | null>(null)
  useEffect(() => { curve.current = response(p) }, [p])

  const geom = (W: number): { fx: (f: number) => number; ff: (x: number) => number; dy: (db: number) => number; gy: (y: number) => number } => ({
    fx: (f) => (Math.log10(f / 20) / 3) * W,
    ff: (x) => 20 * Math.pow(1000, x / W),
    dy: (db) => H / 2 - (db / 15) * (H / 2 - 8),
    gy: (y) => ((H / 2 - y) / (H / 2 - 8)) * 15,
  })
  const points = (W: number): Array<{ id: Id; x: number; y: number; on: boolean }> => {
    const { fx, dy } = geom(W), q = pr.current, c = curve.current
    const onCurve = (x: number): number => dy(clamp(c[clamp(Math.round((x / W) * (N - 1)), 0, N - 1)], -15, 15))
    const lcx = q.lowCut > 0 ? fx(q.lowCut) : 9, hcx = q.highCut > 0 ? fx(q.highCut) : W - 9
    return [
      { id: 'lc', x: lcx, y: onCurve(lcx), on: q.lowCut > 0 },
      { id: 'ls', x: fx(q.lowF), y: dy(q.lowG), on: true },
      { id: 'b1', x: fx(q.p1F), y: dy(q.p1G), on: true },
      { id: 'b2', x: fx(q.p2F), y: dy(q.p2G), on: true },
      { id: 'b3', x: fx(q.p3F), y: dy(q.p3G), on: true },
      { id: 'hs', x: fx(q.highF), y: dy(q.highG), on: true },
      { id: 'hc', x: hcx, y: onCurve(hcx), on: q.highCut > 0 },
    ]
  }
  const nearest = (x: number, y: number, W: number): Id | null => {
    let best: Id | null = null, bd = 14 * 14
    for (const pt of points(W)) { const d = (pt.x - x) ** 2 + (pt.y - y) ** 2; if (d < bd) { bd = d; best = pt.id } }
    return best
  }
  const freeBell = (): 'b1' | 'b2' | 'b3' | null => BELLS.find((b) => Math.abs(pr.current[bellKey(b).g]) < 0.05) ?? null

  const move = (id: Id, x: number, y: number, W: number): void => {
    const { ff, gy } = geom(W), q = { ...pr.current }
    const f = ff(clamp(x, 0, W)), g = clamp(r1(gy(y)), -GMAX, GMAX)
    if (id === 'lc') q.lowCut = f < 14 ? 0 : Math.round(clamp(f, 10, 300))
    else if (id === 'hc') q.highCut = f > 19500 ? 0 : Math.round(clamp(f, 5000, 22000))
    else if (id === 'ls') { q.lowF = Math.round(clamp(f, 30, 500)); q.lowG = g }
    else if (id === 'hs') { q.highF = Math.round(clamp(f, 2000, 18000)); q.highG = g }
    else { const k = bellKey(id); q[k.f] = Math.round(clamp(f, 40, 16000)); q[k.g] = g }
    cb.current(q)
  }
  const reset = (id: Id): void => {
    const q = { ...pr.current }
    if (id === 'lc') q.lowCut = 0
    else if (id === 'hc') q.highCut = 0
    else if (id === 'ls') q.lowG = 0
    else if (id === 'hs') q.highG = 0
    else { const k = bellKey(id); q[k.g] = 0; q[k.q] = 1 }
    cb.current(q)
  }
  const pos = (e: { clientX: number; clientY: number; currentTarget: Element }): { x: number; y: number; W: number } => {
    const b = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - b.left, y: e.clientY - b.top, W: b.width }
  }

  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const wheel = (e: WheelEvent): void => {
      if (off.current) return
      const b = cv.getBoundingClientRect()
      const id = nearest(e.clientX - b.left, e.clientY - b.top, b.width)
      if (!id || !(id === 'b1' || id === 'b2' || id === 'b3')) return
      e.preventDefault()
      const k = bellKey(id), q = { ...pr.current }
      q[k.q] = clamp(Math.round(q[k.q] * (e.deltaY < 0 ? 1.1 : 1 / 1.1) * 100) / 100, 0.3, 8)
      cb.current(q)
    }
    cv.addEventListener('wheel', wheel, { passive: false })
    return () => cv.removeEventListener('wheel', wheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    let raf = 0
    const draw = (): void => {
      const cv = ref.current
      if (cv) {
        const W = Math.max(50, Math.floor(cv.clientWidth)), dpr = window.devicePixelRatio || 1
        if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr; cv.style.height = `${H}px` }
        const g = cv.getContext('2d')!
        g.setTransform(dpr, 0, 0, dpr, 0, 0)
        g.fillStyle = '#121317'; g.fillRect(0, 0, W, H)
        const { fx, dy } = geom(W)
        g.font = '9px system-ui'
        for (const f of [50, 100, 200, 500, 1000, 2000, 5000, 10000]) {
          g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(fx(f), 0, 1, H)
          g.fillStyle = '#6b7280'; g.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, fx(f) + 2, H - 3)
        }
        for (const d of [-12, -6, 6, 12]) { g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, dy(d), W, 1); g.fillStyle = '#6b7280'; g.fillText(`${d > 0 ? '+' : ''}${d}`, 3, dy(d) - 2) }
        g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(0, dy(0), W, 1)
        // the song's spectrum (after the chain), dimmed
        const an = masterPlayer.postAnalyser
        if (masterPlayer.playing && an) {
          an.getFloatFrequencyData(spec)
          const sr = masterPlayer.ctx?.sampleRate ?? 48000
          g.beginPath(); g.moveTo(0, H)
          for (let x = 0; x < W; x += 2) {
            const f = 20 * Math.pow(1000, x / W)
            const bin = Math.min(spec.length - 1, Math.round((f / (sr / 2)) * spec.length))
            g.lineTo(x, H - ((spec[bin] + 100) / 90) * H)
          }
          g.lineTo(W, H); g.closePath(); g.fillStyle = 'rgba(156,163,175,0.18)'; g.fill()
        }
        // the curve
        const c = curve.current
        g.beginPath()
        for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * W, y = dy(clamp(c[i], -15, 15)); if (i) g.lineTo(x, y); else g.moveTo(x, y) }
        g.strokeStyle = themeColor('--accent-light', '#9d5ff8'); g.lineWidth = 2; g.stroke()
        // ghost point: where a click on the line would put a new point
        const m = mouse.current
        if (!off.current && m && !hot.current && !drag.current && freeBell()) {
          const y = dy(clamp(c[clamp(Math.round((m.x / W) * (N - 1)), 0, N - 1)], -15, 15))
          g.strokeStyle = 'rgba(245,166,35,0.6)'; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(m.x, 0); g.lineTo(m.x, H); g.stroke(); g.setLineDash([])
          g.beginPath(); g.arc(m.x, y, 7, 0, Math.PI * 2); g.lineWidth = 2; g.strokeStyle = '#f5a623'; g.stroke()
          g.fillStyle = '#f5a623'; g.font = '700 12px system-ui'; g.fillText('+', m.x - 3.5, y + 4); g.font = '9px system-ui'
        }
        // the points
        const q = pr.current
        for (const pt of points(W)) {
          const sel = hot.current === pt.id || drag.current === pt.id, col = COLORS[pt.id]
          if (sel) { g.beginPath(); g.arc(pt.x, pt.y, 12, 0, Math.PI * 2); g.globalAlpha = 0.25; g.fillStyle = col; g.fill(); g.globalAlpha = 1 }
          g.beginPath(); g.arc(pt.x, pt.y, sel ? 8 : 6, 0, Math.PI * 2)
          if (pt.on) { g.fillStyle = col; g.fill(); g.lineWidth = 2; g.strokeStyle = '#111216'; g.stroke() }
          else { g.fillStyle = '#111216'; g.fill(); g.lineWidth = 2; g.strokeStyle = col; g.stroke() }
        }
        // the readout of the point under the mouse
        const sel = drag.current ?? hot.current
        if (sel) {
          const pt = points(W).find((x) => x.id === sel)!
          const bell = sel === 'b1' || sel === 'b2' || sel === 'b3' ? bellKey(sel) : null
          const sgn = (v: number): string => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`
          const txt = sel === 'lc' ? `${tr('Low cut')}: ${q.lowCut ? `${q.lowCut} Hz` : tr('off')}`
            : sel === 'hc' ? `${tr('High cut')}: ${q.highCut ? `${q.highCut} Hz` : tr('off')}`
            : sel === 'ls' ? `${tr('Low shelf')} · ${q.lowF} Hz · ${sgn(q.lowG)} dB`
            : sel === 'hs' ? `${tr('High shelf')} · ${q.highF} Hz · ${sgn(q.highG)} dB`
            : `${trf('Band {n}', { n: sel.slice(1) })} · ${q[bell!.f]} Hz · ${sgn(q[bell!.g])} dB · Q ${q[bell!.q].toFixed(1)}`
          g.font = '11px system-ui'
          const tw = g.measureText(txt).width + 16
          const bx = clamp(pt.x + 14, 4, W - tw - 4), by = clamp(pt.y - 32, 4, H - 26)
          g.fillStyle = '#111216'; g.strokeStyle = COLORS[sel]; g.lineWidth = 1
          g.beginPath(); g.roundRect(bx, by, tw, 22, 6); g.fill(); g.stroke()
          g.fillStyle = '#f3e3c0'; g.fillText(txt, bx + 8, by + 15)
        }
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <canvas ref={ref} style={{ width: '100%', height: H, display: 'block', borderRadius: 6, touchAction: 'none', cursor: disabled ? 'default' : hot.current ? 'grab' : 'crosshair' }}
      title={tr('Click the line for a new point · drag a point: frequency and gain · mouse wheel on a point: width · double-click: reset')}
      onPointerMove={(e) => {
        const { x, y, W } = pos(e)
        mouse.current = { x, y }
        if (disabled) return
        if (drag.current) { move(drag.current, x, y, W); return }
        hot.current = nearest(x, y, W)
      }}
      onPointerLeave={() => { mouse.current = null; if (!drag.current) hot.current = null }}
      onPointerDown={(e) => {
        if (disabled || e.button !== 0) return
        const { x, y, W } = pos(e)
        let id = nearest(x, y, W)
        if (!id) { id = freeBell(); if (!id) return }
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = id; hot.current = id
        move(id, x, y, W)
      }}
      onPointerUp={() => { drag.current = null }}
      onDoubleClick={(e) => { if (disabled) return; const { x, y, W } = pos(e); const id = nearest(x, y, W); if (id) reset(id) }} />
  )
}
