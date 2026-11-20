// The source has a fused body. These pivots and bind weights follow the
// three pairs of femora and tibiae in that mesh's original coordinate system.
export const hips = [
  [0.13, -0.1, -0.06],
  [0.13, -0.1, 0.14],
  [0.13, -0.1, 0.24],
];
export const knees = [
  [0.35, 0.18, -0.23],
  [0.37, 0.2, 0.035],
  [0.34, 0.16, 0.33],
];

function ramp(low: number, high: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

type Positions = {
  count: number;
  getX(i: number): number;
  getY(i: number): number;
  getZ(i: number): number;
};

export function computeLegBindings(pos: Positions) {
  const weights = new Uint8Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const sx = pos.getX(i),
      x = Math.abs(sx),
      y = pos.getY(i),
      z = pos.getZ(i);
    const shin = ramp(0.1, 0.79, -y);
    // The rear pair trails backwards. One tuft on the middle tarsus does too.
    const pair = z < -0.085 - 0.4 * shin ? 0 : z < 0.18 + 0.04 * shin ? 1 : 2;
    const hip =
      ramp(0.155, 0.235, x) *
      (1 - ramp(0.21, 0.295, y)) *
      (1 - ramp(0.48, 0.6, z) * (1 - shin));
    const knee =
      ramp(knees[pair][0] - 0.035, knees[pair][0] + 0.035, x) *
      (1 - ramp(knees[pair][1] - 0.12, knees[pair][1], y));
    weights[i * 3] = (sx < 0 ? 0 : 3) + pair;
    weights[i * 3 + 1] = Math.round(255 * hip);
    weights[i * 3 + 2] = Math.round(255 * knee);
  }
  return weights;
}
