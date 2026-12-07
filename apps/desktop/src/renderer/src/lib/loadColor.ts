/** colour of a load ring: green while there is room, yellow, then orange and red near the limit */
export function loadColor(percent: number): string {
  if (!Number.isFinite(percent) || percent < 0) return 'var(--text-muted)'
  if (percent < 60) return 'var(--green)'
  if (percent < 80) return 'var(--yellow)'
  if (percent < 92) return 'var(--orange)'
  return 'var(--red)'
}

/** used / total as a percentage (0 when the total is unknown) */
export function usedPercent(used: number | null | undefined, total: number | null | undefined): number | null {
  if (used === null || used === undefined || !total || total <= 0) return null
  return Math.max(0, Math.min(100, (used / total) * 100))
}

/** brand colour of a graphics card or processor (idea of a user, #264): NVIDIA green, AMD red, Intel blue; null when unknown */
export function brandColor(name: string | null | undefined): string | null {
  const n = (name ?? '').toLowerCase()
  if (/nvidia|geforce|rtx|gtx|quadro/.test(n)) return '#76b900'
  if (/amd|radeon|ryzen|epyc|threadripper/.test(n)) return '#ed1c24'
  if (/intel|\barc\b|core\(tm\)|core i\d|xeon|iris/.test(n)) return '#0071c5'
  return null
}

/** colour of a bar for a brand part: dull while it is idle, bright when it works, the warning colours near the limit */
export function brandBar(name: string | null | undefined, percent: number): { color: string; opacity: number } {
  const brand = brandColor(name)
  if (!brand || percent >= 92) return { color: loadColor(percent), opacity: 1 }
  return { color: brand, opacity: percent < 8 ? 0.4 : 1 }
}

/** short name of a processor for the status bar: "Intel(R) Core(TM) i7-12700 CPU @ 2.10GHz" -> "Intel i7-12700" */
export function shortCpuName(name: string | null | undefined): string {
  return (name ?? '').replace(/\((R|TM)\)/gi, '').replace(/\s+\d+-Core\b/i, '').replace(/\s+Processor\b.*$/i, '').replace(/\s+CPU\b.*$/i, '')
    .replace(/\s+@.*$/, '').replace(/\bCore\b\s*/i, '').replace(/\s+/g, ' ').trim()
}

/** short name of a graphics card with its memory: "NVIDIA T400 4GB" */
export function shortGpuName(name: string | null | undefined, vramGb: number | null | undefined): string {
  const n = (name ?? '').replace(/\((R|TM)\)/gi, '').replace(/\s+/g, ' ').trim()
  if (!n) return ''
  return vramGb && vramGb > 0 ? `${n} ${Math.round(vramGb)}GB` : n
}
