// The painter: one WebGL program for the world's textured, pre-shaded triangles, one for the sky,
// one for the block the player is looking at, and one for the soft lights (Facets, Pivots, Crown).
// Slab meshes are uploaded on demand and reused until a block changes.
import { VIEW, TURN_SECONDS } from './config.js';
import { createAtlas, createGlow } from './atlas.js';
import { forwardFrom, lookAt, perspective, rotation, identity } from './math.js';

const BLOCK_VS = `
attribute vec3 aPos;
attribute vec2 aUv;
attribute float aShade;
uniform mat4 uProj;
uniform mat4 uView;
uniform mat4 uModel;
varying vec2 vUv;
varying float vShade;
varying float vFog;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vec4 view = uView * world;
  gl_Position = uProj * view;
  vUv = aUv;
  vShade = aShade;
  vFog = clamp((length(view.xyz) - 44.0) / 86.0, 0.0, 1.0);
}`;

const BLOCK_FS = `
precision mediump float;
uniform sampler2D uTex;
uniform vec3 uFog;
varying vec2 vUv;
varying float vShade;
varying float vFog;
void main() {
  vec4 texel = texture2D(uTex, vUv);
  if (texel.a < 0.4) discard;
  vec3 color = texel.rgb * vShade;
  color = mix(color, uFog, vFog);
  gl_FragColor = vec4(color, 1.0);
}`;

const SKY_VS = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.9999, 1.0);
}`;

const SKY_FS = `
precision mediump float;
uniform float uTime;
varying vec2 vUv;
void main() {
  vec3 zenith = vec3(0.235, 0.462, 0.729);
  vec3 horizon = vec3(0.796, 0.902, 0.953);
  float h = clamp(vUv.y, 0.0, 1.0);
  vec3 color = mix(horizon, zenith, pow(h, 0.72));
  float d = distance(vUv, vec2(0.80, 0.86));
  color += vec3(1.0, 0.86, 0.60) * 0.42 * exp(-d * d * 16.0);
  float band = sin(vUv.y * 26.0 + sin(vUv.x * 3.4 + uTime * 0.03) * 5.0 + sin(vUv.x * 9.0) * 1.2);
  float cloud = smoothstep(0.72, 1.0, band) * smoothstep(0.30, 0.80, h) * smoothstep(0.96, 0.62, h);
  color = mix(color, vec3(1.0), cloud * 0.11);
  gl_FragColor = vec4(color, 1.0);
}`;

const LINE_VS = `
attribute vec3 aPos;
uniform mat4 uProj;
uniform mat4 uView;
uniform mat4 uModel;
void main() {
  gl_Position = uProj * uView * uModel * vec4(aPos, 1.0);
}`;

const LINE_FS = `
precision mediump float;
uniform vec3 uColor;
void main() {
  gl_FragColor = vec4(uColor, 0.95);
}`;

const GLOW_VS = `
attribute vec3 aPos;
attribute vec2 aCorner;
attribute float aSize;
attribute vec3 aColor;
uniform mat4 uProj;
uniform mat4 uView;
varying vec2 vUv;
varying vec3 vColor;
void main() {
  vec4 view = uView * vec4(aPos, 1.0);
  view.xy += aCorner * aSize * 0.5;
  gl_Position = uProj * view;
  vUv = aCorner * 0.5 + 0.5;
  vColor = aColor;
}`;

const GLOW_FS = `
precision mediump float;
varying vec2 vUv;
varying vec3 vColor;
uniform sampler2D uTex;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float a = clamp(1.0 - d, 0.0, 1.0);
  gl_FragColor = vec4(vColor * a * a, a * a);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
  return shader;
}

function program(gl, vs, fs, attribs = []) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  attribs.forEach((name, index) => gl.bindAttribLocation(p, index, name));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
  const uniforms = {};
  const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i += 1) {
    const info = gl.getActiveUniform(p, i);
    if (info) uniforms[info.name] = gl.getUniformLocation(p, info.name);
  }
  return { p, uniforms };
}

function attribute(gl, p, name) {
  return gl.getAttribLocation(p, name);
}

function textureFrom(gl, canvas, nearest) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, nearest ? gl.NEAREST : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, nearest ? gl.NEAREST : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const gl = canvas.getContext('webgl', { antialias: true, alpha: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('WebGL is not available in this browser');

  const block = program(gl, BLOCK_VS, BLOCK_FS, ['aPos', 'aUv', 'aShade']);
  const sky = program(gl, SKY_VS, SKY_FS, ['aPos']);
  const line = program(gl, LINE_VS, LINE_FS, ['aPos']);
  const glow = program(gl, GLOW_VS, GLOW_FS, ['aPos', 'aCorner', 'aSize', 'aColor']);

  const atlas = createAtlas();
  const blockTex = textureFrom(gl, atlas.canvas, true);
  const glowTex = textureFrom(gl, createGlow(), false);

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  const slabs = new Map();
  let crown = null;
  const lineBuffer = gl.createBuffer();
  const glowBuffer = gl.createBuffer();

  const proj = new Float32Array(16);
  const view = new Float32Array(16);
  const model = new Float32Array(16);
  const spin = new Float32Array(16);
  const eye = [0, 0, 0];

  function upload(vertices) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    return { buffer, count: vertices.length / 6 };
  }

  function setSlab(si, vertices) {
    const old = slabs.get(si);
    if (old) gl.deleteBuffer(old.buffer);
    slabs.set(si, upload(vertices));
  }

  function setCrown(vertices) {
    if (crown) gl.deleteBuffer(crown.buffer);
    crown = upload(vertices);
  }

  function drawMesh(mesh, m) {
    gl.uniformMatrix4fv(block.uniforms.uModel, false, m);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 12);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 24, 20);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  function drawSky(time) {
    gl.useProgram(sky.p);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    const loc = attribute(gl, sky.p, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(sky.uniforms.uTime, time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
  }

  function drawGlows(list) {
    if (list.length === 0) return;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
    const data = new Float32Array(list.length * corners.length * 9);
    let w = 0;
    for (const g of list) {
      for (const c of corners) {
        data[w] = g.x;
        data[w + 1] = g.y;
        data[w + 2] = g.z;
        data[w + 3] = c[0];
        data[w + 4] = c[1];
        data[w + 5] = g.size;
        data[w + 6] = g.color[0];
        data[w + 7] = g.color[1];
        data[w + 8] = g.color[2];
        w += 9;
      }
    }
    gl.useProgram(glow.p);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.bindBuffer(gl.ARRAY_BUFFER, glowBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, w), gl.DYNAMIC_DRAW);
    const stride = 36;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 20);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 3, gl.FLOAT, false, stride, 24);
    gl.uniformMatrix4fv(glow.uniforms.uProj, false, proj);
    gl.uniformMatrix4fv(glow.uniforms.uView, false, view);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, glowTex);
    gl.uniform1i(glow.uniforms.uTex, 1);
    gl.drawArrays(gl.TRIANGLES, 0, w / 9);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  function drawOutline(box) {
    const { x0, y0, z0, x1, y1, z1 } = box;
    const e = 0.004;
    const p = [
      [x0 - e, y0 - e, z0 - e], [x1 + e, y0 - e, z0 - e], [x1 + e, y0 - e, z0 - e], [x1 + e, y0 - e, z1 + e],
      [x1 + e, y0 - e, z1 + e], [x0 - e, y0 - e, z1 + e], [x0 - e, y0 - e, z1 + e], [x0 - e, y0 - e, z0 - e],
      [x0 - e, y1 + e, z0 - e], [x1 + e, y1 + e, z0 - e], [x1 + e, y1 + e, z0 - e], [x1 + e, y1 + e, z1 + e],
      [x1 + e, y1 + e, z1 + e], [x0 - e, y1 + e, z1 + e], [x0 - e, y1 + e, z1 + e], [x0 - e, y1 + e, z0 - e],
      [x0 - e, y0 - e, z0 - e], [x0 - e, y1 + e, z0 - e], [x1 + e, y0 - e, z0 - e], [x1 + e, y1 + e, z0 - e],
      [x1 + e, y0 - e, z1 + e], [x1 + e, y1 + e, z1 + e], [x0 - e, y0 - e, z1 + e], [x0 - e, y1 + e, z1 + e],
    ];
    const data = new Float32Array(p.length * 3);
    p.forEach((v, i) => data.set(v, i * 3));
    gl.useProgram(line.p);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    const loc = attribute(gl, line.p, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 12, 0);
    gl.uniformMatrix4fv(line.uniforms.uProj, false, proj);
    gl.uniformMatrix4fv(line.uniforms.uView, false, view);
    gl.uniformMatrix4fv(line.uniforms.uModel, false, model);
    gl.uniform3f(line.uniforms.uColor, 1, 1, 1);
    gl.drawArrays(gl.LINES, 0, p.length);
    gl.disable(gl.BLEND);
  }

  /** Paint one frame of `game`, with `time` in seconds for the sky's drift. */
  function draw(game, time) {
    const cam = game.view;
    const fov = ((cam.fov ?? 72) * Math.PI) / 180;
    perspective(proj, fov, VIEW.width / VIEW.height, 0.1, 260);
    eye[0] = cam.x;
    eye[1] = cam.y;
    eye[2] = cam.z;
    lookAt(view, eye, forwardFrom(cam.yaw, cam.pitch), [0, 1, 0]);

    gl.viewport(0, 0, VIEW.width, VIEW.height);
    gl.clearColor(0.78, 0.88, 0.94, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawSky(time);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(block.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, blockTex);
    gl.uniform1i(block.uniforms.uTex, 0);
    gl.uniformMatrix4fv(block.uniforms.uProj, false, proj);
    gl.uniformMatrix4fv(block.uniforms.uView, false, view);
    gl.uniform3f(block.uniforms.uFog, 0.79, 0.87, 0.92);

    identity(model);
    const turn = game.turn;
    if (turn && turn.active) {
      const k = Math.min(1, turn.t / TURN_SECONDS);
      const eased = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      rotation(spin, turn.axis, turn.dir * eased * (Math.PI / 2));
    }
    for (const [si, mesh] of slabs) {
      const moving = turn && turn.active && turn.slabs.has(si);
      drawMesh(mesh, moving ? spin : model);
    }
    if (crown) drawMesh(crown, model);

    if (game.target && game.target.kind === 'block') {
      const t = game.target;
      drawOutline({ x0: t.bx - 15, y0: t.by - 15, z0: t.bz - 15, x1: t.bx - 14, y1: t.by - 14, z1: t.bz - 14 });
    }
    drawGlows(game.glows ?? []);
  }

  return { draw, setSlab, setCrown, gl };
}
