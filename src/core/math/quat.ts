import type { Vec3 } from './vec3';

export interface Quat {
  w: number;
  x: number;
  y: number;
  z: number;
}

export interface EulerAnglesRad {
  roll: number;  // phi (bank)
  pitch: number; // theta
  yaw: number;   // psi (heading)
}

export function quatIdentity(): Quat {
  return { w: 1, x: 0, y: 0, z: 0 };
}

export function quatNormalize(q: Quat): Quat {
  const norm = Math.hypot(q.w, q.x, q.y, q.z);
  if (norm <= 1e-12) return quatIdentity();
  return { w: q.w / norm, x: q.x / norm, y: q.y / norm, z: q.z / norm };
}

export function quatConjugate(q: Quat): Quat {
  return { w: q.w, x: -q.x, y: -q.y, z: -q.z };
}

export function quatMultiply(a: Quat, b: Quat): Quat {
  return {
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  };
}

export function quatFromAxisAngle(axis: Vec3, angleRad: number): Quat {
  const half = angleRad * 0.5;
  const s = Math.sin(half);
  const norm = Math.hypot(axis.x, axis.y, axis.z) || 1;
  return quatNormalize({
    w: Math.cos(half),
    x: (axis.x / norm) * s,
    y: (axis.y / norm) * s,
    z: (axis.z / norm) * s,
  });
}

/**
 * Aerospace ZYX intrinsic Euler sequence: yaw (psi) -> pitch (theta) -> roll (phi).
 */
export function quatFromEuler(roll: number, pitch: number, yaw: number): Quat {
  const cr = Math.cos(roll * 0.5);
  const sr = Math.sin(roll * 0.5);
  const cp = Math.cos(pitch * 0.5);
  const sp = Math.sin(pitch * 0.5);
  const cy = Math.cos(yaw * 0.5);
  const sy = Math.sin(yaw * 0.5);

  return quatNormalize({
    w: cr * cp * cy + sr * sp * sy,
    x: sr * cp * cy - cr * sp * sy,
    y: cr * sp * cy + sr * cp * sy,
    z: cr * cp * sy - sr * sp * cy,
  });
}

export function quatToEuler(q: Quat): EulerAnglesRad {
  const n = quatNormalize(q);
  const sinrCosp = 2 * (n.w * n.x + n.y * n.z);
  const cosrCosp = 1 - 2 * (n.x * n.x + n.y * n.y);
  const roll = Math.atan2(sinrCosp, cosrCosp);

  const sinp = 2 * (n.w * n.y - n.z * n.x);
  const pitch = Math.abs(sinp) >= 1 ? Math.sign(sinp) * (Math.PI / 2) : Math.asin(sinp);

  const sinyCosp = 2 * (n.w * n.z + n.x * n.y);
  const cosyCosp = 1 - 2 * (n.y * n.y + n.z * n.z);
  const yaw = Math.atan2(sinyCosp, cosyCosp);

  return { roll, pitch, yaw };
}

export function rotateVecByQuat(v: Vec3, q: Quat): Vec3 {
  const n = quatNormalize(q);
  const qv: Quat = { w: 0, x: v.x, y: v.y, z: v.z };
  const res = quatMultiply(quatMultiply(n, qv), quatConjugate(n));
  return { x: res.x, y: res.y, z: res.z };
}
