// The WebGL renderer: a gradient sky with a sun, the voxel mesh under soft fog, the floating Sky
// Crystal with its glow, a wireframe aim box and the block held in the explorer's hand. Everything
// it samples is the procedural atlas and a radial-gradient glow painted here at startup.

import { BLOCKS } from './blocks.js';
import { VIEW } from './config.js';
import {
  createProgram, identity, lookAt, multiply, perspective, rotationX, rotationY, scale, translation,
} from './gl.js';
import { buildBlockCube, buildHighlightLine, buildTerrainMesh } from './mesher.js';

const FOG_COLOR = [0.82, 0.9, 0.97];
const FOG_NEAR = 30;
const FOG_FAR = 112;
const SUN = [0.5, 0.74, -0.44];

const TERRAIN_VS = `
attribute vec3 aPos;
attribute vec2 aUv;
attribute float aLight;
uniform mat4 uViewProj;
uniform mat4 uModel;
varying vec2 vUv;
varying float vLight;
varying vec3 vWorld;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vWorld = world.xyz;
  vUv = aUv;
  vLight = aLight;
  gl_Position = uViewProj * world;
}
`;

const TERRAIN_FS = `
precision mediump float;
uniform sampler2D uTex;
uniform vec3 uCamPos;
uniform vec3 uFogColor;
uniform vec2 uFog;
varying vec2 vUv;
varying float vLight;
varying vec3 vWorld;
void main() {
  vec4 tex = texture2D(uTex, vUv);
  vec3 lit = tex.rgb * vLight;
  float dist = distance(vWorld, uCamPos);
  float fog = smoothstep(uFog.x, uFog.y, dist);
  gl_FragColor = vec4(mix(lit, uFogColor, fog), 1.0);
}
`;

const SKY_VS = `
attribute vec2 aPos;
varying vec2 vNdc;
void main() {
  vNdc = aPos;
  gl_Position = vec4(aPos, 0.999, 1.0);
}
`;

const SKY_FS = `
precision mediump float;
varying vec2 vNdc;
uniform vec3 uForward;
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uAspect;
uniform float uTanHalf;
uniform vec3 uSun;
void main() {
  vec3 dir = normalize(uForward + uRight * (vNdc.x * uAspect * uTanHalf) + uUp * (vNdc.y * uTanHalf));
  float h = dir.y;
  vec3 zenith = vec3(0.29, 0.55, 0.87);
  vec3 horizon = vec3(0.83, 0.91, 0.98);
  vec3 deep = vec3(0.55, 0.7, 0.86);
  float t = clamp((h + 0.12) / 1.05, 0.0, 1.0);
  vec3 col = mix(horizon, zenith, pow(t, 0.82));
  col = mix(col, deep, clamp(-h * 2.4, 0.0, 1.0));
  float haze = exp(-abs(h) * 6.0);
  col = mix(col, horizon, haze * 0.3);
  float sun = max(dot(dir, uSun), 0.0);
  col += vec3(1.0, 0.92, 0.74) * pow(sun, 420.0) * 1.6;
  col += vec3(1.0, 0.86, 0.62) * pow(sun, 9.0) * 0.2;
  gl_FragColor = vec4(col, 1.0);
}
`;

const LINE_VS = `
attribute vec3 aPos;
uniform mat4 uViewProj;
uniform mat4 uModel;
void main() {
  gl_Position = uViewProj * (uModel * vec4(aPos, 1.0));
}
`;

const LINE_FS = `
precision mediump float;
uniform vec4 uColor;
void main() {
  gl_FragColor = uColor;
}
`;

const COLOR_VS = `
attribute vec3 aPos;
attribute vec3 aColor;
uniform mat4 uViewProj;
uniform mat4 uModel;
varying vec3 vColor;
void main() {
  vColor = aColor;
  gl_Position = uViewProj * (uModel * vec4(aPos, 1.0));
}
`;

const COLOR_FS = `
precision mediump float;
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(vColor, 1.0);
}
`;

const SPRITE_VS = `
attribute vec3 aPos;
attribute vec2 aUv;
uniform mat4 uViewProj;
varying vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

const SPRITE_FS = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform float uOpacity;
void main() {
  float a = texture2D(uTex, vUv).a * uOpacity;
  gl_FragColor = vec4(0.62, 0.96, 1.0, a);
}
`;

function makeGlowTexture(gl) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  gradient.addColorStop(0, 'rgba(220,255,255,1)');
  gradient.addColorStop(0.22, 'rgba(150,246,255,0.7)');
  gradient.addColorStop(0.55, 'rgba(96,220,255,0.22)');
  gradient.addColorStop(1, 'rgba(80,200,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

function makeAtlasTexture(gl, atlas) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas.canvas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

function makeOctahedron() {
  const top = [0, 0.7, 0];
  const bottom = [0, -0.7, 0];
  const ring = [[0.5, 0, 0], [0, 0, 0.5], [-0.5, 0, 0], [0, 0, -0.5]];
  const data = [];
  const push = (p, color) => data.push(p[0], p[1], p[2], color[0], color[1], color[2]);
  for (let i = 0; i < 4; i += 1) {
    const a = ring[i];
    const b = ring[(i + 1) % 4];
    const bright = i % 2 === 0 ? 0.55 : 0.42;
    push(top, [0.55, 0.98, 1.0]);
    push(a, [0.32 + bright * 0.4, 0.88, 0.98]);
    push(b, [0.25, 0.78, 0.94]);
    push(bottom, [0.35, 0.9, 1.0]);
    push(b, [0.25, 0.78, 0.94]);
    push(a, [0.32 + bright * 0.4, 0.88, 0.98]);
  }
  return new Float32Array(data);
}

export function createRenderer(canvas, world, atlas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('WebGL 2 is not available in this browser.');

  canvas.width = VIEW.width;
  canvas.height = VIEW.height;

  const terrainProgram = createProgram(gl, TERRAIN_VS, TERRAIN_FS);
  const skyProgram = createProgram(gl, SKY_VS, SKY_FS);
  const lineProgram = createProgram(gl, LINE_VS, LINE_FS);
  const colorProgram = createProgram(gl, COLOR_VS, COLOR_FS);
  const spriteProgram = createProgram(gl, SPRITE_VS, SPRITE_FS);

  const atlasTexture = makeAtlasTexture(gl, atlas);
  const glowTexture = makeGlowTexture(gl);

  const terrainBuffer = gl.createBuffer();
  let terrainCount = 0;

  const useTerrainAttributes = (program, buffer) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const stride = 6 * 4;
    const locPos = gl.getAttribLocation(program.program, 'aPos');
    const locUv = gl.getAttribLocation(program.program, 'aUv');
    const locLight = gl.getAttribLocation(program.program, 'aLight');
    gl.enableVertexAttribArray(locPos);
    gl.enableVertexAttribArray(locUv);
    gl.enableVertexAttribArray(locLight);
    gl.vertexAttribPointer(locPos, 3, gl.FLOAT, false, stride, 0);
    gl.vertexAttribPointer(locUv, 2, gl.FLOAT, false, stride, 12);
    gl.vertexAttribPointer(locLight, 1, gl.FLOAT, false, stride, 20);
    return { locPos, locUv, locLight };
  };

  const skyBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

  const spriteBuffer = gl.createBuffer();
  const highlightBuffer = gl.createBuffer();
  const heldBuffer = gl.createBuffer();
  const heldCubes = new Map();
  let heldBlockId = -1;

  const octaVertices = makeOctahedron();
  const octaBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, octaBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, octaVertices, gl.STATIC_DRAW);

  function rebuild() {
    const mesh = buildTerrainMesh(world);
    gl.bindBuffer(gl.ARRAY_BUFFER, terrainBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    terrainCount = mesh.count;
  }

  function heldCube(id) {
    if (!heldCubes.has(id)) heldCubes.set(id, buildBlockCube(id));
    return heldCubes.get(id);
  }

  function drawSky(camera) {
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(skyProgram.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
    const loc = gl.getAttribLocation(skyProgram.program, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(skyProgram.uniforms.uForward, camera.forward);
    gl.uniform3fv(skyProgram.uniforms.uRight, camera.right);
    gl.uniform3fv(skyProgram.uniforms.uUp, camera.up);
    gl.uniform1f(skyProgram.uniforms.uAspect, VIEW.width / VIEW.height);
    gl.uniform1f(skyProgram.uniforms.uTanHalf, Math.tan((camera.fov * Math.PI) / 360));
    gl.uniform3fv(skyProgram.uniforms.uSun, SUN);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
  }

  function drawTerrain(viewProj, camera, eye) {
    gl.useProgram(terrainProgram.program);
    useTerrainAttributes(terrainProgram, terrainBuffer);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, atlasTexture);
    gl.uniform1i(terrainProgram.uniforms.uTex, 0);
    gl.uniformMatrix4fv(terrainProgram.uniforms.uViewProj, false, viewProj);
    gl.uniformMatrix4fv(terrainProgram.uniforms.uModel, false, identity());
    gl.uniform3f(terrainProgram.uniforms.uCamPos, eye[0], eye[1], eye[2]);
    gl.uniform2f(terrainProgram.uniforms.uFog, FOG_NEAR, FOG_FAR);
    gl.uniform3fv(terrainProgram.uniforms.uFogColor, FOG_COLOR);
    gl.drawArrays(gl.TRIANGLES, 0, terrainCount);
  }

  function drawCrystal(game, viewProj, camera, eye) {
    const position = game.crystalWorldPosition();
    if (!position) return;
    const time = game.run.time;

    // Soft additive halo, camera-facing.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.useProgram(spriteProgram.program);
    const size = 2.1 + Math.sin(time * 2.1) * 0.18;
    const right = camera.right;
    const up = camera.up;
    const corners = [
      [-1, -1, 0, 1], [1, -1, 1, 1], [-1, 1, 0, 0], [-1, 1, 0, 0], [1, -1, 1, 1], [1, 1, 1, 0],
    ];
    const data = new Float32Array(6 * 5);
    corners.forEach(([su, sv, u, v], i) => {
      data[i * 5] = position[0] + right[0] * su * size + up[0] * sv * size;
      data[i * 5 + 1] = position[1] + right[1] * su * size + up[1] * sv * size;
      data[i * 5 + 2] = position[2] + right[2] * su * size + up[2] * sv * size;
      data[i * 5 + 3] = u;
      data[i * 5 + 4] = v;
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, spriteBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    const locPos = gl.getAttribLocation(spriteProgram.program, 'aPos');
    const locUv = gl.getAttribLocation(spriteProgram.program, 'aUv');
    gl.enableVertexAttribArray(locPos);
    gl.enableVertexAttribArray(locUv);
    gl.vertexAttribPointer(locPos, 3, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(locUv, 2, gl.FLOAT, false, 20, 12);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, glowTexture);
    gl.uniform1i(spriteProgram.uniforms.uTex, 0);
    gl.uniformMatrix4fv(spriteProgram.uniforms.uViewProj, false, viewProj);
    gl.uniform1f(spriteProgram.uniforms.uOpacity, 0.85);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    // Faceted core.
    const model = multiply(
      translation(position[0], position[1] + Math.sin(time * 1.9) * 0.1, position[2]),
      multiply(rotationY(time * 0.9), scale(0.5, 0.5, 0.5)),
    );
    gl.useProgram(colorProgram.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, octaBuffer);
    const cPos = gl.getAttribLocation(colorProgram.program, 'aPos');
    const cCol = gl.getAttribLocation(colorProgram.program, 'aColor');
    gl.enableVertexAttribArray(cPos);
    gl.enableVertexAttribArray(cCol);
    gl.vertexAttribPointer(cPos, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(cCol, 3, gl.FLOAT, false, 24, 12);
    gl.uniformMatrix4fv(colorProgram.uniforms.uViewProj, false, viewProj);
    gl.uniformMatrix4fv(colorProgram.uniforms.uModel, false, model);
    gl.drawArrays(gl.TRIANGLES, 0, 24);
  }

  function drawHighlight(target, viewProj) {
    if (!target) return;
    const lines = buildHighlightLine(target.x, target.y, target.z);
    gl.useProgram(lineProgram.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, highlightBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, lines, gl.DYNAMIC_DRAW);
    const loc = gl.getAttribLocation(lineProgram.program, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(lineProgram.uniforms.uViewProj, false, viewProj);
    gl.uniformMatrix4fv(lineProgram.uniforms.uModel, false, identity());
    gl.uniform4f(lineProgram.uniforms.uColor, 0.85, 1.0, 1.0, 0.95);
    gl.drawArrays(gl.LINES, 0, 24);
  }

  function drawHeldBlock(blockId, walkPhase, proj, eye) {
    if (!BLOCKS[blockId] || blockId === 0) return;
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const cube = heldCube(blockId);
    gl.bindBuffer(gl.ARRAY_BUFFER, heldBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, cube.vertices, gl.DYNAMIC_DRAW);
    gl.useProgram(terrainProgram.program);
    useTerrainAttributes(terrainProgram, heldBuffer);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, atlasTexture);
    gl.uniform1i(terrainProgram.uniforms.uTex, 0);
    const bob = Math.sin(walkPhase * 2.0) * 0.01;
    const sway = Math.sin(walkPhase * 1.0) * 0.04;
    const model = multiply(
      translation(0.92 + sway * 0.3, -0.58 + bob, -0.95),
      multiply(rotationY(-0.55 + sway), multiply(rotationX(0.24), scale(0.26, 0.26, 0.26))),
    );
    gl.uniformMatrix4fv(terrainProgram.uniforms.uViewProj, false, proj);
    gl.uniformMatrix4fv(terrainProgram.uniforms.uModel, false, model);
    gl.uniform3f(terrainProgram.uniforms.uCamPos, eye[0], eye[1], eye[2]);
    gl.uniform2f(terrainProgram.uniforms.uFog, 1000, 2000);
    gl.uniform3fv(terrainProgram.uniforms.uFogColor, FOG_COLOR);
    gl.drawArrays(gl.TRIANGLES, 0, cube.count);
  }

  let meshedRevision = -1;
  function render(game) {
    if (game.run.revision !== meshedRevision) {
      rebuild();
      meshedRevision = game.run.revision;
    }
    const camera = game.cameraView();
    const eye = camera.eye;
    const proj = perspective((camera.fov * Math.PI) / 180, VIEW.width / VIEW.height, 0.08, 320);
    const view = lookAt(eye, camera.forward, camera.up);
    const viewProj = multiply(proj, view);

    gl.viewport(0, 0, VIEW.width, VIEW.height);
    gl.clearColor(FOG_COLOR[0], FOG_COLOR[1], FOG_COLOR[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);

    drawSky(camera);
    drawTerrain(viewProj, camera, eye);
    if (game.crystalVisible) drawCrystal(game, viewProj, camera, eye);
    drawHighlight(game.target, viewProj);
    if (game.showHeldBlock) drawHeldBlock(game.selectedBlock, game.walkPhase, proj, eye);
  }

  rebuild();
  return { render, rebuild };
}
