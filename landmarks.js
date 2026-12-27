// The big thing each set map is known by, and the small things along its roads that go with it. Same
// units as models.js; the front of everything is +z, towards the camera.
import { THREE, box, cyl, lumpy, solid } from './models.js'

const TAU = Math.PI * 2
const cone = (r, h, n, x = 0, y = 0, z = 0) => new THREE.ConeGeometry(r, h, n).translate(x, y, z)
const ball = (r, x, y, z, d = 1) => new THREE.IcosahedronGeometry(r, d).translate(x, y, z)
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i, (i / n) * TAU))
/** A straight round bar between two points. */
const bar = (r, a, b, n = 6) => {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), d = q.clone().sub(p)
  return new THREE.CylinderGeometry(r, r, d.length(), n).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())).translate(...p.add(q).multiplyScalar(0.5).toArray())
}
const ring = (R, r, n, x, y, z) => new THREE.TorusGeometry(R, r, 5, n).translate(x, y, z)
/** A roof with two slopes: ridge along x. */
const roof = (w, h, d, x, y, z) => {
  const s = new THREE.Shape([[-d / 2, 0], [d / 2, 0], [0, h]].map(([a, b]) => new THREE.Vector2(a, b)))
  return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2).translate(x, y, z)
}
const rock = (r, x, z, squash = 0.7) => lumpy(r, 1, 0.3).scale(1, squash, 1).translate(x, r * squash * 0.35, z)
const log = (len, r, x, y, z, turn = 0) => [[cyl(r, r, len, 8).rotateZ(Math.PI / 2).rotateY(turn).translate(x, y, z), '#8a5636'], ...[-1, 1].map((s) => [cyl(r * 0.86, r * 0.86, 2, 8).rotateZ(Math.PI / 2).translate((s * len) / 2, 0, 0).rotateY(turn).translate(x, y, z), '#e3b57c'])]
const flag = (x, y, z, c, h = 34) => [[cyl(1.4, 1.4, h, 4, x, y + h / 2, z), '#f3ede2'], [box(20, 11, 1.5, x + 11, y + h - 6, z), c]]
/** Flat ground under a landmark: [colour, how wide, how deep, height, x, z]. */
const lake = (a, b, c = '#4c9cc4', shore = '#e0b271', x = 0, z = 0) => [[shore, a + 24, b + 24, 0.9, x, z], ['#d9eef0', a + 5, b + 5, 1.2, x, z], [c, a, b, 1.5, x, z]]

export const LANDMARKS = {
  /** Balloons getting ready to go up. */
  balloons: () => {
    const parts = []
    const balloon = (x, y, z, R, a, b) => {
      const n = 12, rows = 9
      for (let i = 0; i < n; i++) {
        const g = new THREE.SphereGeometry(R, 2, rows, (i / n) * TAU, TAU / n), p = g.attributes.position
        for (let k = 0; k < p.count; k++) if (p.getY(k) < 0) {
          const t = -p.getY(k) / R
          p.setXYZ(k, p.getX(k) * (1 - t * t * 0.12) + 0, p.getY(k) * 1.32, p.getZ(k) * (1 - t * t * 0.12))
        }
        parts.push([g.translate(x, y, z), [a, a, b][i % 3]])
      }
      const foot = y - R * 1.3
      parts.push([cyl(R * 0.2, R * 0.16, 10, 8, x, foot, z), b])
      for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.push([bar(1.2, [x + i * 12, foot - 34, z + j * 12], [x + i * R * 0.16, foot, z + j * R * 0.16], 4), '#4a3a55'], [bar(0.9, [x + i * 12, foot - 40, z + j * 12], [x + i * 60, 0, z + j * 50], 3), '#f3ede2'])
      parts.push([box(30, 24, 30, x, foot - 44, z), '#a8703c'], [box(33, 5, 33, x, foot - 32, z), '#d79a55'])
    }
    balloon(-58, 172, -20, 74, '#e4574a', '#f7efe2')
    balloon(94, 132, 44, 52, '#3f8fd0', '#f2b33d')
    // One still lying down, filling.
    parts.push([lumpy(56, 2, 0.06).scale(1.3, 0.55, 0.9).translate(-70, 22, 92), '#f2b33d'], [lumpy(57, 2, 0.06).scale(0.42, 0.56, 0.92).translate(-70, 22, 92), '#8d5bb8'], [box(26, 22, 26, 22, 12, 100), '#a8703c'])
    return { parts, ground: [['#8fb45a', 172, 140, 0.8, 0, 20]] }
  },
  /** A sandcastle as big as a house, with its bucket and spade. */
  castle: () => {
    const s = '#e9b96a', d = '#d79f52', parts = []
    const tower = (x, z, r, h, c) => {
      parts.push([cyl(r, r * 1.14, h, 10, x, h / 2, z), s], [cyl(r * 1.16, r * 1.02, 12, 10, x, h + 5, z), d])
      range(6, (_, a) => parts.push([box(r * 0.42, 11, r * 0.42, x + Math.cos(a) * r * 0.95, h + 16, z + Math.sin(a) * r * 0.95), s]))
      if (c) parts.push(...flag(x, h + 8, z, c, 44))
      parts.push([box(r * 0.34, 18, 3, x, h * 0.6, z + r * 1.05), '#9a6a3c'])
    }
    parts.push([cyl(118, 142, 14, 18, -10, 7, 0), d])
    for (const [x, z, w, dd] of [[-10, -58, 150, 20], [-10, 62, 150, 20], [-88, 0, 20, 120], [68, 0, 20, 120]]) {
      parts.push([box(w, 46, dd, x, 34, z), s])
      const n = Math.round(Math.max(w, dd) / 24)
      for (let i = 0; i < n; i++) parts.push([box(12, 10, 12, x + (w > dd ? (i - (n - 1) / 2) * 24 : 0), 61, z + (w > dd ? 0 : (i - (n - 1) / 2) * 24)), s])
    }
    parts.push([box(34, 36, 6, -10, 28, 71), '#8a5a34'], [cyl(17, 17, 6, 12).rotateX(Math.PI / 2).translate(-10, 46, 71), '#8a5a34'])
    tower(-88, -58, 24, 74, '#ef6f5a'); tower(68, -58, 24, 74, '#35b3a6'); tower(-88, 62, 23, 60); tower(68, 62, 23, 60)
    tower(-10, -6, 38, 104, '#f2b33d')
    parts.push([cone(15, 34, 8, -10, 128, -6), d])
    parts.push([cyl(40, 28, 56, 14, 136, 29, 62), '#e4574a'], [cyl(43, 43, 7, 14, 136, 56, 62), '#f7efe2'], [cyl(35, 35, 3, 14, 136, 60, 62), '#c98a45'])
    parts.push([bar(5, [116, 8, 118], [166, 74, 6], 7), '#3f8fd0'], [box(34, 5, 44).rotateX(0.3).rotateY(-0.42).translate(106, 7, 134), '#3f8fd0'])
    return { parts, ground: [['#eebd74', 188, 164, 0.9, 6, 10], ['#f4cd8c', 158, 134, 1.2, 0, 8]] }
  },
  /** A stump as wide as a road, with the axe still in it. */
  axe: () => {
    const parts = [[cyl(92, 112, 66, 14, 0, 33, 0), '#7a4a30'], [cyl(95, 95, 5, 14, 0, 66, 0), '#5f3826'], [cyl(86, 86, 6, 14, 0, 67.5, 0), '#e3b57c'], [cyl(62, 62, 6.6, 14, 3, 67.6, 0), '#d29c60'], [cyl(56, 56, 7.2, 14, 3, 67.7, 0), '#e9c08a'], [cyl(30, 30, 7.8, 12, 5, 67.8, -2), '#d29c60'], [cyl(24, 24, 8.4, 12, 5, 67.9, -2), '#e9c08a']]
    range(7, (_, a) => parts.push([cone(30, 82, 5).rotateZ(-Math.PI / 2).scale(1, 0.75, 1).translate(112, 12, 0).rotateY(a + 0.3), '#6a4030']))
    range(18, (_, a) => parts.push([box(5, 56, 9, 101, 32, 0).rotateY(a), '#5f3826']))
    const a = []
    a.push([box(16, 208, 13, 0, 112, 0), '#d69a56'], [box(19, 40, 16, 0, 200, 0), '#3f8fd0'], [box(18, 34, 22, 0, 18, 0), '#8d95a8'])
    const head = new THREE.Shape([[-20, 16], [-20, -14], [26, -14], [74, -40], [84, 2], [74, 44], [26, 17]].map(([x, y]) => new THREE.Vector2(x, y))), edge = new THREE.Shape([[66, -36], [75, -41], [92, 2], [75, 46], [66, 40], [74, 2]].map(([x, y]) => new THREE.Vector2(x, y)))
    a.push([new THREE.ExtrudeGeometry(head, { depth: 20, bevelEnabled: false }).translate(0, 18, -10), '#d9402f'], [new THREE.ExtrudeGeometry(edge, { depth: 14, bevelEnabled: false }).translate(0, 18, -7), '#e8eef5'])
    for (const [g, c] of a) parts.push([g.rotateZ(-Math.PI / 2 + 0.72).translate(-26, 112, 0), c])
    for (const [x, z, t] of [[-118, 98, 0.5], [118, 94, -0.4], [96, 124, 0.2]]) parts.push([box(56, 9, 24).rotateZ(0.12).rotateY(t).translate(x, 8, z), '#e3b57c'])
    return { parts, ground: [['#a8693c', 176, 158, 0.7, 0, 14], ['#d2a066', 142, 124, 1, 0, 14]] }
  },
  /** A lighthouse on its rock, with the surf round it. */
  lighthouse: () => {
    const parts = [], glow = []
    for (const [x, z, r] of [[0, 0, 82], [-62, 30, 48], [62, 22, 52], [-30, 62, 38], [38, 64, 34], [-104, 8, 24], [112, 60, 22], [-92, 78, 17]]) parts.push([rock(r, x, z, 0.62), '#7f7a90'])
    parts.push([cyl(54, 62, 16, 12, 0, 54, -4), '#a49db0'])
    const r = (y) => 36 - y * 0.115
    for (let i = 0; i < 6; i++) parts.push([cyl(r(i * 23 + 23), r(i * 23), 23, 14, 0, 72 + i * 23, -4), i % 2 ? '#f7efe2' : '#d9483b'])
    parts.push([cyl(31, 27, 8, 14, 0, 203, -4), '#3a3350'], [cyl(14, 14, 24, 8, 0, 219, -4), '#ffe9a8'], [cone(24, 24, 10, 0, 243, -4), '#d9483b'], [ball(5, 0, 257, -4, 0), '#f2b33d'])
    range(10, (_, a) => parts.push([box(2, 12, 2, Math.cos(a) * 29, 212, -4 + Math.sin(a) * 29), '#f7efe2']))
    glow.push([cyl(15, 15, 20, 8, 0, 219, -4), '#fff0b0'])
    parts.push([box(18, 28, 5, 0, 76, 33), '#3a3350'], [box(9, 13, 4, 0, 122, 28), '#33405e'], [box(9, 13, 4, 0, 164, 23), '#33405e'])
    parts.push([box(58, 36, 40, 66, 58, -8), '#f7efe2'], [roof(66, 26, 50, 66, 75, -8), '#d9483b'], [box(12, 20, 3, 58, 52, 13), '#5b8fb8'], [box(12, 12, 3, 78, 60, 13), '#33405e'])
    parts.push([lumpy(16, 1, 0).scale(1.8, 0.6, 0.85).rotateY(0.4).translate(-122, 5, 60), '#3f8fd0'])
    return { parts, glow, ground: [...lake(176, 132, '#3f97b8', '#d9b07a', 0, 16), ['#d9eef0', 128, 92, 1.7, 0, 22]] }
  },
  /** A steam train crossing a timber bridge. */
  train: () => {
    const parts = [], Y = 78
    parts.push([box(372, 6, 38, 0, Y, 0), '#6d4736'], [box(372, 4, 3, 0, Y + 5, -9), '#c3cddb'], [box(372, 4, 3, 0, Y + 5, 9), '#c3cddb'])
    for (let i = 0; i < 25; i++) parts.push([box(6, 4, 46, -180 + i * 15, Y + 2, 0), '#8a5a3c'])
    for (let i = 0; i < 8; i++) {
      const x = -161 + i * 46
      for (const z of [-15, 15]) parts.push([bar(4, [x, 0, z * 2], [x, Y, z]), '#a8703c'])
      for (const y of [22, 50]) parts.push([box(5, 5, 60 - y * 0.4, x, y, 0), '#8a5a3c'])
      if (i < 7) for (const s of [-1, 1]) parts.push([bar(2.6, [x, s > 0 ? 6 : Y - 6, 28 - (s > 0 ? 2 : 12)], [x + 46, s > 0 ? Y - 6 : 6, 28 - (s > 0 ? 12 : 2)], 4), '#93613a'])
    }
    const y = Y + 8, W = (x, r, c = '#2a2338') => [-14, 14].map((z) => [cyl(r, r, 5, 10).rotateX(Math.PI / 2).translate(x, y + r, z), c])
    // Engine.
    parts.push([cyl(17, 17, 66, 12).rotateZ(Math.PI / 2).translate(116, y + 28, 0), '#2f5f4a'], [cyl(18, 18, 6, 12).rotateZ(Math.PI / 2).translate(150, y + 28, 0), '#2a2338'], [ball(7, 155, y + 30, 0), '#ffe08a'], [box(44, 48, 38, 66, y + 34, 0), '#d9483b'], [box(52, 5, 46, 66, y + 60, 0), '#2a2338'], [box(24, 18, 40, 66, y + 42, 0), '#ffd98a'], [cyl(9, 6, 28, 9, 134, y + 56, 0), '#2a2338'], [cyl(8, 8, 12, 8, 108, y + 48, 0), '#f2b33d'], [box(16, 14, 38, 158, y + 8, 0), '#d9483b'], ...[62, 88, 112, 138].flatMap((x, i) => W(x, i < 2 ? 12 : 9, '#d9483b')))
    // Cars: logs, then two carriages.
    parts.push([box(62, 8, 34, 2, y + 14, 0), '#4a3a55'], ...log(56, 9, 2, y + 27, -8), ...log(56, 9, 2, y + 27, 9), ...log(56, 9, 2, y + 41, 0), ...W(-18, 8), ...W(22, 8))
    for (const [x, c] of [[-70, '#3f8fd0'], [-142, '#f2b33d']]) parts.push([box(64, 34, 36, x, y + 28, 0), c], [box(68, 6, 40, x, y + 47, 0), '#f3ede2'], ...[-20, 0, 20].map((a) => [box(12, 14, 38, x + a, y + 32, 0), '#33405e']), ...W(x - 20, 8), ...W(x + 20, 8))
    for (const [x, h, r] of [[128, 86, 11], [114, 102, 15], [94, 116, 19], [68, 126, 15]]) parts.push([lumpy(r, 1, 0.12).translate(x, y + h, -4), '#f3eef4'])
    for (const [x, z, r] of [[-178, 6, 40], [180, 4, 42], [-140, 62, 18], [128, 66, 20]]) parts.push([rock(r, x, z, r > 30 ? 1.7 : 0.7), '#7f7990'])
    return { parts, ground: lake(148, 72, '#4c9cc4', '#8a5a34', 0, 16), size: 0.84 }
  },
  /** A pagoda, lit up from inside. */
  pagoda: () => {
    const parts = [[cyl(104, 112, 12, 8, 0, 6, 0), '#a89fb8'], [cyl(88, 92, 12, 8, 0, 16, 0), '#c4bccf'], [box(44, 8, 46, 0, 8, 104), '#c4bccf'], [box(44, 14, 26, 0, 9, 92), '#a89fb8']], glow = []
    for (let i = 0; i < 4; i++) {
      const r = 66 - i * 13, y = 22 + i * 50
      parts.push([cyl(r, r, 36, 8, 0, y + 18, 0).rotateY(Math.PI / 8), '#e0483a'])
      range(8, (_, a) => {
        const t = a, q = r * 0.93
        parts.push([cyl(3.4, 3.4, 36, 5, Math.cos(t + Math.PI / 8) * r, y + 18, Math.sin(t + Math.PI / 8) * r), '#f2b33d'])
        glow.push([box(r * 0.5, 27, 3, 0, y + 17, q).rotateY(t), '#ffcf70'])
      })
      parts.push([new THREE.CylinderGeometry(r * 0.66, r * 1.34, 17, 8).rotateY(Math.PI / 8).translate(0, y + 45, 0), '#3fa08e'], [new THREE.CylinderGeometry(r * 1.36, r * 1.3, 4, 8).rotateY(Math.PI / 8).translate(0, y + 35, 0), '#f2b33d'])
      range(8, (_, a) => {
        const x = Math.cos(a + Math.PI / 8) * r * 1.34, z = Math.sin(a + Math.PI / 8) * r * 1.34
        parts.push([cone(5, 15, 4, x, y + 43, z), '#f2b33d'])
        if (z > -20) glow.push([ball(6.5, x, y + 25, z, 1), '#ff9a4a'])
      })
    }
    parts.push([cone(18, 26, 8, 0, 232, 0), '#3fa08e'], [cyl(2.5, 2.5, 34, 5, 0, 254, 0), '#f2b33d'], [ball(7, 0, 250, 0), '#f2b33d'])
    for (const s of [-1, 1]) {
      parts.push([cyl(5, 7, 34, 6, s * 48, 17, 128), '#a89fb8'], [cone(18, 12, 4, s * 48, 52, 128), '#a89fb8'])
      glow.push([box(17, 15, 17, s * 48, 40, 128), '#ffcf70'])
    }
    return { parts, glow, ground: [['#7a6f94', 150, 138, 0.8, 0, 18], ['#8f84a8', 128, 118, 1.1, 0, 18]] }
  },
}

/** Small things that stand by the road, a few kinds to a map. Each: { r, h, parts, glow }. */
export const TRIMMINGS = {
  picnic: () => ['#d9483b', '#3f8fd0', '#f2b33d'].map((c) => {
    const parts = [[box(56, 1.6, 44, 0, 1.6, 0), '#f7efe2']]
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) parts.push([box(11.2, 2, 11, (i - 2) * 11.2, 2, (j - 1.5) * 11), c])
    parts.push([box(18, 11, 12, -12, 8, -6), '#b9793f'], [box(20, 2.5, 14, -12, 14, -6), '#d79a55'], [ball(4, 10, 6, 6, 0), '#58a64e'], [cyl(7, 7, 1.4, 8, 14, 3.4, -9), '#ffffff'])
    parts.push([bar(.65, [12, 0, 8], [12, 51, 8]), '#f8eab4'], [ball(11, 12, 55, 8), c])
    return { r: 32, h: 67, parts }
  }),
  palm: () => ['#ef6f5a', '#35b3a6', '#f2b33d'].map((c) => {
    const parts = [[cyl(1.6, 1.6, 46, 5, 0, 23, 0), '#f7efe2'], [box(18, 2, 40, 28, 2, 6), c], [box(18, 2.4, 9, 28, 2, -4), '#f7efe2']]
    range(8, (i, a) => parts.push([new THREE.ConeGeometry(30, 14, 2, 1, false, a, TAU / 8).translate(0, 48, 0), i % 2 ? '#f7efe2' : c]))
    return { r: 36, h: 54, parts }
  }),
  timber: () => [3, 2, 4].map((n) => {
    const parts = []
    for (let r = 0; r < n; r++) for (let i = 0; i < n - r; i++) parts.push(...log(66, 9, 0, 9 + r * 16, (i - (n - r - 1) / 2) * 18.5))
    return { r: 36, h: n * 16, parts }
  }),
  driftwood: () => [
    { r: 34, h: 24, parts: [[lumpy(17, 1, 0).scale(1.9, 0.62, 0.9).rotateZ(0.18).translate(0, 9, 0), '#d9483b'], [box(40, 3, 17).rotateZ(0.18).translate(0, 18, 0), '#7a543f'], [box(6, 3, 24, -4, 19, 0), '#f7efe2']] },
    { r: 22, h: 34, parts: [[cyl(10, 14, 14, 9, 0, 8, 0), '#d9483b'], [cyl(5, 10, 14, 9, 0, 21, 0), '#f7efe2'], [ball(4.5, 0, 31, 0, 0), '#ffd98a']] },
    { r: 34, h: 16, parts: [[bar(6, [-32, 6, 4], [30, 9, -4], 6), '#b7a798'], [bar(3.4, [2, 8, 0], [20, 17, 20], 5), '#c6b8a8'], [bar(2.8, [-10, 7, 0], [-22, 16, -16], 5), '#a89888']] }
  ],
  pinewood: () => [
    { r: 28, h: 30, parts: [[rock(22, 0, 0, 1), '#8c869c'], [rock(12, 18, 10, 0.9), '#7f7990']] },
    { r: 34, h: 38, parts: [[roof(44, 36, 46, 0, 0, 0), '#e08a3c'], [box(3, 28, 16, 22, 12, 0), '#3a2338']], glow: [] },
    { r: 24, h: 24, parts: [...range(8, (_, a) => [rock(5, Math.cos(a) * 15, Math.sin(a) * 15), '#8c869c']), [bar(3, [-9, 4, -5], [9, 6, 5]), '#6d4736'], [bar(3, [-9, 4, 6], [9, 6, -5]), '#6d4736']], glow: [[cone(8, 22, 5, 0, 15, 0), '#ff9a3c'], [cone(4.5, 14, 5, 1, 12, 3), '#ffe08a']] }
  ],
  lantern: () => ['#ff8a4a', '#ffc860', '#ff7a90'].map((c) => ({ r: 18, h: 72, parts: [[cyl(2.4, 3.2, 70, 6, 0, 35, 0), '#4a3a55'], [box(26, 3, 3, 10, 68, 0), '#4a3a55'], [cyl(7, 7, 2.4, 8, 20, 62, 0), '#4a3a55'], [cyl(6, 6, 2.4, 8, 20, 39, 0), '#4a3a55']], glow: [[lumpy(12, 1, 0).translate(20, 50.5, 0), c]] }))
}

/** A landmark ready to be put down: { body, light, ground }. */
export const landmark = (name) => bake(LANDMARKS[name]())
export const trimmings = (id) => (TRIMMINGS[id]?.() ?? []).map(bake)
const bake = ({ parts, glow = [], size = 1, ...rest }) => ({ ...rest, ground: rest.ground?.map(([c, a, b, y, x, z]) => [c, a * size, b * size, y, x * size, z * size]), body: solid(parts.map(sized(size))), light: glow.length ? solid(glow.map(sized(size)), true) : null })
const sized = (k) => ([g, c]) => [k === 1 ? g : g.scale(k, k, k), c]
