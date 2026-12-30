/** The axis with the larger base shear: the one a plan reports when each axis has its own system or period. */
export function governingAxis<A>(byAxis: { x?: A; y?: A }, shear: (axis: A) => number): A {
  const { x, y } = byAxis;
  if (x === undefined || y === undefined) return (x ?? y)!;
  return shear(y) > shear(x) ? y : x;
}
