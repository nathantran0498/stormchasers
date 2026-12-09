// Retain the last horizontal orientation near vertical movement.
// Aim stays exact in the simulation, while artwork avoids alternating mirrors.
export function resolveSpriteFacing(angle, previous = 1) {
  const horizontal = Math.cos(angle);
  if (horizontal > 0.2) return 1;
  if (horizontal < -0.2) return -1;
  return previous;
}
