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
