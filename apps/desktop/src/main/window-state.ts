// Size and place of the main window: remembered when the app is closed. Pure functions (no Electron): they are tested.
// No saved state = the first start after installing: the window opens maximised.

export interface Rect { x: number; y: number; width: number; height: number }
export interface WindowState extends Rect { maximized: boolean }

/** The saved state from the file text, or null when it is missing or not usable. */
export function parseWindowState(text: string | null): WindowState | null {
  if (!text) return null
  try {
    const o = JSON.parse(text) as Partial<WindowState>
    const n = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
    if (!n(o.x) || !n(o.y) || !n(o.width) || !n(o.height) || o.width < 200 || o.height < 200) return null
    return { x: Math.round(o.x), y: Math.round(o.y), width: Math.round(o.width), height: Math.round(o.height), maximized: o.maximized === true }
  } catch { return null }
}

/** True when enough of the window (at least 100 x 60 px) lies on one of the screens, so it is not out of sight
 *  after a screen was unplugged or the resolution was changed. */
export function isOnScreen(r: Rect, workAreas: Rect[]): boolean {
  return workAreas.some((a) => {
    const w = Math.min(r.x + r.width, a.x + a.width) - Math.max(r.x, a.x)
    const h = Math.min(r.y + r.height, a.y + a.height) - Math.max(r.y, a.y)
    return w >= 100 && h >= 60
  })
}

/** What to open: the saved size and place (maximised again when it was), or null = open maximised (first start,
 *  or the saved place is no longer on a screen: then the default size is used and maximised, too). */
export function pickWindowState(saved: WindowState | null, workAreas: Rect[]): { bounds: Rect | null; maximized: boolean } {
  if (!saved) return { bounds: null, maximized: true }
  if (!isOnScreen(saved, workAreas)) return { bounds: null, maximized: true }
  return { bounds: { x: saved.x, y: saved.y, width: saved.width, height: saved.height }, maximized: saved.maximized }
}
