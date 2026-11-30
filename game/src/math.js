// 4 x 4 matrices, column-major, the way WebGL wants them. Only what the renderer needs.
export function identity(out) {
  out.fill(0);
  out[0] = 1;
  out[5] = 1;
  out[10] = 1;
  out[15] = 1;
  return out;
}

export function perspective(out, fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

export function lookAt(out, eye, forward, up) {
  const z = normalize([-forward[0], -forward[1], -forward[2]]);
  const x = normalize(cross(up, z));
  const y = cross(z, x);
  out[0] = x[0];
  out[1] = y[0];
  out[2] = z[0];
  out[3] = 0;
  out[4] = x[1];
  out[5] = y[1];
  out[6] = z[1];
  out[7] = 0;
  out[8] = x[2];
  out[9] = y[2];
  out[10] = z[2];
  out[11] = 0;
  out[12] = -dot(x, eye);
  out[13] = -dot(y, eye);
  out[14] = -dot(z, eye);
  out[15] = 1;
  return out;
}

/** A quarter turn about one axis, through the cube's centre. */
export function rotation(out, axis, angle) {
  identity(out);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  if (axis === 'x') {
    out[5] = c;
    out[6] = s;
    out[9] = -s;
    out[10] = c;
  } else if (axis === 'z') {
    out[0] = c;
    out[1] = s;
    out[4] = -s;
    out[5] = c;
  } else {
    out[0] = c;
    out[2] = -s;
    out[8] = s;
    out[10] = c;
  }
  return out;
}

export function forwardFrom(yaw, pitch) {
  const cos = Math.cos(pitch);
  return [-Math.sin(yaw) * cos, Math.sin(pitch), -Math.cos(yaw) * cos];
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function normalize(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}
