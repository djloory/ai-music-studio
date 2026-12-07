// Known MIDI controllers: a starting mapping for each, recognised by the port name. Factory settings of the devices;
// if a device was set up differently (another preset in its editor), MIDI Learn in Settings → MIDI fixes any control.
// Keys: "cc:<channel 1-16>:<number>" or "note:<channel>:<number>"; targets: see Target in midi/hardware.ts.

export type Target =
  | { kind: 'transport'; action: 'play' | 'stop' | 'record' | 'loop' | 'metronome' | 'back' | 'forward' }
  | { kind: 'selected'; what: 'volume' | 'pan' | 'mute' | 'solo' | 'send' | 'arm' }
  | { kind: 'plugin'; slot: number }                 // knob n (0-based) of the selected track's first effect / instrument
  | { kind: 'master' }
  | { kind: 'bpm' }
  | { kind: 'select'; dir: 1 | -1 }                  // previous / next track
  | { kind: 'param'; trackId: string; key: string }   // one automation parameter of a track (Ctrl+M, then move a knob)
  | { kind: 'octave'; dir: 1 | -1 }                  // the keyboard one octave lower / higher
  | { kind: 'automation' }                           // show / hide the automation lanes of the selected track

export interface Mapping { key: string; target: Target }
export interface DeviceProfile {
  id: string
  name: string
  match: RegExp
  notes: string                                      // a short note shown in Settings
  mappings: Mapping[]
  launchpad?: 'x' | 'mini3' | 'pro3' | 'mk2' | 'pro2' | 'classic'   // a Launchpad: its grid drives the Studio (see launchpad.ts)
}

const knobs = (ch: number, ccs: number[], first: Target[]): Mapping[] =>
  ccs.map((cc, i) => ({ key: `cc:${ch}:${cc}`, target: first[i] ?? { kind: 'plugin', slot: i - first.length } }))

// what the first knobs do on a device without labels: volume, pan of the selected track, then plugin knobs 1..n
const KNOB_LAYOUT: Target[] = [{ kind: 'selected', what: 'volume' }, { kind: 'selected', what: 'pan' }]

// in order: the first match wins, so the more specific names come first
export const PROFILES: DeviceProfile[] = [
  {
    id: 'mpk-mini-2', name: 'Akai MPK Mini MK2', match: /mpk ?mini ?(mk ?ii|mk ?2)\b/i,
    notes: 'Knobs K1–K8 (CC 1–8): K1 volume, K2 pan, K3–K8 plugin knobs. If your knobs send other numbers, use Learn.',
    mappings: knobs(1, [1, 2, 3, 4, 5, 6, 7, 8], KNOB_LAYOUT),
  },
  {
    id: 'mpk-mini-3', name: 'Akai MPK Mini (MK3, Play, Plus)', match: /mpk ?mini/i,
    notes: 'Keys and pads play the selected track. Knobs K1–K8 (CC 70–77): K1 volume, K2 pan of the selected track, K3–K8 the first knobs of its effect or instrument.',
    mappings: knobs(1, [70, 71, 72, 73, 74, 75, 76, 77], KNOB_LAYOUT),
  },
  {
    id: 'minilab-3', name: 'Arturia MiniLab 3', match: /minilab ?3/i,
    notes: 'Knobs 1–8 (CC 74, 71, 76, 77, 93, 18, 19, 16) and faders 1–4 (CC 82, 83, 85, 17). Use Learn if your preset differs.',
    mappings: [...knobs(1, [74, 71, 76, 77, 93, 18, 19, 16], KNOB_LAYOUT), { key: 'cc:1:82', target: { kind: 'master' } }],
  },
  {
    id: 'minilab-2', name: 'Arturia MiniLab MK II', match: /minilab/i,
    notes: 'Upper knobs 1–8: volume, pan, then plugin knobs. Use Learn if your preset differs.',
    mappings: knobs(1, [112, 74, 71, 76, 77, 93, 73, 75], KNOB_LAYOUT),
  },
  {
    id: 'keystep', name: 'Arturia KeyStep / KeyStep 37', match: /keystep/i,
    notes: 'Keys play the selected track (no knobs to map; KeyStep 37 knobs: use Learn).',
    mappings: [],
  },
  {
    id: 'launchkey-mini-3', name: 'Novation Launchkey Mini', match: /launchkey ?mini/i,
    notes: 'Keys and pads play the selected track. Knobs 1–8 (CC 21–28): volume, pan, then plugin knobs.',
    mappings: knobs(1, [21, 22, 23, 24, 25, 26, 27, 28], KNOB_LAYOUT),
  },
  {
    id: 'launchkey', name: 'Novation Launchkey', match: /launchkey/i,
    notes: 'Keys play the selected track. Knobs 1–8 (CC 21–28): volume, pan, plugin knobs. Transport buttons: use Learn.',
    mappings: knobs(1, [21, 22, 23, 24, 25, 26, 27, 28], KNOB_LAYOUT),
  },
  // Launchpads: on Windows their ports are named LPX MIDI, LPMiniMK3 MIDI, LPProMK3 MIDI (the DAW ports are skipped)
  { id: 'launchpad-x', name: 'Novation Launchpad X', match: /launchpad ?x\b|\blpx\b/i, launchpad: 'x', notes: 'The grid controls the Studio (see below).', mappings: [] },
  { id: 'launchpad-mini-3', name: 'Novation Launchpad Mini MK3', match: /launchpad ?mini ?mk ?3|lp ?mini ?mk ?3/i, launchpad: 'mini3', notes: 'The grid controls the Studio (see below).', mappings: [] },
  { id: 'launchpad-pro-3', name: 'Novation Launchpad Pro MK3', match: /launchpad ?pro ?mk ?3|lp ?pro ?mk ?3/i, launchpad: 'pro3', notes: 'The grid controls the Studio (see below).', mappings: [] },
  { id: 'launchpad-pro-2', name: 'Novation Launchpad Pro (MK2)', match: /launchpad ?pro/i, launchpad: 'pro2', notes: 'The grid controls the Studio (see below).', mappings: [] },
  { id: 'launchpad-mk2', name: 'Novation Launchpad MK2', match: /launchpad ?mk ?2/i, launchpad: 'mk2', notes: 'The grid controls the Studio (see below).', mappings: [] },
  { id: 'launchpad-classic', name: 'Novation Launchpad (original, S, Mini MK1/MK2)', match: /launchpad/i, launchpad: 'classic', notes: 'The grid controls the Studio (see below).', mappings: [] },
]

/** the profile for a port name (the most specific match: MK2 before the general MPK Mini) */
export function profileFor(portName: string): DeviceProfile | null {
  return PROFILES.find((p) => p.match.test(portName)) ?? null
}

/** "cc:1:70" for a MIDI message (null: not a control); note-on of a pad counts too */
export function keyOf(status: number, d1: number): string | null {
  const ch = (status & 0x0f) + 1
  const kind = status & 0xf0
  if (kind === 0xb0) return `cc:${ch}:${d1}`
  if (kind === 0x90 || kind === 0x80) return `note:${ch}:${d1}`
  return null
}

/** transport buttons that are no note or CC: MIDI Machine Control (SysEx), start / continue / stop, program change ("mmc:6" = record) */
export function specialKey(data: ArrayLike<number>): string | null {
  const [status = 0, d1 = 0] = Array.from(data as ArrayLike<number>)
  if (status === 0xfa) return 'sys:start'
  if (status === 0xfb) return 'sys:continue'
  if (status === 0xfc) return 'sys:stop'
  if (status === 0xf0 && data.length >= 5 && d1 === 0x7f && data[3] === 0x06) return `mmc:${data[4]}`   // F0 7F <device> 06 <command> F7
  if ((status & 0xf0) === 0xc0) return `pc:${(status & 0x0f) + 1}:${d1}`
  return null
}

const MMC_NAME: Record<string, string> = { '1': 'Stop', '2': 'Play', '3': 'Deferred play', '4': 'Fast forward', '5': 'Rewind', '6': 'Record', '7': 'Record exit', '9': 'Pause' }
export function keyLabel(key: string): string {
  const [k, ch, n] = key.split(':')
  if (k === 'mmc') return `MMC ${MMC_NAME[ch] ?? ch}`
  if (k === 'sys') return `MIDI ${ch}`
  if (k === 'pc') return `Program ${n} · ch ${ch}`
  return k === 'cc' ? `CC ${n} · ch ${ch}` : `Note ${n} · ch ${ch}`
}
