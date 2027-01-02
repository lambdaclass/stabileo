/** A square section's side round a column, run out to an edge `far` from its far side, under even soil q, kPa, with the column's force N in its middle. */
export function outToAnEdge(N: number, q: number, side: number, far: number, d: number): { bo: number; vu: number } {
  const bo = side + 2 * far, soil = q * side * far, V = N - soil, centroid = far ** 2 / bo;
  const M = N * (side / 2 - centroid) - soil * (far / 2 - centroid);
  const Jc = 2 * ((d * far ** 3) / 12 + (far * d ** 3) / 12 + d * far * (far / 2 - centroid) ** 2) + side * d * centroid ** 2;
  const share = 1 - 1 / (1 + (2 / 3) * Math.sqrt(far / side));
  return { bo, vu: Math.max(...[0, far].map((y) => Math.abs(V / (bo * d) + (share * M * (y - centroid)) / Jc))) / 1000 };
}
