/** Minimal 3x3 rotation helpers for the skeleton preview and bounds math. */

export type Mat3 = [number, number, number, number, number, number, number, number, number];

export const IDENTITY: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

export function mul(a: Mat3, b: Mat3): Mat3 {
  const o = new Array(9) as Mat3;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
    }
  }
  return o;
}

export function apply(m: Mat3, v: [number, number, number]): [number, number, number] {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ];
}

const DEG = Math.PI / 180;

export function rotX(deg: number): Mat3 {
  const c = Math.cos(deg * DEG);
  const s = Math.sin(deg * DEG);
  return [1, 0, 0, 0, c, -s, 0, s, c];
}

export function rotY(deg: number): Mat3 {
  const c = Math.cos(deg * DEG);
  const s = Math.sin(deg * DEG);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
}

export function rotZ(deg: number): Mat3 {
  const c = Math.cos(deg * DEG);
  const s = Math.sin(deg * DEG);
  return [c, -s, 0, s, c, 0, 0, 0, 1];
}

/** Compose a BVH node's local rotation in the node's own CHANNELS order. */
export function localRotation(channels: string[], vals: (axis: 'X' | 'Y' | 'Z') => number): Mat3 {
  let m: Mat3 = IDENTITY;
  for (const ch of channels) {
    const axis = ch[0] as 'X' | 'Y' | 'Z';
    if (!ch.endsWith('rotation')) continue;
    const r = axis === 'X' ? rotX(vals('X')) : axis === 'Y' ? rotY(vals('Y')) : rotZ(vals('Z'));
    m = mul(m, r);
  }
  return m;
}
