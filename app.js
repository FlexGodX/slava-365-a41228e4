(function () {
  'use strict';
  // --- src/patrol/world.js ---
  const __m0 = (function () {
// Координаты в метрах. По оси z идёт дорога от КПП к плацу.
const blocks = [
  // x, z, ширина, глубина, высота, цвет
  [-12.5, 24, 1, 50, 3, 0x556678],
  [12.5, 24, 1, 50, 3, 0x556678],
  [0, -0.5, 24, 1, 3, 0x556678],
  [0, 48.5, 24, 1, 3, 0x556678],
  [-9, 7, 6, 9, 4, 0x46606a],
  [9, 10, 6, 9, 4, 0xa05339],
  [-6, 17, 12, 2, 3, 0x657368],
  [10, 17, 4, 2, 3, 0x657368],
  [5, 24, 5, 4, 2.4, 0x9e5036],
  [-9, 23, 4, 6, 3, 0x42657a],
  [-10, 32, 4, 2, 3, 0x657368],
  [6, 32, 12, 2, 3, 0x657368],
  [-9, 40, 4, 5, 3, 0xa05339],
  [9, 40, 4, 5, 3, 0x42657a],
  [-3, 11, 2, 2, 1.7, 0x916540],
  [-3, 25, 2, 2, 1.7, 0x916540],
  [3, 38, 2, 2, 1.7, 0x916540],
];

const route = [
  { x: 4, z: 13, area: 'КПП', task: 'Забери посылку Владоса' },
  { x: -5, z: 29, area: 'Склад', task: 'Найди батарею для гирлянды' },
  { x: 0, z: 44, area: 'Плац', task: 'Зажги ёлку' },
];

function createPatrol() {
  return {
    x: 0,
    z: 4,
    yaw: 0,
    hp: 100,
    stage: 0,
    time: 0,
    cooldown: 0,
    hurt: 0,
    hit: 0,
    kills: 0,
    steps: 0,
    bolts: [],
    supplies: [
      { x: 4, z: 19 },
      { x: -4, z: 35 },
    ],
    drones: [
      [0, 12],
      [5, 21],
      [-5, 27],
      [-4, 38],
      [3, 43],
      [0, 46],
    ].map(([x, z], i) => ({ x, z, hp: i === 5 ? 5 : 2, delay: 1 + i * 0.15, phase: i })),
  };
}

function blocked(x, z, r = 0.3) {
  return blocks.some(([bx, bz, w, d]) => Math.abs(x - bx) < w / 2 + r && Math.abs(z - bz) < d / 2 + r);
}

function clearPath(a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) * 8);
  for (let i = 1; i < n; i++) {
    if (blocked(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, 0.04)) return false;
  }
  return true;
}

function camera(s, third) {
  let back = 0;
  if (third) {
    for (let d = 0.1; d <= 3; d += 0.1) {
      if (blocked(s.x - Math.sin(s.yaw) * d, s.z - Math.cos(s.yaw) * d, 0.22)) break;
      back = d;
    }
  }
  return { x: s.x - Math.sin(s.yaw) * back, z: s.z - Math.cos(s.yaw) * back, back };
}

function move(p, dx, dz) {
  if (!blocked(p.x + dx, p.z)) p.x += dx;
  if (!blocked(p.x, p.z + dz)) p.z += dz;
}

function tick(s, input, dt, sound) {
  if (!s.hp || s.stage === route.length) return;
  s.time += dt;
  for (const key of ['cooldown', 'hurt', 'hit']) s[key] = Math.max(0, s[key] - dt);
  s.yaw += input.turn * dt * 2.6;
  const sin = Math.sin(s.yaw),
    cos = Math.cos(s.yaw);
  const { forward, right } = input;
  const speed = Math.hypot(forward, right);
  const step = (dt * 6) / Math.max(1, speed);
  move(s, (sin * forward + cos * right) * step, (cos * forward - sin * right) * step);
  s.steps += speed * step * 2.5;
  const distance = (p) => Math.hypot(p.x - s.x, p.z - s.z);

  if (input.fire && !s.cooldown) {
    s.cooldown = 0.21;
    const target = s.drones
      .filter((p) => {
        const dx = p.x - s.x,
          dz = p.z - s.z;
        return (
          dx * sin + dz * cos > 0 &&
          Math.abs(dx * cos - dz * sin) < 0.68 + distance(p) * 0.055 &&
          clearPath(s, p)
        );
      })
      .sort((a, b) => distance(a) - distance(b))[0];
    if (target) {
      s.hit = 0.14;
      target.flash = 0.12;
      if (--target.hp === 0) {
        s.kills++;
        s.drones.splice(s.drones.indexOf(target), 1);
      }
    }
    sound(target ? 'hit' : 'shot');
  }

  for (const p of s.drones) {
    p.flash = Math.max(0, (p.flash || 0) - dt);
    const d = distance(p);
    if (d > 15 || !clearPath(p, s)) continue;
    const dx = (s.x - p.x) / (d || 1),
      dz = (s.z - p.z) / (d || 1);
    const drift = Math.sin(s.time * 1.8 + p.phase) * 0.85,
      approach = d > 5 ? 1.6 : d < 3 ? -1 : 0;
    move(p, (dx * approach - dz * drift) * dt, (dz * approach + dx * drift) * dt);
    p.delay -= dt;
    if (p.delay <= 0) {
      p.delay = 2.3;
      s.bolts.push({ x: p.x, z: p.z, dx, dz });
    }
  }
  s.bolts = s.bolts.filter((b) => {
    b.x += b.dx * dt * 6;
    b.z += b.dz * dt * 6;
    if (blocked(b.x, b.z, 0.08)) return false;
    if (distance(b) > 0.52) return true;
    if (!s.hurt) {
      s.hp = Math.max(0, s.hp - 15);
      s.hurt = 0.55;
      sound('fail');
    }
    return false;
  });
  if (!s.hp) return;
  s.supplies = s.supplies.filter((p) => {
    if (distance(p) > 1.4 || s.hp === 100) return true;
    s.hp = Math.min(100, s.hp + 40);
    sound('ok');
    return false;
  });
  if (distance(route[s.stage]) < 1.7 && (s.stage < 2 || !s.drones.length)) {
    s.stage++;
    sound('ok');
  }
}
    return { blocks: blocks, route: route, createPatrol: createPatrol, blocked: blocked, clearPath: clearPath, camera: camera, move: move, tick: tick };
  })();
  // --- src/patrol/render.js ---
  const __m1 = (function () {
    const { blocks, camera, route } = __m0;
// Кубические модели собираются в один буфер. Локальные оси камеры — вправо, вверх, вперёд.
const vertex = `
attribute vec3 pos, tint;
uniform vec3 eye;
uniform vec2 facing, scale;
uniform float pitch;
varying vec3 color;
void main(){
  vec3 p=pos-eye;
  float depth=dot(p.xz,facing);
  float side=dot(p.xz,vec2(facing.y,-facing.x));
  gl_Position=vec4(side*scale.x,(p.y+pitch*depth)*scale.y,depth*1.001-0.14,depth);
  color=mix(tint,vec3(.97,.65,.49),smoothstep(10.,68.,depth));
}`;
const fragment = `
precision mediump float;
varying vec3 color;
void main(){gl_FragColor=vec4(color,1.);}
`;

const faces = [
  [0, 1, 3, 2, 0.85],
  [4, 5, 7, 6, 0.72],
  [0, 4, 6, 2, 0.62],
  [1, 5, 7, 3, 0.94],
  [2, 3, 7, 6, 1.12],
  [0, 1, 5, 4, 0.5],
];

function createView(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);
  const attrs = ['pos', 'tint'].map((k) => gl.getAttribLocation(program, k));
  const [eye, facing, scale, pitch] = ['eye', 'facing', 'scale', 'pitch'].map((k) =>
    gl.getUniformLocation(program, k),
  );
  const fixed = gl.createBuffer(),
    moving = gl.createBuffer();
  const data = new Float32Array(216 * 1600);
  let n = 0;
  function box(x, y, z, w, h, d, color, angle = 0) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    for (const [a, b, e, f, light] of faces) {
      for (const i of [a, b, e, a, e, f]) {
        const dx = (i & 1 ? 0.5 : -0.5) * w,
          dz = (i & 4 ? 0.5 : -0.5) * d;
        data[n++] = x + c * dx + s * dz;
        data[n++] = y + (i & 2 ? 0.5 : -0.5) * h;
        data[n++] = z + c * dz - s * dx;
        data[n++] = ((color >> 16) * light) / 255;
        data[n++] = (((color >> 8) & 255) * light) / 255;
        data[n++] = ((color & 255) * light) / 255;
      }
    }
  }
  const snow = 0xd6e6ee,
    ink = 0x192939,
    gold = 0xffb52c,
    red = 0xff3725,
    mint = 0x50ffda;
  box(0, -0.1, 24, 130, 0.2, 140, 0xbacdda);
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16;
    const h = 10 + Math.sin(i * 47) * 5;
    for (let j = 0; j < 6; j++) {
      box(
        Math.sin(a) * 42,
        (j * h) / 6,
        24 + Math.cos(a) * 42,
        20 - j * 3,
        h / 5,
        18 - j * 2,
        j > 3 ? snow : 0x627790,
        a,
      );
    }
  }
  for (let z = 1; z < 48; z += 2) {
    for (const x of [-2, 2]) box(x, 0.012, z, 0.14, 0.02, 1.1, 0xe99833);
    for (const x of [-11.9, 11.9]) box(x, 1.6, z, 0.3, 3.2, 0.18, ink);
  }
  for (const [x, z, w, d, h, color] of blocks) {
    box(x + 0.5, 0.01, z + 0.5, w, 0.01, d, 0x8a9fb3);
    box(x, h / 2, z, w, h, d, color);
    box(x, h, z, w + 0.12, 0.18, d + 0.12, snow);
    if (h === 4) {
      for (let i = -3; i <= 3; i += 2) {
        box(x - Math.sign(x) * 3, 2, z + i, 0.1, 1.3, 1.4, ink);
        box(x - Math.sign(x) * 3.06, 2, z + i, 0.1, 1, 1.15, 0xffd676);
      }
    }
    for (const side of [-1, 1]) {
      box(x, 0.25, z + (side * d) / 2, w, 0.5, 0.08, ink);
      if (w > 6)
        for (let i = -2; i <= 2; i++) box(x + i * 1.7, 1.65, z + (side * d) / 2, 0.95, 0.3, 0.1, gold);
    }
  }
  for (const [x, z] of [
    [4, 17],
    [-4, 32],
  ]) {
    box(x, 4, z, 8, 0.45, 0.6, ink);
    for (const side of [-1, 1]) {
      box(x + side * 3.85, 2, z, 0.3, 4, 0.4, ink);
      box(x + side * 3.85, 3.6, z, 0.35, 0.55, 0.45, mint);
    }
    for (let i = -3; i <= 3; i++) box(x + i, 4, z, 0.47, 0.32, 0.65, i % 2 ? red : snow);
  }
  function tree(x, z, size) {
    box(x, size * 0.5, z, 0.45, size, 0.45, 0x72422f);
    for (let i = 0; i < 5; i++) {
      const w = size * (2.1 - i * 0.37);
      box(x, size * (1 + i * 0.59), z, w, size * 0.68, w, 0x166050, i * 0.3);
      box(x, size * (1.31 + i * 0.59), z, w, 0.13, w, snow, i * 0.3);
    }
  }
  for (let i = 0; i < 13; i++) tree(i % 2 ? 14 : -14, i * 4, 1.5 + (i % 3) * 0.43);
  tree(0, 46, 1.65);
  const count = n / 6;
  gl.bindBuffer(gl.ARRAY_BUFFER, fixed);
  gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n), gl.STATIC_DRAW);
  function draw(buffer, length) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (const [i, attr] of attrs.entries()) {
      gl.enableVertexAttribArray(attr);
      gl.vertexAttribPointer(attr, 3, gl.FLOAT, false, 24, i * 12);
    }
    gl.drawArrays(gl.TRIANGLES, 0, length);
  }

  function render(s, third) {
    const ratio = Math.min(
      devicePixelRatio,
      1.6,
      1500 / Math.max(canvas.clientWidth, canvas.clientHeight),
    );
    const w = Math.round(canvas.clientWidth * ratio),
      h = Math.round(canvas.clientHeight * ratio);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    const cam = camera(s, third),
      sin = Math.sin(s.yaw),
      cos = Math.cos(s.yaw);
    const chase = cam.back > 0.85;
    const elevation = chase ? cam.back * 0.41 : 0;
    const focal = Math.min(1.24, (1.95 * w) / h);
    gl.uniform2f(scale, (focal * h) / w, focal);
    gl.uniform2f(facing, sin, cos);
    gl.uniform3f(eye, cam.x, 1.48 + elevation, cam.z);
    gl.uniform1f(pitch, elevation / (cam.back + 8));
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    draw(fixed, count);
    n = 0;
    const t = s.time;
    for (let i = 0; i < 130; i++) {
      box(
        11 * Math.sin(i * 73),
        8 - ((i * 0.631 + t * 0.85) % 8),
        (i * 13.7) % 48,
        0.05,
        0.06,
        0.05,
        0xffffff,
      );
    }
    for (const p of s.drones) {
      const y = 1.48 + 0.12 * Math.sin(t * 4 + p.phase);
      const a = Math.atan2(p.x - s.x, p.z - s.z);
      const part = (x, dy, z, w, h, d, c) =>
        box(
          p.x + x * Math.cos(a) + z * Math.sin(a),
          y + dy,
          p.z + z * Math.cos(a) - x * Math.sin(a),
          w,
          h,
          d,
          c,
          a,
        );
      box(p.x, 0.025, p.z, 1, 0.02, 0.6, 0x879fae, a);
      part(0, 0, 0, 0.97, 0.69, 0.63, p.flash ? snow : ink);
      part(0, 0, -0.33, 0.78, 0.23, 0.08, red);
      part(0, 0, -0.38, 0.24, 0.12, 0.05, 0xffea85);
      for (const side of [-1, 1]) {
        part(side * 0.62, 0.12, 0, 0.36, 0.32, 0.42, 0xc43824);
        part(side * 0.68, 0.35, 0, 0.8, 0.08, 0.11, ink);
      }
      for (let j = 0; j < p.hp; j++) part((j - (p.hp - 1) / 2) * 0.23, 0.62, 0, 0.18, 0.065, 0.07, red);
    }
    for (const b of s.bolts) {
      box(b.x, 1.45, b.z, 0.36, 0.36, 0.36, red, t * 6);
      box(b.x, 1.45, b.z, 0.24, 0.5, 0.24, gold, t * 6);
    }
    for (const p of s.supplies) {
      box(p.x, 0.45, p.z, 1, 0.8, 0.8, 0x118579);
      for (const side of [-1, 1]) {
        box(p.x, 0.45, p.z + side * 0.41, 0.6, 0.16, 0.04, snow);
        box(p.x, 0.45, p.z + side * 0.41, 0.16, 0.58, 0.04, snow);
      }
    }
    const goal = route[s.stage];
    if (goal) {
      const { x, z } = goal;
      if (s.stage === 1) {
        box(x, 0.6, z, 0.83, 1.2, 0.83, ink);
        box(x, 1.25, z, 0.4, 0.12, 0.4, snow);
        box(x, 0.62, z, 0.88, 0.7, 0.88, 0x208776);
      } else box(x, 0.52, z, 1, 1, 1, red);
      box(x, 0.52, z, 0.2, 1.04, 1.04, gold);
      box(x, 0.52, z, 1.04, 0.2, 1.04, gold);
      box(x, 2.2 + 0.18 * Math.sin(t * 4), z, 0.52, 0.52, 0.52, gold, t * 2);
      for (let j = 0; j < 12; j++)
        box(x + 1.33 * Math.sin(j * 0.524), 0.06, z + 1.33 * Math.cos(j * 0.524), 0.38, 0.1, 0.38, mint);
    } else {
      for (let i = 0; i < 35; i++) {
        const r = 2.2 - i * 0.048;
        box(
          r * Math.sin(i),
          1.5 + i * 0.14,
          46 + r * Math.cos(i),
          0.3,
          0.3,
          0.3,
          [gold, red, mint][i % 3],
        );
      }
    }
    const bob = Math.sin(s.steps),
      kick = Math.max(0, s.cooldown - 0.11);
    function local(x, y, z, w, h, d, c) {
      box(s.x + x * cos + z * sin, y, s.z + z * cos - x * sin, w, h, d, c, s.yaw);
    }
    if (chase) {
      for (const side of [-1, 1]) {
        local(0.16 * side, 0.35, 0.2 * side * bob, 0.26, 0.7, 0.33, ink);
        local(0.39 * side, 1, 0.16, 0.2, 0.38, 0.55, 0x51603c);
      }
      local(0, 0.97, 0, 0.64, 0.74, 0.42, 0x596b42);
      local(0, 1, -0.24, 0.51, 0.55, 0.22, 0x344033);
      local(0, 1.09, -0.36, 0.38, 0.1, 0.03, gold);
      for (const side of [-1, 1]) {
        local(0.18 * side, 0.94, -0.36, 0.055, 0.45, 0.04, ink);
        local(0.16 * side, 0.105, 0.2 * side * bob, 0.29, 0.2, 0.4, 0x101a23);
      }
      local(0, 0.86, -0.38, 0.25, 0.14, 0.08, 0x566445);
      local(0, 1.6, 0, 0.59, 0.08, 0.56, 0x263a2b);
      local(0, 0.026, 0, 1.05, 0.02, 0.75, 0x8395a9);
      local(0, 1.52, 0, 0.46, 0.43, 0.43, 0xb57b52);
      local(0, 1.66, 0, 0.55, 0.3, 0.53, 0x374837);
      local(0.43, 1.19, 0.55 - kick, 0.19, 0.21, 0.89, ink);
    } else {
      const y = 1.23 + bob * 0.012 + kick * 0.45;
      local(0.16, y - 0.095, 0.44, 0.2, 0.18, 0.34, 0x596b42);
      local(0.13, y, 0.55 - kick, 0.2, 0.19, 0.55, ink);
      local(0.13, y + 0.09, 0.59 - kick, 0.14, 0.055, 0.47, 0x536270);
      local(0.13, y + 0.13, 0.78 - kick, 0.04, 0.05, 0.04, mint);
      local(0.13, y, 0.85 - kick, 0.16, 0.16, 0.18, 0xbd6232);
    }
    if (kick > 0.035) local(chase ? 0.43 : 0.13, 1.34, 1, 0.22, 0.27, 0.34, gold);
    gl.bindBuffer(gl.ARRAY_BUFFER, moving);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n), gl.DYNAMIC_DRAW);
    draw(moving, n / 6);
  }
  return {
    render,
    dispose() {
      gl.deleteBuffer(fixed);
      gl.deleteBuffer(moving);
      gl.deleteProgram(program);
    },
  };
}
    return { vertex: vertex, fragment: fragment, faces: faces, createView: createView };
  })();
  // --- src/patrol/game.js ---
  const __m2 = (function () {
    const { blocks, route, createPatrol, tick } = __m0;
    const { createView } = __m1;
function mountPatrol(root, audio, exit) {
  const el = document.createElement('section');
  el.className = 'patrol';
  el.innerHTML = `
    <canvas class="field"></canvas>
    <div class="orders"><b></b><span></span></div>
    <div class="switches"><button class="view"></button><button class="pause" aria-label="Пауза">Ⅱ</button></div>
    <canvas class="radar" width="120" height="220"></canvas>
    <div class="aim">+</div>
    <div class="stats"></div>
    <div class="stick"><i></i></div><button class="fire">ОГОНЬ</button>
    <div class="brief"><article><small>ЧАСТЬ №365  /  31 ДЕКАБРЯ</small>
      <h2></h2><p></p><button class="btn btn--primary go"></button>
      <button class="btn btn--ghost leave">В меню</button></article></div>`;
  root.append(el);
  const get = (selector) => el.querySelector(selector);
  const canvas = get('.field'),
    view = createView(canvas),
    brief = get('.brief'),
    go = get('.go');
  const radar = get('.radar').getContext('2d');
  let s = createPatrol(),
    third = true,
    running = false,
    frame,
    last;
  const keys = new Set(),
    pointers = new Map();
  let right = 0,
    forward = 0,
    tap = false;
  const events = new AbortController();
  const listen = (node, type, fn) => node.addEventListener(type, fn, { signal: events.signal });
  function resetInput() {
    tap = false;
    keys.clear();
    pointers.clear();
    right = forward = 0;
    get('.stick i').style.transform = '';
  }
  function switchView() {
    third = !third;
    get('.view').textContent = third ? 'Вид от 3-го' : 'Вид от 1-го';
  }
  function panel(title, text, action) {
    running = false;
    cancelAnimationFrame(frame);
    resetInput();
    get('h2').textContent = title;
    get('p').textContent = text;
    go.textContent = action;
    brief.hidden = false;
  }
  function dispose() {
    cancelAnimationFrame(frame);
    events.abort();
    view?.dispose();
    el.remove();
  }
  get('.leave').onclick = exit;
  if (!view) {
    panel(
      '3D недоступен',
      'Для караула нужен WebGL. Открой игру в Safari или Chrome с аппаратным ускорением.',
      '',
    );
    go.remove();
    return dispose;
  }
  const controls = matchMedia('(pointer: coarse)').matches
    ? 'Слева — ходьба, справа веди пальцем для поворота. Удерживай «Огонь». Кнопка вида меняет камеру.'
    : 'WASD — ходьба, ← → или мышь с зажатой кнопкой — поворот. ЛКМ или пробел — огонь. V — камера, Esc — пауза.';
  function pause() {
    if (running) panel('Привал', controls, 'Продолжить');
  }
  go.onclick = () => {
    if (!s.hp || s.stage === route.length) s = createPatrol();
    brief.hidden = true;
    running = true;
    last = performance.now();
    frame = requestAnimationFrame(loop);
  };
  get('.pause').onclick = pause;
  get('.view').onclick = switchView;
  listen(window, 'blur', pause);
  listen(document, 'visibilitychange', () => {
    if (document.hidden) pause();
  });
  listen(window, 'keydown', (e) => {
    if (!running) return;
    if (e.code === 'Escape') pause();
    if (e.code === 'KeyV' && !e.repeat) switchView();
    if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code))
      e.preventDefault();
    keys.add(e.code);
  });
  listen(window, 'keyup', (e) => keys.delete(e.code));
  function steer(e) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    if (p.stick) {
      const r = Math.max(35, Math.hypot(dx, dy));
      right = dx / r;
      forward = -dy / r;
      get('.stick i').style.transform = 'translate(' + right * 35 + 'px,' + -forward * 35 + 'px)';
    } else {
      s.yaw += dx * 0.009;
      p.x = e.clientX;
    }
  }
  listen(el, 'pointerdown', (e) => {
    if (!running || e.target.closest('.switches,.brief')) return;
    const stick = e.target.closest('.stick');
    const rect = stick?.getBoundingClientRect();
    el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, {
      stick,
      x: rect ? rect.left + rect.width / 2 : e.clientX,
      y: rect ? rect.top + rect.height / 2 : e.clientY,
      fire: e.target === get('.fire') || (e.pointerType === 'mouse' && e.button === 0),
    });
    if (pointers.get(e.pointerId).fire) tap = true;
    steer(e);
  });
  listen(el, 'pointermove', steer);
  listen(el, 'lostpointercapture', (e) => {
    if (pointers.get(e.pointerId)?.stick) {
      forward = right = 0;
      get('.stick i').style.transform = '';
    }
    pointers.delete(e.pointerId);
  });
  listen(el, 'contextmenu', (e) => e.preventDefault());

  function hud() {
    const hunt = s.stage === 2 && s.drones.length;
    const objective = route[s.stage];
    if (!objective) return;
    const distance = (p) => Math.hypot(p.x - s.x, p.z - s.z);
    const target = hunt ? [...s.drones].sort((a, b) => distance(a) - distance(b))[0] : objective;
    const angle = Math.atan2(target.x - s.x, target.z - s.z) - s.yaw;
    const arrow = '↑↗→↘↓↙←↖'[((Math.round((angle * 4) / Math.PI) % 8) + 8) % 8];
    get('.orders b').textContent =
      objective.area +
      '  ·  ' +
      (s.stage + 1) +
      '/3   ' +
      arrow +
      ' ' +
      Math.ceil(distance(target)) +
      ' м';
    get('.orders span').textContent = hunt ? 'Сбей оставшиеся дроны' : objective.task;
    get('.stats').textContent = '♥ ' + s.hp + '   /   Дроны ' + s.kills + '/6';
    get('.aim').textContent = s.hit ? '×' : '+';
    el.classList.toggle('hurt', s.hurt > 0.3);
    radar.setTransform(4, 0, 0, -4, 60, 206);
    radar.clearRect(-15, -4, 30, 56);
    radar.fillStyle = '#96a6ac';
    for (const [x, z, w, d] of blocks) radar.fillRect(x - w / 2, z - d / 2, w, d);
    function dot(p, color, r) {
      radar.fillStyle = color;
      radar.beginPath();
      radar.arc(p.x, p.z, r, 0, Math.PI * 2);
      radar.fill();
    }
    for (const p of s.drones) dot(p, '#ff5041', 1);
    for (const p of s.supplies) dot(p, '#46dac2', 0.8);
    dot(target, '#ffcd45', 1.5);
    radar.translate(s.x, s.z);
    radar.rotate(-s.yaw);
    radar.fillStyle = 'white';
    radar.beginPath();
    radar.moveTo(0, 2.5);
    radar.lineTo(-1.5, -1.4);
    radar.lineTo(1.5, -1.4);
    radar.fill();
  }
  function loop(now) {
    const axis = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
    tick(
      s,
      {
        forward: forward + axis('KeyW', 'KeyS') + axis('ArrowUp', 'ArrowDown'),
        right: right + axis('KeyD', 'KeyA'),
        turn: axis('ArrowRight', 'ArrowLeft'),
        fire: tap || keys.has('Space') || [...pointers.values()].some((p) => p.fire),
      },
      Math.min(0.05, (now - last) / 1000),
      (id) => audio.playSfx(id),
    );
    tap = false;
    last = now;
    view.render(s, third);
    hud();
    if (!s.hp)
      panel(
        'Караул снят',
        'Сбито дронов — ' + s.kills + ' из 6. Уходи в сторону от зарядов и подбирай зелёные аптечки.',
        'Ещё попытка',
      );
    else if (s.stage === route.length)
      panel(
        'Ёлка горит!',
        'Славон доставил посылку и спас Новый год за ' +
          Math.ceil(s.time) +
          ' с. Сержант отменил ночную уборку снега. До утра.',
        'Ещё раз',
      );
    else frame = requestAnimationFrame(loop);
  }
  get('.view').textContent = 'Вид от 3-го';
  view.render(s, third);
  hud();
  panel(
    'Новогодний караул',
    'Славон, до боя курантов забери посылку Владоса, найди батарею и зажги ёлку на плацу. Сбей шесть взбесившихся дронов. Жёлтая метка ведёт к цели.\n\n' +
      controls,
    'На пост',
  );
  return dispose;
}
    return { mountPatrol: mountPatrol };
  })();
  // --- src/config.js ---
  const __m3 = (function () {
const GAME_CONFIG = {
  passcodes: ['АУРА', '365', 'СЛАВОН'],
  storageKeys: {
    unlocked: 'slava365_unlocked_endings',
    passOk: 'slava365_kpp_ok',
  },
  statBounds: { min: 0, max: 100, start: 50 },
  zeroRecoveryValue: 15,
};
    return { GAME_CONFIG: GAME_CONFIG };
  })();
  // --- src/engine/state.js ---
  const __m4 = (function () {
    const { GAME_CONFIG } = __m3;
const STAT_KEYS = ['aura', 'nerves', 'ustav', 'director'];

const { min: MIN_STAT, max: MAX_STAT, start: START_STAT } = GAME_CONFIG.statBounds;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizePasscode(value) {
  return String(value).trim().toUpperCase().replace(/Ё/g, 'Е');
}

function resolveStorage(storage) {
  if (storage !== undefined) return storage;
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

function createInitialState() {
  return {
    actIndex: 0,
    sceneId: 'uni_class',
    stats: { aura: START_STAT, nerves: START_STAT, ustav: START_STAT, director: START_STAT },
    flags: {},
    zeroTriggered: {},
    history: [],
  };
}

function applyDelta(state, delta = {}) {
  const nextStats = { ...state.stats };
  const nextZeroTriggered = { ...state.zeroTriggered };
  let zeroStat = null;

  for (const stat of STAT_KEYS) {
    const change = delta?.[stat];
    if (typeof change !== 'number' || !Number.isFinite(change)) continue;

    let value = clamp((nextStats[stat] ?? START_STAT) + change, MIN_STAT, MAX_STAT);
    if (value <= 0) {
      value = GAME_CONFIG.zeroRecoveryValue;
      nextZeroTriggered[stat] = (nextZeroTriggered[stat] ?? 0) + 1;
      zeroStat = stat;
    }
    nextStats[stat] = value;
  }

  return {
    state: {
      ...state,
      stats: nextStats,
      flags: { ...state.flags },
      zeroTriggered: nextZeroTriggered,
      history: Array.isArray(state.history) ? [...state.history] : [],
    },
    zeroStat,
  };
}

function resolveEnding(stats = {}) {
  const aura = stats.aura ?? 0;
  const nerves = stats.nerves ?? 0;
  const ustav = stats.ustav ?? 0;
  const director = stats.director ?? 0;

  if (director >= 70 && aura >= 60) return 'director';
  if (ustav >= 70 && director >= 60) return 'ded_moroz';
  if (aura >= 75 && nerves >= 60) return 'aura_master';
  if (ustav >= 70) return 'ustavnik';
  return 'eggs_survivor';
}

function verifyPasscode(input, validCodes = GAME_CONFIG.passcodes) {
  if (typeof input !== 'string' || !Array.isArray(validCodes) || validCodes.length === 0) {
    return false;
  }
  const normalizedInput = normalizePasscode(input);
  if (!normalizedInput) return false;

  return validCodes.some(
    (code) => typeof code === 'string' && normalizePasscode(code) === normalizedInput,
  );
}

function loadUnlockedEndings(storage) {
  try {
    const store = resolveStorage(storage);
    if (!store || typeof store.getItem !== 'function') return [];

    const raw = store.getItem(GAME_CONFIG.storageKeys.unlocked);
    if (!raw) return [];

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return [...new Set(parsed.filter((id) => typeof id === 'string' && id.length > 0))];
  } catch {
    return [];
  }
}

function saveUnlockedEnding(endingId, storage) {
  const current = loadUnlockedEndings(storage);
  if (typeof endingId !== 'string' || endingId.length === 0) return current;

  const next = current.includes(endingId) ? current : [...current, endingId];
  try {
    const store = resolveStorage(storage);
    if (store && typeof store.setItem === 'function') {
      store.setItem(GAME_CONFIG.storageKeys.unlocked, JSON.stringify(next));
    }
  } catch {
    // Restricted storage (private mode / SecurityError): still return in-memory result.
  }
  return next;
}
    return { STAT_KEYS: STAT_KEYS, clamp: clamp, normalizePasscode: normalizePasscode, resolveStorage: resolveStorage, createInitialState: createInitialState, applyDelta: applyDelta, resolveEnding: resolveEnding, verifyPasscode: verifyPasscode, loadUnlockedEndings: loadUnlockedEndings, saveUnlockedEnding: saveUnlockedEnding };
  })();
  // --- src/data/story.js ---
  const __m5 = (function () {
const IMAGE_MANIFEST = {
  title: 'assets/images/title.jpg',
  act1_train: 'assets/images/act1_train.jpg',
  act2_kmb: 'assets/images/act2_kmb.jpg',
  act3_barracks: 'assets/images/act3_barracks.jpg',
  act4_club: 'assets/images/act4_club.jpg',
  act5_field: 'assets/images/act5_field.jpg',
  act6_dembel: 'assets/images/act6_dembel.jpg',
  slava_portrait: 'assets/images/slava_portrait.jpg',
  slava_shovel: 'assets/images/slava_shovel.jpg',
  slava_boots: 'assets/images/slava_boots.jpg',
  slava_babushka: 'assets/images/slava_babushka.jpg',
  slava_director: 'assets/images/slava_director.jpg',
  slava_stealth: 'assets/images/slava_stealth.jpg',
  slava_shock: 'assets/images/slava_shock.jpg',
  sergeant_portrait: 'assets/images/sergeant_portrait.jpg',
};

const AUDIO_MANIFEST = {
  slava: [
    {
      id: 'slava_intro',
      preview: true,
      text: 'Здарова, бро! Ну что, всё, все в режиссуру — и погнали служить!',
    },
    {
      id: 'slava_act1_pack',
      text: 'Так, главное — не забыть стельки и ещё не загреметь дегустатором штурма!',
    },
    {
      id: 'slava_act1_train',
      text: 'Поезд едет на юг, а я уже придумал, как ещё сыграть Деда Мороза в берцах.',
    },
    {
      id: 'slava_kmb_1',
      preview: true,
      text: 'Подъём! Где мои берцы? Так, спокойно, сейчас всё наденем и побежим.',
    },
    {
      id: 'slava_kmb_boots',
      text: 'Стельки и пластырь спасут ноги, а берцы я ещё научусь разнашивать с первого раза.',
    },
    {
      id: 'slava_act3_aura',
      text: 'Если есть аура — прорвёмся! Главное, чтобы на всех хватило места за столом.',
    },
    {
      id: 'slava_act3_table',
      text: 'Я не крыса, я дневальный: сейчас всё уберём и со всеми познакомимся.',
    },
    {
      id: 'slava_club_1',
      preview: true,
      text: 'Ты же режиссёр! Значит, сейчас всё будет по-настоящему, с музыкой и аплодисментами.',
    },
    {
      id: 'slava_club_dance',
      text: 'Ритм-лезгинка — это моё! Главное, чтобы младший призыв попал в такт.',
    },
    {
      id: 'slava_act5_vpn',
      text: 'Связь тут держит, всё работает — качай свою лолку и пиши мне почаще.',
    },
    {
      id: 'slava_act5_lera',
      text: 'Лера, я скоро вернусь, а пока держусь и готовлю для тебя тёплый привет.',
    },
    {
      id: 'slava_zalyot',
      text: 'Наряд вне очереди! Всё нормально, для опыта вообще заебись тема — живём дальше!',
    },
    {
      id: 'slava_end_director',
      text: 'Народный режиссёр гарнизона! Сцена моя, зал рукоплещет, а комбат украдкой вытирает слёзы.',
    },
    {
      id: 'slava_end_aura',
      text: 'Аура-мастер Кавказа! Теперь у меня ещё и друзья по всему Дагестану, и приглашения на три свадьбы.',
    },
    {
      id: 'slava_end_eggs',
      text: 'Выжил на яичниках! Ну всё, едем домой к Лере и копим на новый айфон.',
    },
  ],
  npc: [
    {
      id: 'sgt_welcome',
      text: 'Здорово, боец! Добро пожаловать в часть. Здесь горы, порядок и слово чести — с этого дня всё серьёзно.',
    },
    {
      id: 'sgt_wakeup',
      text: 'Подъём, бойцы! Пять минут на всё, потом строимся на плацу.',
    },
    {
      id: 'sgt_barracks',
      text: 'Дневальный, порядок на тумбочке — лицо казармы. Всё должно блестеть, понял?',
    },
    {
      id: 'zampolit_club',
      text: 'Так, товарищ боец! Говорят, ты у нас режиссёр? Значит, поставишь номер ко Дню части, всё по-серьёзному.',
    },
    {
      id: 'sgt_stealth',
      text: 'Спокойно, боец. Телефон — в тумбочку, а то наряд вне очереди получишь ещё до отбоя.',
    },
    {
      id: 'sgt_dembel',
      text: 'Всё, боец, дембель! Службу прошёл достойно, езжай домой и не забывай, чему научился.',
    },
  ],
  sfx: [
    {
      id: 'sfx_train',
      prompt: 'Rhythmic train wheels clacking on rails with a soft distant whistle, warm nostalgic travel atmosphere',
    },
    {
      id: 'sfx_bugle',
      prompt: 'Bright military bugle wake-up call, crisp morning reveille, short clean brass signal',
    },
    {
      id: 'sfx_drum_applause',
      prompt: 'Energetic Caucasian mountain drum rhythm with folk dance energy, followed by warm crowd applause',
    },
    {
      id: 'sfx_msg_ping',
      prompt: 'Soft smartphone messenger notification ping, clean two-tone pop, gentle and friendly',
    },
  ],
};

const slavaLine = (id) => AUDIO_MANIFEST.slava.find((line) => line.id === id).text;
const npcLine = (id) => AUDIO_MANIFEST.npc.find((line) => line.id === id).text;

const MINIGAME_OUTCOMES = {
  backpack: {
    gold: { aura: [2, 4], nerves: [6, 8], ustav: [10, 12], director: [0, 1] },
    ok: { aura: [1, 2], nerves: [2, 4], ustav: [4, 6], director: [0, 1] },
    chaos: { aura: [2, 4], nerves: [-4, -2], ustav: [-6, -4], director: [2, 3] },
  },
  wakeup: {
    gold: { aura: [2, 4], nerves: [6, 8], ustav: [10, 12], director: [0, 1] },
    ok: { aura: [1, 2], nerves: [2, 4], ustav: [4, 6], director: [0, 1] },
    chaos: { aura: [-2, 0], nerves: [-6, -4], ustav: [-8, -6], director: [2, 3] },
  },
  rhythm: {
    gold: { aura: [8, 10], nerves: [2, 4], ustav: [2, 4], director: [7, 9] },
    ok: { aura: [4, 5], nerves: [1, 2], ustav: [1, 2], director: [2, 3] },
    chaos: { aura: [1, 3], nerves: [-3, -1], ustav: [-2, 0], director: [3, 4] },
  },
  stealth: {
    gold: { aura: [4, 6], nerves: [6, 8], ustav: [2, 4], director: [0, 1] },
    ok: { aura: [2, 3], nerves: [3, 4], ustav: [1, 2], director: [0, 1] },
    chaos: { aura: [-2, 0], nerves: [-8, -6], ustav: [-8, -6], director: [2, 3] },
  },
};

const ACTS = [
  {
    id: 'university',
    number: 1,
    title: 'Диплом Славика',
    stageSubtitle: 'Акт 1 из 7 • Краснодар · КГУФКСТ',
    imageId: 'slava_director',
    tipId: null,
    minigameId: null,
    scenes: [
      {
        id: 'uni_class',
        speaker: 'narrator',
        speakerName: 'Краснодар · Февраль',
        text: 'Славик заканчивает четвёртый курс Кубанского государственного университета физической культуры, спорта и туризма. Направление — «Режиссура театрализованных представлений и праздников». На паре по драматургии мастер даёт задание: «Вот тебе стадион и восемь бегунов. Как без слов показать выпускной?»',
        choices: [
          {
            id: 'relay',
            label: 'Выпускник передаёт эстафету первокурснику',
            delta: { director: 3 },
            reaction: '«А если они оба не отпускают палочку?» Славик замирает. Вот он, конфликт! Четыре года ждал диплома, а уходить жалко.',
            nextSceneId: 'uni_relay',
          },
          {
            id: 'team',
            label: 'Вся группа возвращается за отставшим',
            delta: { aura: 3 },
            reaction: '«То есть за тем, кто до сих пор сдаёт физру?» — уточняет Владос. Славик молча вписывает его в главную роль.',
            nextSceneId: 'uni_team',
          },
        ],
      },
      {
        id: 'uni_relay',
        speaker: 'slava',
        speakerName: 'Славик · Мастерство режиссёра',
        portraitId: 'slava_portrait',
        text: 'С верхнего ряда вообще не видно, что они за палочку вцепились. Мастер говорит: «Меняй мизансцену». Так, ребята, ещё раз с поворота!',
        choices: [
          {
            id: 'freeze',
            label: 'Остановить остальных и вывести двоих вперёд',
            delta: { director: 3, nerves: -1 },
            reaction: 'Шестеро замирают. Выпускник медленно разжимает пальцы. В тишине с трибуны доносится: «Слав, у меня аж мурашки».',
            nextSceneId: 'uni_run',
          },
          {
            id: 'echo',
            label: 'Пусть все четыре пары повторят этот жест',
            delta: { ustav: 2, director: 1 },
            reaction: 'На четвёртой попытке все попадают в такт. По стадиону идёт волна прощаний. Мастер впервые откладывает красную ручку.',
            nextSceneId: 'uni_run',
          },
        ],
      },
      {
        id: 'uni_team',
        speaker: 'slava',
        speakerName: 'Славик · Мастерство режиссёра',
        portraitId: 'slava_portrait',
        text: 'Владос, ты слишком быстро бежишь для отставшего! С трибуны кажется, что это ты всех догоняешь. Как показать, что ребята решили вернуться за другом?',
        choices: [
          {
            id: 'turn',
            label: 'Развернуть лидера в шаге от ленты',
            delta: { director: 3, nerves: -1 },
            reaction: 'Рука уже тянется к ленте. Лидер оглядывается и бежит назад. За ним срывается вся группа. Мастер хлопает прямо с верхнего ряда.',
            nextSceneId: 'uni_run',
          },
          {
            id: 'lane',
            label: 'Выстроить живой коридор до финиша',
            delta: { aura: 2, ustav: 1 },
            reaction: 'Бегуны встречают Владоса и по одному пристраиваются рядом. Финишируют плечом к плечу. «А теперь так же, только без одышки!»',
            nextSceneId: 'uni_run',
          },
        ],
      },
      {
        id: 'uni_run',
        speaker: 'narrator',
        speakerName: 'Май · Генеральная репетиция',
        text: 'За минуту до финала дипломного спектакля «Последний круг» колонки замолкают. Бегуны привыкли выходить на удар барабана. В рации шёпот: «Славон, мы уже на старте. Что делаем?»',
        choices: [
          {
            id: 'clap',
            label: 'Задать ритм хлопками с трибуны',
            delta: { aura: 3, nerves: -2 },
            reaction: 'Раз, два, три — и весь сектор хлопает вместе со Славиком. Бегуны выходят вовремя. Звук вернулся, но барабан из финала вычеркнули.',
            nextSceneId: 'uni_defense',
          },
          {
            id: 'signal',
            label: 'Передать по рации команду следить за флагом',
            delta: { ustav: 2, nerves: 2 },
            reaction: 'Славик поднимает красный флаг. Взмах — и восемь человек срываются с места. В режиссёрском плане появляется графа «Запасной сигнал».',
            nextSceneId: 'uni_defense',
          },
        ],
      },
      {
        id: 'uni_defense',
        speaker: 'narrator',
        speakerName: 'Июнь · Защита диплома',
        text: 'На экране замирает последний кадр постановки. Председатель комиссии листает режиссёрскую экспликацию. «Вячеслав, секунды мы засекли. А в какой момент ваш забег стал спектаклем?»',
        choices: [
          {
            id: 'meaning',
            label: 'Когда бегунам пришлось выбирать, что важнее победы',
            delta: { director: 4 },
            reaction: 'Славик отматывает запись и показывает тот самый жест. «Вот здесь я перестал смотреть на секундомер», — улыбается председатель. За диплом — «отлично»!',
            nextSceneId: 'uni_graduate',
          },
          {
            id: 'joke',
            label: 'Когда на репетиции умерли колонки',
            delta: { aura: 2, nerves: -1 },
            reaction: 'Комиссия смеётся. «А теперь по существу». Славик показывает, как одним сигналом собрал восьмёрку без музыки. За находчивость хвалят, за сумбур снимают балл. Диплом защищён на «хорошо»!',
            nextSceneId: 'uni_graduate',
          },
        ],
      },
      {
        id: 'uni_graduate',
        speaker: 'slava',
        speakerName: 'Славик · После защиты',
        portraitId: 'slava_director',
        text: 'Мам, всё! Защитился! Да, теперь официально режиссёр. Нет, выпускной я вести не буду… Подожди, мне уже микрофон несут.',
        choices: [
          {
            id: 'home',
            label: 'Отгулять выпускной и вернуться в Новороссийск',
            delta: { nerves: 1 },
            reaction: 'К декабрю диплом висит над столом. А на столе лежит повестка. Владос пишет: «Славон, у тебя новый коллектив. И костюмы уже выдали».',
            nextSceneId: 'TIP',
          },
        ],
      },
    ],
  },
  {
    id: 'act1',
    number: 2,
    title: 'Сценарий призыва',
    stageSubtitle: 'Акт 2 из 7 • Новоросс → поезд на юг',
    imageId: 'act1_train',
    tipId: 'tip_act1',
    minigameId: 'backpack',
    scenes: [
      {
        id: 'act1_s1',
        speaker: 'narrator',
        speakerName: 'Рассказчик',
        text: 'Новоросс, 31 декабря. Повестка в кармане, а в чате уже вовсю обсуждают, как Славон будет служить.',
        choices: [
          {
            id: 'act1_s1_go',
            label: 'Здарова, погнали!',
            delta: { aura: 2 },
            reaction: 'Владос пишет: «Если есть аура — прорвёмся!»',
            nextSceneId: 'act1_s2',
          },
        ],
      },
      {
        id: 'act1_s2',
        speaker: 'slava',
        speakerName: 'Славик',
        portraitId: 'slava_portrait',
        voiceId: 'slava_intro',
        text: slavaLine('slava_intro'),
        choices: [
          {
            id: 'act1_s2_ready',
            label: 'Собрать чемодан по уму',
            delta: { nerves: 4, ustav: 2 },
            reaction: 'Славик решает не брать костюм Деда Мороза... хотя почти.',
            nextSceneId: 'act1_s3',
          },
          {
            id: 'act1_s2_chaos',
            label: 'Запихнуть всё на удачу',
            delta: { aura: 3, director: 2, nerves: -2 },
            reaction: 'Три салата в дорогу — это по-нашему, но рюкзак трещит по швам.',
            nextSceneId: 'act1_s3',
          },
        ],
      },
      {
        id: 'act1_s3',
        speaker: 'narrator',
        speakerName: 'Рассказчик',
        text: 'Проводы на вокзале: Владос суёт блокнот с идеями для постановок, Русик обещает писать первым, а Лера крепко обнимает на перроне.',
        choices: [
          {
            id: 'act1_s3_lera',
            label: 'Обнять Леру и пообещать писать каждый день',
            delta: { nerves: 3, aura: 2 },
            reaction: 'Лера улыбается: «Только не пропадай, Славон!»',
            nextSceneId: 'act1_s4',
          },
          {
            id: 'act1_s3_friends',
            label: 'Снять прощальный кружок с пацанами',
            delta: { director: 2, aura: 3, ustav: -1 },
            reaction: 'Русик ржёт: «Для опыта вообще заебись тема!»',
            nextSceneId: 'act1_s4',
          },
        ],
      },
      {
        id: 'act1_s4',
        speaker: 'slava',
        speakerName: 'Славик',
        portraitId: 'slava_portrait',
        voiceId: 'slava_act1_train',
        sfxId: 'sfx_train',
        text: slavaLine('slava_act1_train'),
        choices: [
          {
            id: 'act1_s4_view',
            label: 'Смотреть в окно на горы за окном',
            delta: { nerves: 3 },
            reaction: 'Горы становятся всё выше, а впереди — настоящая служба.',
            nextSceneId: 'act1_s5',
          },
          {
            id: 'act1_s4_notes',
            label: 'Записать идеи для будущих постановок',
            delta: { director: 2, nerves: -1, aura: 1 },
            reaction: 'В блокноте появляется сценарий под названием «Дембельский спектакль».',
            nextSceneId: 'act1_s5',
          },
        ],
      },
      {
        id: 'act1_s5',
        speaker: 'slava',
        speakerName: 'Славик',
        portraitId: 'slava_shovel',
        voiceId: 'slava_act1_pack',
        text: slavaLine('slava_act1_pack'),
        choices: [
          {
            id: 'act1_s5_pack',
            label: 'Собрать вещмешок',
            delta: {},
            reaction: 'Посмотрим, что реально пропустят на КПП!',
            nextSceneId: 'MINIGAME',
          },
        ],
      },
    ],
  },
  {
    id: 'act2',
    number: 3,
    title: 'Кастинг на плацу',
    stageSubtitle: 'Акт 3 из 7 • КМБ в горах Дагестана',
    imageId: 'act2_kmb',
    tipId: 'tip_act2',
    minigameId: 'wakeup',
    scenes: [
      {
        id: 'act2_s1',
        speaker: 'narrator',
        speakerName: 'Рассказчик',
        sfxId: 'sfx_bugle',
        text: 'Часть встречает рассветом над горами. Ветер пахнет полынью и близкой казармой, а на плацу уже ждёт сержант Магомед.',
        choices: [
          {
            id: 'act2_s1_arrive',
            label: 'Построиться и не выделяться',
            delta: { ustav: 3, nerves: 1 },
            reaction: 'Сержант оценивающе кивает: боец прибыл.',
            nextSceneId: 'act2_s2',
          },
          {
            id: 'act2_s1_stretch',
            label: 'Размять ноги после вагона',
            delta: { nerves: 3, aura: 2, ustav: -1 },
            reaction: 'Пара приседаний на плацу — и сон как рукой сняло.',
            nextSceneId: 'act2_s2',
          },
        ],
      },
      {
        id: 'act2_s2',
        speaker: 'sergeant',
        speakerName: 'Сержант Магомед',
        portraitId: 'sergeant_portrait',
        voiceId: 'sgt_welcome',
        text: npcLine('sgt_welcome'),
        choices: [
          {
            id: 'act2_s2_yes',
            label: 'Есть, товарищ сержант!',
            delta: { ustav: 4, nerves: -1 },
            reaction: 'Сержант Магомед: «Вот это уже разговор. Держи слово — и всё будет чётко».',
            nextSceneId: 'act2_s3',
          },
          {
            id: 'act2_s2_joke',
            label: 'Пошутить про Деда Мороза',
            delta: { aura: 3, director: 1, ustav: -2 },
            reaction: 'Сержант хмыкает: «Юморист. Пригодишься».',
            nextSceneId: 'act2_s3',
          },
        ],
      },
      {
        id: 'act2_s3',
        speaker: 'slava',
        speakerName: 'Славик',
        portraitId: 'slava_portrait',
        voiceId: 'slava_kmb_1',
        text: slavaLine('slava_kmb_1'),
        choices: [
          {
            id: 'act2_s3_socks',
            label: 'Сразу надеть шерстяные носки',
            delta: { nerves: 3, ustav: 2 },
            reaction: 'Ноги скажут спасибо уже через час.',
            nextSceneId: 'act2_s4',
          },
          {
            id: 'act2_s3_fast',
            label: 'Надеть на босу ногу — быстрее же',
            delta: { ustav: 2, nerves: -2 },
            reaction: 'Быстро, но каждый шаг — как по углям.',
            nextSceneId: 'act2_s4',
          },
        ],
      },
      {
        id: 'act2_s4',
        speaker: 'slava',
        speakerName: 'Славик',
        portraitId: 'slava_boots',
        voiceId: 'slava_kmb_boots',
        text: slavaLine('slava_kmb_boots'),
        choices: [
          {
            id: 'act2_s4_prep',
            label: 'Вложить стельки и заклеить мозоли заранее',
            delta: { nerves: 4, ustav: 2 },
            reaction: 'Теперь бегать — одно удовольствие, ну почти.',
            nextSceneId: 'act2_s5',
          },
          {
            id: 'act2_s4_endure',
            label: 'Терпеть, как настоящий боец',
            delta: { ustav: 3, aura: 1, nerves: -3 },
            reaction: 'Сержант Магомед: «Терпение — тоже сила, но за ногами следи».',
            nextSceneId: 'act2_s5',
          },
        ],
      },
      {
        id: 'act2_s5',
        speaker: 'sergeant',
        speakerName: 'Сержант Магомед',
        portraitId: 'sergeant_portrait',
        voiceId: 'sgt_wakeup',
        text: npcLine('sgt_wakeup'),
        choices: [
          {
            id: 'act2_s5_go',
            label: 'Подъём за 45 секунд!',
            delta: {},
            reaction: 'Время пошло: носки, берцы, форма, ремень и ровная койка.',
            nextSceneId: 'MINIGAME',
          },
        ],
      },
    ],
  },
  {
    id: 'act3',
    number: 4,
    title: 'Техническая группа',
    stageSubtitle: 'Акт 4 из 7 • Казарма и «Аура»',
    imageId: 'act3_barracks',
    tipId: 'tip_act3',
    minigameId: null,
    scenes: [
      {
        id: 'act3_s1',
        speaker: 'narrator',
        speakerName: 'Рассказчик',
        text: 'Первая ночь в казарме. Славик заступает на тумбочку дневального: в кубрике храпят, а из-за угла уже слышны шаги сержанта Магомеда.',
        choices: [
          {
            id: 'act3_s1_stand',
            label: 'Встать ровно у тумбочки',
            delta: { ustav: 3, nerves: -1 },
            reaction: 'Стойка что надо — сержант довольно кивает.',
            nextSceneId: 'act3_s2',
          },
          {
            id: 'act3_s1_scope',
            label: 'Осмотреться и запомнить расположение всех кроватей',
            delta: { director: 1, nerves: 1 },
            reaction: 'Теперь Славик знает казарму, как сцену перед премьерой.',
            nextSceneId: 'act3_s2',
          },
        ],
      },
      {
        id: 'act3_s2',
        speaker: 'sergeant',
        speakerName: 'Сержант Магомед',
        portraitId: 'sergeant_portrait',
        voiceId: 'sgt_barracks',
        text: npcLine('sgt_barracks'),
        choices: [
          {
            id: 'act3_s2_ok',
            label: 'Есть, товарищ сержант!',
            delta: { ustav: 2, nerves: 1 },
            reaction: 'Тумбочка приведена в порядок, а сержант уходит проверять дальше.',
            nextSceneId: 'act3_s3',
          },
          {
            id: 'act3_s2_joke',
            label: 'Улыбнуться и пообещать блеск как в театре',
            delta: { aura: 2, ustav: -1 },
            reaction: 'Сержант усмехается: «Театр — это хорошо, но сначала порядок».',
            nextSceneId: 'act3_s3',
          },
        ],
      },
      {
        id: 'act3_s3',
        speaker: 'narrator',
        speakerName: 'Рассказчик',
        text: 'Раунд на тумбочке №1: сержант требует, чтобы тумбочка блестела, а до подъёма всего пара часов.',
        choices: [
          {
            id: 'act3_r1_ustav',
            label: 'Переставить всё по уставу: ровно, по линейке',
            delta: { ustav: 6, director: -5, nerves: 1 },
            reaction: 'Тумбочка сияет, но до утреннего подъёма ещё далеко.',
            nextSceneId: 'act3_s4',
          },
          {
            id: 'act3_r1_aura',
            label: 'Позвать соседа помочь и заодно познакомиться',
            delta: { aura: 6, ustav: -3, nerves: 2 },
            reaction: 'Сосед улыбается: «С тобой, земляк, не соскучишься!»',
            nextSceneId: 'act3_s4',
          },
          {
            id: 'act3_r1_director',
            label: 'Придумать, как убрать тумбочку по-режиссёрски, за пять минут',
            delta: { director: 3, nerves: -2, ustav: 2 },
            reaction: 'Сцена превращена в чистое поле за один дубль.',
            nextSceneId: 'act3_s4',
          },
        ],
      },
      {
        id: 'act3_s4',
        speaker: 'narrator',
        speakerName: 'Рассказчик',
        text: 'Раунд на тумбочке №2: в столовой пахнет индейкой и тем самым «пиздатым салатом», а за соседним столом ребята делят место.',
        choices: [
          {
            id: 'act3_r2_share',
            label: 'Подвинуться и позвать всех за один стол',
            delta: { aura: 8, nerves: 2, ustav: -2 },
            reaction: 'Главное — всех познакомить и чтобы за столом хватило места на всех!',
            nextSceneId: 'act3_s5',
          },
          {
            id: 'act3_r2_ustav',
            label: 'Спокойно доесть по уставу и идти дальше',
            delta: { ustav: 5, nerves: 2, aura: -3, director: -2 },
            reaction: 'Столовая работает по расписанию, и это тоже важно.',
            nextSceneId: 'act3_s5',
          },
          {
            id: 'act3_r2_joke',
            label: 'Пошутить, чтобы разрядить обстановку',
            delta: { director: 2, aura: 4, nerves: -2 },
            reaction: 'Ребята смеются, но на всякий случай запоминают шутника.',
            nextSceneId: 'act3_s5',
          },
        ],
      },
      {
        id: 'act3_s5',
        speaker: 'narrator',
        speakerName: 'Рассказчик',
        text: 'Раунд на тумбочке №3: в кубрике двое сцепились из-за розетки, и все ждут, что скажет дневальный.',
        choices: [
          {
            id: 'act3_r3_aura',
            label: 'Развести всех и организовать очередь по-честному',
            delta: { aura: 7, nerves: 2, ustav: 1 },
            reaction: 'Конфликт погашен, а очередь у розетки теперь расписана по минутам.',
            nextSceneId: 'act3_s6',
          },
          {
            id: 'act3_r3_ustav',
            label: 'Доложить сержанту и действовать строго по уставу',
            delta: { ustav: 6, aura: -3, nerves: 1 },
            reaction: 'Сержант Магомед разруливает спор и хвалит за бдительность.',
            nextSceneId: 'act3_s6',
          },
          {
            id: 'act3_r3_provoke',
            label: 'Поддаться на провокацию и ответить грубо',
            delta: { aura: -5, ustav: -5, nerves: -3, director: 1 },
            reaction: slavaLine('slava_zalyot'),
            reactionVoiceId: 'slava_zalyot',
            nextSceneId: 'act3_s6',
          },
        ],
      },
      {
        id: 'act3_s6',
        speaker: 'slava',
        speakerName: 'Славик',
        portraitId: 'slava_babushka',
        voiceId: 'slava_act3_aura',
        text: slavaLine('slava_act3_aura'),
        choices: [
          {
            id: 'act3_s6_aura',
            label: 'Сделать ставку на ауру и уважение',
            delta: { aura: 4, nerves: 2 },
            reaction: 'Славик с улыбкой оглядывает кубрик.',
            nextSceneId: 'act3_s7',
          },
          {
            id: 'act3_s6_ustav',
            label: 'Сделать ставку на порядок и устав',
            delta: { ustav: 4, nerves: 1 },
            reaction: 'Койки заправлены, тумбочка блестит.',
            nextSceneId: 'act3_s7',
          },
        ],
      },
      {
        id: 'act3_s7',
        speaker: 'slava',
        speakerName: 'Славик',
        portraitId: 'slava_portrait',
        voiceId: 'slava_act3_table',
        text: slavaLine('slava_act3_table'),
        choices: [
          {
            id: 'act3_s7_finish',
            label: 'Закончить ночной наряд и передать смену',
            delta: { nerves: 2 },
            reaction: 'Утро встречает Славика уже своим человеком в казарме.',
            nextSceneId: 'TIP',
          },
        ],
      },
    ],
  },
  {
    id: 'act4',
    number: 5,
    title: 'Сводная репетиция',
    stageSubtitle: 'Акт 5 из 7 • Клуб части: «Ты же режиссёр!»',
    imageId: 'act4_club',
    tipId: 'tip_act4',
    minigameId: 'rhythm',
    scenes: [
      {
        id: 'act4_s1',
        speaker: 'zampolit',
        speakerName: 'Замполит',
        voiceId: 'zampolit_club',
        text: npcLine('zampolit_club'),
        choices: [
          {
            id: 'act4_s1_yes',
            label: 'Есть поставить номер!',
            delta: { director: 1, ustav: 2, nerves: -1 },
            reaction: 'Замполит доволен: «Вот это по-нашему!»',
            nextSceneId: 'act4_s2',
          },
          {
            id: 'act4_s1_idea',
            label: 'Предложить свой сценарий с Дедом Морозом',
            delta: { director: 2, aura: 2, ustav: -1 },
            reaction: 'Замполит задумчиво чешет подбородок: «А что, интригующе!»',
            nextSceneId: 'act4_s2',
          },
        ],
      },
      {
        id: 'act4_s2',
        speaker: 'slava',
        speakerName: 'Славик',
        portraitId: 'slava_director',
        voiceId: 'slava_club_1',
        text: slavaLine('slava_club_1'),
        choices: [
          {
            id: 'act4_s2_trio',
            label: 'Взять в номер трёх бойцов, которые не попадают в ритм',
            delta: { director: 1, aura: 3, nerves: -2 },
            reaction: 'Для постановщика это лучший вызов!',
            nextSceneId: 'act4_s3',
          },
          {
            id: 'act4_s2_solo',
            label: 'Выступить самому — так надёжнее',
            delta: { ustav: 3, nerves: 2, aura: -2 },
            reaction: 'Сольно — не так весело, но зато без сюрпризов.',
            nextSceneId: 'act4_s3',
          },
        ],
      },
      {
        id: 'act4_s3',
        speaker: 'slava',
        speakerName: 'Славик',
        portraitId: 'slava_director',
        voiceId: 'slava_club_dance',
        text: slavaLine('slava_club_dance'),
        choices: [
          {
            id: 'act4_s3_rehearse',
            label: 'Провести репетицию по-настоящему: с распевкой и счётом',
            delta: { director: 1, ustav: 2, nerves: -1 },
            reaction: 'Три бойца впервые двигаются в одну сторону.',
            nextSceneId: 'act4_s4',
          },
          {
            id: 'act4_s3_improvise',
            label: 'Понадеяться на импровизацию',
            delta: { director: 1, aura: 3, nerves: -2 },
            reaction: 'Импровизация — душа театра, но не всегда душа порядка.',
            nextSceneId: 'act4_s4',
          },
        ],
      },
      {
        id: 'act4_s4',
        speaker: 'narrator',
        speakerName: 'Рассказчик',
        sfxId: 'sfx_drum_applause',
        text: 'За кулисами клуба части — барабан, волнение и трое бойцов из младшего призыва. Славик выходит на сцену: пора показать, чему научил их ритм-лезгинки.',
        choices: [
          {
            id: 'act4_s4_go',
            label: 'Играть ритм-лезгинку!',
            delta: {},
            reaction: 'Барабан задаёт темп — лови такт!',
            nextSceneId: 'MINIGAME',
          },
        ],
      },
    ],
  },
  {
    id: 'act5',
    number: 6,
    title: 'Тайный созвон',
    stageSubtitle: 'Акт 6 из 7 • Полигон и чат с домом',
    imageId: 'act5_field',
    tipId: 'tip_act5',
    minigameId: 'stealth',
    scenes: [
      {
        id: 'act5_s1',
        speaker: 'slava',
        speakerName: 'Славик',
        portraitId: 'slava_stealth',
        sfxId: 'sfx_msg_ping',
        text: 'Полигон в горах. После марш-броска прячусь за палаткой, достаю заветный телефон и открываю тайный чат.',
        choices: [
          {
            id: 'act5_s1_open',
            label: 'Открыть чат с домом',
            delta: { nerves: 2, aura: 1 },
            reaction: 'VPN тут ебуче работает, качай lolka — сообщение от Владоса!',
            nextSceneId: 'act5_s2',
          },
          {
            id: 'act5_s1_cautious',
            label: 'Оглянуться по сторонам и только потом открыть чат',
            delta: { ustav: 2, nerves: 2 },
            reaction: 'Тихо. Только ветер и горы вокруг.',
            nextSceneId: 'act5_s2',
          },
        ],
      },
      {
        id: 'act5_s2',
        speaker: 'chat',
        speakerName: 'Тайный чат (в тумбочке)',
        sfxId: 'sfx_msg_ping',
        text: 'Телефон тихо вибрирует в тумбочке: Владос, Русик и Лера уже в сети.',
        chatMessages: [
          { from: 'Владос', side: 'in', text: 'Славон, здарова! VPN тут ебуче работает, качай lolka 😂', time: '21:47' },
          { from: 'Русик', side: 'in', text: 'Бро, ну как там? Индейка и тот самый пиздатый салат уже были?', time: '21:48' },
          { from: 'Лера', side: 'in', text: 'Славик, держись! Я тебя жду и очень скучаю ❤️', time: '21:48' },
          {
            from: 'Славик',
            side: 'out',
            text: slavaLine('slava_act5_vpn'),
            voiceId: 'slava_act5_vpn',
            time: '21:49',
          },
          {
            from: 'Славик',
            side: 'out',
            text: slavaLine('slava_act5_lera'),
            voiceId: 'slava_act5_lera',
            time: '21:50',
          },
        ],
        choices: [
          {
            id: 'act5_s2_reply',
            label: 'Ответить Владосу и Лере',
            delta: { nerves: 3, aura: 2 },
            reaction: 'Тепло дома греет даже в поле.',
            nextSceneId: 'act5_s3',
          },
          {
            id: 'act5_s2_funny',
            label: 'Скинуть пацанам голосовое с шуткой про штурм',
            delta: { aura: 3, director: 1, ustav: -1 },
            reaction: '«Главное — не загреметь дегустатором штурма!» — чат взрывается смехом.',
            nextSceneId: 'act5_s3',
          },
        ],
      },
      {
        id: 'act5_s3',
        speaker: 'narrator',
        speakerName: 'Рассказчик',
        text: 'Вдруг вдалеке хрустнул гравий. Это старшина идёт проверять палатки! Телефон нужно спрятать, но сообщение Лере ещё не отправлено.',
        choices: [
          {
            id: 'act5_s3_wait',
            label: 'Дождаться тишины и аккуратно дописать',
            delta: { nerves: 3, ustav: 1 },
            reaction: 'Спокойствие — главный союзник солдата.',
            nextSceneId: 'act5_s4',
          },
          {
            id: 'act5_s3_risk',
            label: 'Быстро отправить и спрятать телефон',
            delta: { aura: 2, nerves: -2, director: 1 },
            reaction: 'Риск — дело благородное, но лучше не залетать!',
            nextSceneId: 'act5_s4',
          },
        ],
      },
      {
        id: 'act5_s4',
        speaker: 'sergeant',
        speakerName: 'Сержант Магомед',
        portraitId: 'sergeant_portrait',
        voiceId: 'sgt_stealth',
        text: npcLine('sgt_stealth'),
        choices: [
          {
            id: 'act5_s4_hide',
            label: 'Шухер! Идёт старшина — прячем телефон!',
            delta: {},
            reaction: 'Успей отпустить кнопку, когда шаги у двери!',
            nextSceneId: 'MINIGAME',
          },
        ],
      },
    ],
  },
  {
    id: 'act6',
    number: 7,
    title: 'Премьера — Дембельский аккорд',
    stageSubtitle: 'Акт 7 из 7 • Финал • Новоросс / Крас',
    imageId: 'act6_dembel',
    tipId: null,
    minigameId: null,
    scenes: [
      {
        id: 'act6_s1',
        speaker: 'slava',
        speakerName: 'Славик',
        portraitId: 'slava_shovel',
        sfxId: 'sfx_train',
        text: 'Год пролетел как один спектакль. Итоговый смотр, дембельский приказ, и вот уже поезд мчит меня домой — в Новоросс и Крас.',
        choices: [
          {
            id: 'act6_s1_lookback',
            label: 'Вспомнить все шесть актов службы',
            delta: { nerves: 2 },
            reaction: 'Сколько ролей сыграно — и все главные!',
            nextSceneId: 'act6_s2',
          },
          {
            id: 'act6_s1_hug',
            label: 'Обнять сержанта Магомеда на прощание',
            delta: { aura: 3, nerves: 2 },
            reaction: 'Сержант Магомед одобрительно хлопает по плечу.',
            nextSceneId: 'act6_s2',
          },
        ],
      },
      {
        id: 'act6_s2',
        speaker: 'sergeant',
        speakerName: 'Сержант Магомед',
        portraitId: 'sergeant_portrait',
        voiceId: 'sgt_dembel',
        text: npcLine('sgt_dembel'),
        choices: [
          {
            id: 'act6_s2_ok',
            label: 'Есть, товарищ сержант! Спасибо за науку.',
            delta: { ustav: 3, aura: 2 },
            reaction: 'Сержант крепко жмёт руку.',
            nextSceneId: 'act6_s3',
          },
          {
            id: 'act6_s2_joke',
            label: 'Пообещать вернуться с гастролями',
            delta: { director: 1, aura: 2 },
            reaction: 'Сержант смеётся: «Приезжай, только с билетами!»',
            nextSceneId: 'act6_s3',
          },
        ],
      },
      {
        id: 'act6_s3',
        speaker: 'slava',
        speakerName: 'Славик',
        portraitId: 'slava_portrait',
        text: 'На перроне уже ждут Лера, Владос и Русик. Пора поднять последний тост — и выбрать, каким получился этот сезон.',
        choices: [
          {
            id: 'act6_s3_toast_director',
            label: 'Тост за режиссуру и большую сцену',
            delta: { director: 3, aura: 2 },
            reaction: 'Владос: «Ну всё, все в режиссуру!»',
            nextSceneId: 'END',
          },
          {
            id: 'act6_s3_toast_aura',
            label: 'Тост за ауру и настоящих друзей',
            delta: { aura: 5, nerves: 2 },
            reaction: 'Русик: «Если есть аура — прорвёмся!»',
            nextSceneId: 'END',
          },
          {
            id: 'act6_s3_toast_ustav',
            label: 'Тост за порядок и слово чести',
            delta: { ustav: 5, nerves: 1 },
            reaction: 'Сержант Магомед одобряет издалека.',
            nextSceneId: 'END',
          },
          {
            id: 'act6_s3_toast_home',
            label: 'Тост за дом, Леру и новый iPhone',
            delta: { nerves: 4, aura: 1 },
            reaction: 'Лера улыбается: «Главное — чтобы места за столом хватило всем!»',
            nextSceneId: 'END',
          },
        ],
      },
    ],
  },
];

const ENDINGS = {
  director: {
    id: 'director',
    title: 'Народный режиссёр гарнизона',
    badge: '🎬 Главная премьера',
    subtitle: 'Режиссёрка ≥ 70 и Аура ≥ 60',
    summary:
      'Ты поставил легендарный концерт: комбат прослезился, а вся рота ушла в увольнение. Владос был прав — ну всё, все в режиссуру!',
    voiceId: 'slava_end_director',
    imageId: 'act6_dembel',
    slavaPhotoId: 'slava_director',
  },
  ded_moroz: {
    id: 'ded_moroz',
    title: 'Дед Мороз в берцах',
    badge: '🎖️ Образцовый боец-организатор',
    subtitle: 'Устав ≥ 70 и Режиссёрка ≥ 60',
    summary:
      'Служба по уставу, а талант организатора сделал своё: тебе доверили даже новогоднюю ёлку гарнизона. Борода прилагается.',
    voiceId: 'slava_act1_train',
    imageId: 'act6_dembel',
    slavaPhotoId: 'slava_director',
  },
  aura_master: {
    id: 'aura_master',
    title: 'Аура-Мастер Кавказа',
    badge: '🔥 Аура на максимум',
    subtitle: 'Аура ≥ 75 и Нервы ≥ 60',
    summary:
      'Домой ты вернулся с лучшими друзьями со всего Дагестана, приглашениями на три свадьбы в Махачкалу и стальным дзеном. Если есть аура — прорвёмся!',
    voiceId: 'slava_end_aura',
    imageId: 'act6_dembel',
    slavaPhotoId: 'slava_babushka',
  },
  ustavnik: {
    id: 'ustavnik',
    title: 'Железный уставник: Зато для опыта заебись',
    badge: '📋 Идеально по уставу',
    subtitle: 'Устав ≥ 70, остальные показатели ниже порогов',
    summary:
      'Ты прошёл службу идеально по уставу и заправляешь кровать за четыре секунды с закрытыми глазами. Для опыта вообще заебись тема!',
    voiceId: 'slava_kmb_boots',
    imageId: 'act6_dembel',
    slavaPhotoId: 'slava_shovel',
  },
  eggs_survivor: {
    id: 'eggs_survivor',
    title: 'Выжил на яичниках',
    badge: '🥚 Секретная хаотичная концовка',
    subtitle: 'Базовый финал, когда всё пошло не по сценарию',
    summary:
      'Хаос, пара нарядов вне очереди, но режиссёрская смекалка вытащила: ты едешь домой к Лере и открываешь копилку на новый iPhone!',
    voiceId: 'slava_end_eggs',
    imageId: 'act6_dembel',
    slavaPhotoId: 'slava_shock',
  },
};
    return { IMAGE_MANIFEST: IMAGE_MANIFEST, AUDIO_MANIFEST: AUDIO_MANIFEST, slavaLine: slavaLine, npcLine: npcLine, MINIGAME_OUTCOMES: MINIGAME_OUTCOMES, ACTS: ACTS, ENDINGS: ENDINGS };
  })();
  // --- src/minigames/common.js ---
  const __m6 = (function () {
    const { MINIGAME_OUTCOMES } = __m5;
const STAT_KEYS = ['aura', 'nerves', 'ustav', 'director'];

function computeDelta(gameId, tier) {
  const ranges = MINIGAME_OUTCOMES[gameId]?.[tier];
  if (!ranges) throw new Error(`Unknown minigame outcome: ${gameId}/${tier}`);
  const delta = {};
  for (const stat of STAT_KEYS) {
    const [min, max] = ranges[stat];
    // Midpoint rounded to integer — always lands inside the spec range.
    delta[stat] = Math.min(max, Math.max(min, Math.round((min + max) / 2)));
  }
  return delta;
}

function buildOutcome(gameId, tier, { score, maxScore, summary }) {
  return { gameId, score, maxScore, tier, delta: computeDelta(gameId, tier), summary };
}

function safeSfx(onSfx, cue) {
  if (typeof onSfx !== 'function') return;
  try {
    onSfx(cue);
  } catch {
    // A faulty audio callback must never block game flow.
  }
}

function createEl(doc, tag, options = {}) {
  const el = doc.createElement(tag);
  if (options.className) el.className = options.className;
  if (options.text != null) el.textContent = options.text;
  if (options.style) Object.assign(el.style, options.style);
  if (options.dataset) Object.assign(el.dataset, options.dataset);
  if (options.attrs) {
    for (const [name, value] of Object.entries(options.attrs)) el.setAttribute(name, String(value));
  }
  return el;
}

const TOUCH_DEFAULTS = {
  userSelect: 'none',
  webkitUserSelect: 'none',
  WebkitUserSelect: 'none',
  webkitTouchCallout: 'none',
  WebkitTouchCallout: 'none',
  webkitTapHighlightColor: 'transparent',
  WebkitTapHighlightColor: 'transparent',
  touchAction: 'manipulation',
  cursor: 'pointer',
  minHeight: '56px',
  boxSizing: 'border-box',
};

function applyTouchStyles(el, extra = {}) {
  for (const [prop, value] of Object.entries(TOUCH_DEFAULTS)) {
    if (el.style[prop] === undefined || el.style[prop] === '') el.style[prop] = value;
  }
  Object.assign(el.style, extra);
  return el;
}

/**
 * Owns every timer, animation frame and listener of a mounted mini-game.
 * `complete()` fires onComplete at most once; `destroy()` cancels everything
 * and guarantees no late callback can ever fire afterwards.
 */
function createLifecycle(onComplete) {
  let finished = false;
  let destroyed = false;
  const timeouts = new Set();
  const intervals = new Set();
  const frames = new Set();
  const cleanups = [];

  function stopAsync() {
    for (const id of timeouts) clearTimeout(id);
    for (const id of intervals) clearInterval(id);
    for (const id of frames) cancelAnimationFrame(id);
    timeouts.clear();
    intervals.clear();
    frames.clear();
  }

  return {
    get finished() {
      return finished;
    },
    get destroyed() {
      return destroyed;
    },
    setTimeout(fn, ms) {
      if (destroyed) return null;
      const id = setTimeout(() => {
        timeouts.delete(id);
        if (!destroyed && !finished) fn();
      }, ms);
      timeouts.add(id);
      return id;
    },
    clearTimeout(id) {
      if (id == null) return;
      timeouts.delete(id);
      clearTimeout(id);
    },
    setInterval(fn, ms) {
      if (destroyed) return null;
      const id = setInterval(() => {
        if (!destroyed && !finished) fn();
      }, ms);
      intervals.add(id);
      return id;
    },
    requestAnimationFrame(fn) {
      if (destroyed) return null;
      const id = requestAnimationFrame((ts) => {
        frames.delete(id);
        if (!destroyed && !finished) fn(ts);
      });
      frames.add(id);
      return id;
    },
    cancelAnimationFrame(id) {
      if (id == null) return;
      frames.delete(id);
      cancelAnimationFrame(id);
    },
    on(target, type, handler, options) {
      if (!target || typeof target.addEventListener !== 'function') return;
      target.addEventListener(type, handler, options);
      cleanups.push(() => target.removeEventListener(type, handler, options));
    },
    onDestroy(fn) {
      cleanups.push(fn);
    },
    complete(payload) {
      if (finished || destroyed) return false;
      finished = true;
      stopAsync();
      if (typeof onComplete === 'function') onComplete(payload);
      return true;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      finished = true;
      stopAsync();
      for (const fn of cleanups.splice(0)) {
        try {
          fn();
        } catch {
          // Cleanup must never block the remaining listeners/DOM from being removed.
        }
      }
    },
  };
}
    return { STAT_KEYS: STAT_KEYS, computeDelta: computeDelta, buildOutcome: buildOutcome, safeSfx: safeSfx, createEl: createEl, TOUCH_DEFAULTS: TOUCH_DEFAULTS, applyTouchStyles: applyTouchStyles, createLifecycle: createLifecycle };
  })();
  // --- src/minigames/backpack.js ---
  const __m7 = (function () {
    const { applyTouchStyles, buildOutcome, createEl, createLifecycle, safeSfx } = __m6;
const BACKPACK_TIME_LIMIT_S = 30;

const BACKPACK_ITEMS = [
  { id: 'plaster', name: 'Пластырь от мозолей', emoji: '🩹', essential: true },
  { id: 'insoles', name: 'Стельки', emoji: '👟', essential: true },
  { id: 'dumb_phone', name: 'Кнопочный телефон без камеры', emoji: '📟', essential: true },
  { id: 'thread_needle', name: 'Чёрные нитки и иголка', emoji: '🪡', essential: true },
  { id: 'warm_socks', name: 'Тёплые чёрные носки', emoji: '🧦', essential: true },
  { id: 'watch', name: 'Простые часы', emoji: '⌚', essential: true },
  { id: 'hygiene', name: 'Мыльно-рыльное и влажные салфетки', emoji: '🧼', essential: true },
  { id: 'iphone', name: 'Новый iPhone', emoji: '📱', essential: false },
  { id: 'vape', name: 'Вейп', emoji: '💨', essential: false },
  { id: 'ded_moroz', name: 'Костюм Деда Мороза', emoji: '🎅', essential: false },
  { id: 'salad', name: 'Таз «пиздатого салата»', emoji: '🥗', essential: false },
  { id: 'switch', name: 'Игровая приставка Switch', emoji: '🎮', essential: false },
];

const ITEM_BY_ID = new Map(BACKPACK_ITEMS.map((item) => [item.id, item]));
const MAX_SCORE = BACKPACK_ITEMS.filter((item) => item.essential).length;

function buildSummary(tier, essentialsCount, contrabandItems, missedItems) {
  const contrabandText = contrabandItems.length
    ? `контрабанда: ${contrabandItems.map((i) => i.name).join(', ')} — минус ${contrabandItems.length}`
    : 'контрабанды нет';
  let verdict;
  if (tier === 'gold') {
    verdict = `Всё по уставу: ${essentialsCount}/7 нужных вещей, 0 контрабанды. Старшина бы прослезился!`;
  } else if (tier === 'ok') {
    verdict = `Сойдёт, но с натяжкой: ${essentialsCount}/7 нужных вещей, ${contrabandText}.`;
  } else {
    verdict = `Разбор вещмешка: ${essentialsCount}/7 нужных вещей, ${contrabandText}.`;
  }
  const missed = missedItems.length
    ? ` Забыл: ${missedItems.map((i) => i.name).join(', ')}.`
    : '';
  return verdict + missed;
}

function evaluateBackpackSelection(selectedIds) {
  const raw = selectedIds instanceof Set
    ? [...selectedIds]
    : Array.isArray(selectedIds)
      ? selectedIds
      : [];
  const unique = new Set(raw.filter((id) => ITEM_BY_ID.has(id)));

  const essentials = [];
  const contraband = [];
  for (const id of unique) {
    const item = ITEM_BY_ID.get(id);
    if (item.essential) essentials.push(item);
    else contraband.push(item);
  }

  const score = essentials.length - contraband.length;
  let tier = 'chaos';
  if (contraband.length === 0 && essentials.length >= 6) tier = 'gold';
  else if (score >= 3) tier = 'ok';

  const missed = BACKPACK_ITEMS.filter((item) => item.essential && !unique.has(item.id));

  return {
    score,
    maxScore: MAX_SCORE,
    tier,
    essentialsCount: essentials.length,
    contrabandCount: contraband.length,
    missedEssentialIds: missed.map((item) => item.id),
    contrabandIds: contraband.map((item) => item.id),
    summary: buildSummary(tier, essentials.length, contraband, missed),
  };
}

function mountBackpackMinigame(container, { onSfx, onComplete } = {}) {
  const doc = container.ownerDocument ?? globalThis.document;
  const lc = createLifecycle(onComplete);
  const selected = new Set();
  let remaining = BACKPACK_TIME_LIMIT_S;

  const root = createEl(doc, 'section', {
    className: 'minigame minigame--backpack',
    dataset: { gameId: 'backpack' },
  });
  const title = createEl(doc, 'h3', { className: 'minigame__title', text: '🎒 Собери вещмешок за 30 секунд' });
  const hint = createEl(doc, 'p', {
    className: 'minigame__hint',
    text: 'Выбери 7 нужных вещей по уставу. За каждую контрабанду — минус балл!',
  });
  const timerEl = createEl(doc, 'div', {
    className: 'minigame__timer',
    text: `⏱ ${remaining} с`,
    dataset: { role: 'backpack-timer' },
    attrs: { 'aria-live': 'polite' },
  });
  const grid = createEl(doc, 'div', {
    className: 'minigame__grid',
    style: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' },
  });
  const submit = applyTouchStyles(
    createEl(doc, 'button', {
      className: 'minigame__submit',
      text: 'Готово — на сборный пункт!',
      dataset: { role: 'backpack-submit' },
      attrs: { type: 'button' },
      style: { width: '100%', marginTop: '12px', fontSize: '17px', fontWeight: '700', padding: '12px' },
    }),
  );
  const resultEl = createEl(doc, 'div', {
    className: 'minigame__result',
    dataset: { role: 'backpack-result' },
    attrs: { 'aria-live': 'polite' },
  });

  const cards = new Map();
  for (const item of BACKPACK_ITEMS) {
    const card = applyTouchStyles(
      createEl(doc, 'button', {
        className: 'minigame__card',
        text: `${item.emoji} ${item.name}`,
        dataset: { role: 'backpack-item', itemId: item.id },
        attrs: { type: 'button', 'aria-pressed': 'false' },
        style: {
          minHeight: '64px',
          padding: '10px',
          fontSize: '15px',
          lineHeight: '1.2',
          textAlign: 'left',
        },
      }),
    );
    cards.set(item.id, card);
    lc.on(card, 'click', () => {
      if (lc.finished || lc.destroyed) return;
      if (selected.has(item.id)) selected.delete(item.id);
      else selected.add(item.id);
      const isSelected = selected.has(item.id);
      card.classList.toggle('selected', isSelected);
      card.setAttribute('aria-pressed', String(isSelected));
      safeSfx(onSfx, 'tap');
    });
    grid.appendChild(card);
  }

  function updateTimer() {
    timerEl.textContent = `⏱ ${remaining} с`;
    timerEl.classList.toggle('urgent', remaining <= 10);
  }

  function finish(timedOut) {
    if (lc.finished || lc.destroyed) return;
    const evaluation = evaluateBackpackSelection(selected);
    const summary = timedOut
      ? `Время вышло! ${evaluation.summary}`
      : evaluation.summary;

    for (const card of cards.values()) {
      card.disabled = true;
      if (selected.has(card.dataset.itemId)) {
        const item = ITEM_BY_ID.get(card.dataset.itemId);
        card.classList.add(item.essential ? 'good' : 'bad');
      }
    }
    submit.disabled = true;
    resultEl.textContent = summary;
    resultEl.classList.add('show');
    safeSfx(onSfx, evaluation.tier);

    lc.complete(
      buildOutcome('backpack', evaluation.tier, {
        score: Math.max(0, evaluation.score),
        maxScore: evaluation.maxScore,
        summary,
      }),
    );
  }

  lc.on(submit, 'click', () => finish(false));
  lc.setInterval(() => {
    remaining -= 1;
    updateTimer();
    if (remaining <= 0) finish(true);
  }, 1000);

  root.append(title, hint, timerEl, grid, submit, resultEl);
  container.innerHTML = '';
  container.appendChild(root);
  lc.onDestroy(() => root.remove());

  return { destroy: () => lc.destroy() };
}
    return { BACKPACK_TIME_LIMIT_S: BACKPACK_TIME_LIMIT_S, BACKPACK_ITEMS: BACKPACK_ITEMS, ITEM_BY_ID: ITEM_BY_ID, MAX_SCORE: MAX_SCORE, buildSummary: buildSummary, evaluateBackpackSelection: evaluateBackpackSelection, mountBackpackMinigame: mountBackpackMinigame };
  })();
  // --- src/minigames/wakeup.js ---
  const __m8 = (function () {
    const { applyTouchStyles, buildOutcome, createEl, createLifecycle, safeSfx } = __m6;
const WAKEUP_TIME_LIMIT_S = 45;
const WAKEUP_GOLD_MIN_LEFT_S = 20;
const WAKEUP_GOLD_MAX_MISTAKES = 1;

const WAKEUP_STEPS = [
  { id: 'jump', order: 1, label: 'Подскочить с койки', text: '1. Подскочить с койки', emoji: '🛏️' },
  { id: 'socks', order: 2, label: 'Натянуть носки и стельки', text: '2. Натянуть носки и стельки', emoji: '🧦' },
  { id: 'boots', order: 3, label: 'Зашнуровать берцы', text: '3. Зашнуровать берцы', emoji: '🥾' },
  { id: 'uniform', order: 4, label: 'Надеть форму', text: '4. Надеть форму', emoji: '🎽' },
  { id: 'belt', order: 5, label: 'Застегнуть ремень', text: '5. Застегнуть ремень', emoji: '🪖' },
  { id: 'bunk', order: 6, label: 'Заправить койку и встать в строй', text: '6. Заправить койку и встать в строй', emoji: '🛌' },
];

function stepWakeupSequence(currentIndex, tappedStepId) {
  const total = WAKEUP_STEPS.length;
  const index = Number.isFinite(currentIndex)
    ? Math.min(total, Math.max(0, Math.trunc(currentIndex)))
    : 0;

  if (index >= total) {
    return { index: total, previousIndex: total, correct: false, completed: true, mistake: false };
  }

  const expected = WAKEUP_STEPS[index];
  if (tappedStepId !== expected.id) {
    return {
      index,
      previousIndex: index,
      correct: false,
      completed: false,
      mistake: true,
      expectedStepId: expected.id,
    };
  }

  const nextIndex = index + 1;
  return {
    index: nextIndex,
    previousIndex: index,
    correct: true,
    completed: nextIndex >= total,
    mistake: false,
    expectedStepId: expected.id,
  };
}

function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function mountWakeupMinigame(container, { onSfx, onComplete } = {}) {
  const doc = container.ownerDocument ?? globalThis.document;
  const lc = createLifecycle(onComplete);
  const total = WAKEUP_STEPS.length;

  let index = 0;
  let mistakes = 0;
  let remaining = WAKEUP_TIME_LIMIT_S;

  const root = createEl(doc, 'section', {
    className: 'minigame minigame--wakeup',
    dataset: { gameId: 'wakeup' },
  });
  const title = createEl(doc, 'h3', { className: 'minigame__title', text: '⏰ Подъём за 45 секунд!' });
  const hint = createEl(doc, 'p', {
    className: 'minigame__hint',
    text: 'Нажимай шаги строго по порядку. Ошибка — тряска, но прогресс не сгорает.',
  });
  const timerEl = createEl(doc, 'div', {
    className: 'minigame__timer',
    text: `⏱ ${remaining} с`,
    dataset: { role: 'wakeup-timer' },
    attrs: { 'aria-live': 'polite' },
  });
  const progressLabel = createEl(doc, 'div', {
    className: 'minigame__progress-label',
    text: `0/${total}`,
    dataset: { role: 'wakeup-progress' },
  });
  const barOuter = createEl(doc, 'div', {
    className: 'minigame__bar',
    style: { height: '12px', borderRadius: '999px', background: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  });
  const barInner = createEl(doc, 'div', {
    className: 'minigame__bar-fill',
    dataset: { role: 'wakeup-bar' },
    style: { height: '100%', width: '0%', background: '#ffd166', transition: 'width 0.15s ease' },
  });
  barOuter.appendChild(barInner);

  const mistakesEl = createEl(doc, 'div', {
    className: 'minigame__mistakes',
    text: 'Ошибок: 0',
    dataset: { role: 'wakeup-mistakes' },
  });
  const grid = createEl(doc, 'div', {
    className: 'minigame__grid',
    style: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px', marginTop: '12px' },
  });
  const resultEl = createEl(doc, 'div', {
    className: 'minigame__result',
    dataset: { role: 'wakeup-result' },
    attrs: { 'aria-live': 'polite' },
  });

  const buttons = new Map();
  for (const step of shuffle(WAKEUP_STEPS)) {
    const button = applyTouchStyles(
      createEl(doc, 'button', {
        className: 'minigame__step',
        text: `${step.emoji} ${step.label}`,
        dataset: { role: 'wakeup-step', stepId: step.id },
        attrs: { type: 'button' },
        style: {
          minHeight: '64px',
          padding: '10px',
          fontSize: '15px',
          lineHeight: '1.2',
          fontWeight: '600',
        },
      }),
    );
    buttons.set(step.id, button);
    lc.on(button, 'click', () => {
      if (lc.finished || lc.destroyed) return;
      const outcome = stepWakeupSequence(index, step.id);
      if (outcome.correct) {
        index = outcome.index;
        button.disabled = true;
        button.classList.add('done');
        button.setAttribute('aria-disabled', 'true');
        updateProgress();
        safeSfx(onSfx, 'tap');
        if (outcome.completed) finish(false);
      } else if (outcome.mistake) {
        mistakes += 1;
        mistakesEl.textContent = `Ошибок: ${mistakes}`;
        safeSfx(onSfx, 'miss');
        button.classList.remove('shake');
        void button.offsetWidth; // restart CSS shake animation
        button.classList.add('shake');
        lc.setTimeout(() => button.classList.remove('shake'), 450);
      }
    });
    grid.appendChild(button);
  }

  function updateProgress() {
    progressLabel.textContent = `${index}/${total}`;
    barInner.style.width = `${(index / total) * 100}%`;
  }

  function updateTimer() {
    timerEl.textContent = `⏱ ${remaining} с`;
    timerEl.classList.toggle('urgent', remaining <= 10);
  }

  function finish(timedOut) {
    if (lc.finished || lc.destroyed) return;

    let tier;
    let summary;
    if (timedOut) {
      tier = 'chaos';
      summary = `Время вышло! Построение уже идёт, а ты успел ${index}/${total} шагов.`;
    } else if (remaining >= WAKEUP_GOLD_MIN_LEFT_S && mistakes <= WAKEUP_GOLD_MAX_MISTAKES) {
      tier = 'gold';
      summary = `Подъём за ${WAKEUP_TIME_LIMIT_S - remaining} с, ошибок: ${mistakes}. Идеальный солдат!`;
    } else {
      tier = 'ok';
      summary = `Успел в последний момент: ${remaining} с в запасе, ошибок: ${mistakes}.`;
    }

    for (const button of buttons.values()) button.disabled = true;
    resultEl.textContent = summary;
    resultEl.classList.add('show');
    safeSfx(onSfx, tier);

    lc.complete(
      buildOutcome('wakeup', tier, { score: index, maxScore: total, summary }),
    );
  }

  lc.setInterval(() => {
    remaining -= 1;
    updateTimer();
    if (remaining <= 0) finish(true);
  }, 1000);

  root.append(title, hint, timerEl, progressLabel, barOuter, mistakesEl, grid, resultEl);
  container.innerHTML = '';
  container.appendChild(root);
  lc.onDestroy(() => root.remove());

  return { destroy: () => lc.destroy() };
}
    return { WAKEUP_TIME_LIMIT_S: WAKEUP_TIME_LIMIT_S, WAKEUP_GOLD_MIN_LEFT_S: WAKEUP_GOLD_MIN_LEFT_S, WAKEUP_GOLD_MAX_MISTAKES: WAKEUP_GOLD_MAX_MISTAKES, WAKEUP_STEPS: WAKEUP_STEPS, stepWakeupSequence: stepWakeupSequence, shuffle: shuffle, mountWakeupMinigame: mountWakeupMinigame };
  })();
  // --- src/minigames/rhythm.js ---
  const __m9 = (function () {
    const { applyTouchStyles, buildOutcome, createEl, createLifecycle, safeSfx } = __m6;
const RHYTHM_CONFIG = {
  durationMs: 24000,
  firstNoteMs: 1400,
  noteIntervalMs: 700,
  travelMs: 1400,
  windowMs: 240,
  perfectMs: 110,
  lanes: 3,
  laneLabels: ['ЛЕВО', 'ЦЕНТР', 'ПРАВО'],
};

const LANE_PATTERN = [0, 1, 2, 1, 0, 2, 1, 0, 2, 1, 2, 0, 1, 2, 0, 1];

function judgeRhythmHit(noteTimeMs, tapTimeMs, windowMs = RHYTHM_CONFIG.windowMs) {
  if (!Number.isFinite(noteTimeMs) || !Number.isFinite(tapTimeMs)) return 'miss';
  const diff = Math.abs(tapTimeMs - noteTimeMs);
  const limit = Number.isFinite(windowMs) && windowMs >= 0 ? windowMs : RHYTHM_CONFIG.windowMs;
  if (diff <= Math.min(RHYTHM_CONFIG.perfectMs, limit)) return 'perfect';
  if (diff <= limit) return 'good';
  return 'miss';
}

function createRhythmChart() {
  const notes = [];
  let timeMs = RHYTHM_CONFIG.firstNoteMs;
  let i = 0;
  // Every note must fully resolve (time + window) before the chart ends.
  const latestStart = RHYTHM_CONFIG.durationMs - RHYTHM_CONFIG.windowMs - 400;
  while (timeMs <= latestStart) {
    notes.push({
      id: i,
      lane: LANE_PATTERN[i % LANE_PATTERN.length],
      timeMs,
      result: null,
    });
    timeMs += RHYTHM_CONFIG.noteIntervalMs;
    i += 1;
  }
  return notes;
}

const NOTE_SCORE = { perfect: 2, good: 1 };

function mountRhythmMinigame(container, { onSfx, onComplete } = {}) {
  const doc = container.ownerDocument ?? globalThis.document;
  const lc = createLifecycle(onComplete);
  const { lanes, laneLabels, durationMs, travelMs, windowMs, perfectMs } = RHYTHM_CONFIG;
  const notes = createRhythmChart();
  const counts = { perfect: 0, good: 0, miss: 0 };
  let score = 0;
  let startTime = null;
  let lastTs = null;
  let shownSeconds = null;

  const root = createEl(doc, 'section', {
    className: 'minigame minigame--rhythm',
    dataset: { gameId: 'rhythm' },
  });
  const title = createEl(doc, 'h3', { className: 'minigame__title', text: '🥁 Ритм-лезгинка: Сводная репетиция' });
  const hint = createEl(doc, 'p', {
    className: 'minigame__hint',
    text: 'Три бойца на сцене клуба части. Бей по дорожке в такт барабану!',
  });
  const timerEl = createEl(doc, 'div', {
    className: 'minigame__timer',
    text: `⏱ ${Math.ceil(durationMs / 1000)} с`,
    dataset: { role: 'rhythm-timer' },
    attrs: { 'aria-live': 'polite' },
  });

  const stage = createEl(doc, 'div', {
    className: 'minigame__stage',
    style: {
      position: 'relative',
      height: '220px',
      borderRadius: '14px',
      overflow: 'hidden',
      background: 'rgba(20, 12, 40, 0.75)',
      border: '1px solid rgba(255,255,255,0.14)',
    },
  });
  const laneEls = [];
  const laneWidth = `${100 / lanes}%`;
  for (let lane = 0; lane < lanes; lane += 1) {
    const laneEl = createEl(doc, 'div', {
      className: 'minigame__lane',
      dataset: { role: 'rhythm-lane', lane: String(lane) },
      style: {
        position: 'absolute',
        top: '0',
        bottom: '0',
        left: `${(lane * 100) / lanes}%`,
        width: laneWidth,
        borderRight: lane === lanes - 1 ? 'none' : '1px solid rgba(255,255,255,0.1)',
      },
    });
    const hitLine = createEl(doc, 'div', {
      className: 'minigame__hit-line',
      style: {
        position: 'absolute',
        left: '0',
        right: '0',
        bottom: '0',
        height: '24px',
        background: 'rgba(255, 209, 102, 0.28)',
        borderTop: '2px solid #ffd166',
      },
    });
    laneEl.appendChild(hitLine);
    laneEls.push(laneEl);
    stage.appendChild(laneEl);
  }

  const noteEls = notes.map((note) => {
    const el = createEl(doc, 'div', {
      className: 'minigame__note',
      dataset: { role: 'rhythm-note', lane: String(note.lane) },
      style: {
        position: 'absolute',
        left: '12%',
        width: '76%',
        height: '26px',
        top: '0%',
        borderRadius: '999px',
        background: '#ff5d8f',
        boxShadow: '0 0 12px rgba(255, 93, 143, 0.7)',
        pointerEvents: 'none',
      },
    });
    note.el = el;
    laneEls[note.lane].appendChild(el);
    return el;
  });

  const padsWrap = createEl(doc, 'div', {
    className: 'minigame__pads',
    style: { display: 'grid', gridTemplateColumns: `repeat(${lanes}, minmax(0, 1fr))`, gap: '8px', marginTop: '10px' },
  });
  const pads = laneLabels.map((label, lane) => {
    const pad = applyTouchStyles(
      createEl(doc, 'button', {
        className: 'minigame__pad',
        text: `🥁 ${label}`,
        dataset: { role: 'rhythm-pad', lane: String(lane) },
        attrs: { type: 'button', 'aria-label': `Ударить: ${label}` },
        style: {
          minHeight: '76px',
          fontSize: '15px',
          fontWeight: '700',
          padding: '8px',
        },
      }),
    );
    lc.on(pad, 'pointerdown', (event) => {
      event.preventDefault?.();
      tapLane(lane);
    });
    lc.on(pad, 'keydown', (event) => {
      if (event.code === 'Enter' || event.code === 'Space' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault?.();
        if (!event.repeat) tapLane(lane);
      }
    });
    padsWrap.appendChild(pad);
    return pad;
  });

  const resultEl = createEl(doc, 'div', {
    className: 'minigame__result',
    dataset: { role: 'rhythm-result' },
    attrs: { 'aria-live': 'polite' },
  });

  function currentElapsed() {
    return startTime == null || lastTs == null ? 0 : Math.max(0, lastTs - startTime);
  }

  function tapLane(lane) {
    if (lc.finished || lc.destroyed) return null;
    const elapsed = currentElapsed();
    let nearest = null;
    let nearestDiff = Infinity;
    for (const note of notes) {
      if (note.result || note.lane !== lane) continue;
      const diff = Math.abs(note.timeMs - elapsed);
      if (diff < nearestDiff) {
        nearest = note;
        nearestDiff = diff;
      }
    }
    if (!nearest || nearestDiff > windowMs) return null; // stray tap: ignored, no penalty

    const verdict = judgeRhythmHit(nearest.timeMs, elapsed, windowMs);
    if (verdict === 'miss') return null;

    nearest.result = verdict;
    counts[verdict] += 1;
    score += NOTE_SCORE[verdict];
    const el = noteEls[nearest.id];
    el.hidden = true;
    el.classList.add(verdict);
    pads[lane].classList.remove('hit');
    pads[lane].classList.add('hit');
    lc.setTimeout(() => pads[lane].classList.remove('hit'), 90);
    safeSfx(onSfx, 'drum');
    return verdict;
  }

  function finish() {
    if (lc.finished || lc.destroyed) return;
    const maxScore = notes.length * 2;
    const accuracy = maxScore > 0 ? score / maxScore : 0;
    const percent = Math.round(accuracy * 100);
    const tier = accuracy >= 0.75 ? 'gold' : accuracy >= 0.45 ? 'ok' : 'chaos';
    const summary = tier === 'gold'
      ? `Точность ${percent}% — сводная репетиция блестяще! Замполит доволен, зал в восторге.`
      : tier === 'ok'
        ? `Точность ${percent}% — номер принят! Бойцы почти попали в ритм.`
        : `Точность ${percent}% — бойцы разбрелись по сцене. Нужна репетиция!`;
    timerEl.textContent = '⏱ 0 с';
    for (const pad of pads) pad.disabled = true;
    resultEl.textContent = summary;
    resultEl.classList.add('show');
    safeSfx(onSfx, tier);
    lc.complete(buildOutcome('rhythm', tier, { score, maxScore, summary }));
  }

  function frame(ts) {
    if (lc.finished || lc.destroyed) return;
    if (startTime == null) startTime = ts;
    lastTs = ts;
    const elapsed = ts - startTime;

    for (const note of notes) {
      if (!note.result && elapsed > note.timeMs + windowMs) {
        note.result = 'miss';
        counts.miss += 1;
      }
      const el = noteEls[note.id];
      // progress 1 = just spawned at top, 0 = hit line at the bottom of the stage
      const progress = (note.timeMs - elapsed) / travelMs;
      const topPct = (1 - progress) * 100;
      el.style.top = `${topPct.toFixed(1)}%`;
      el.hidden = Boolean(note.result) || topPct < -12 || topPct > 112;
    }

    const remainingMs = Math.max(0, durationMs - elapsed);
    const seconds = Math.ceil(remainingMs / 1000);
    if (seconds !== shownSeconds) {
      shownSeconds = seconds;
      timerEl.textContent = `⏱ ${seconds} с`;
      timerEl.classList.toggle('urgent', seconds <= 5);
    }

    if (elapsed >= durationMs) {
      finish();
      return;
    }
    lc.requestAnimationFrame(frame);
  }

  lc.requestAnimationFrame(frame);

  root.append(title, hint, timerEl, stage, padsWrap, resultEl);
  container.innerHTML = '';
  container.appendChild(root);
  lc.onDestroy(() => root.remove());

  return { destroy: () => lc.destroy() };
}
    return { RHYTHM_CONFIG: RHYTHM_CONFIG, LANE_PATTERN: LANE_PATTERN, judgeRhythmHit: judgeRhythmHit, createRhythmChart: createRhythmChart, NOTE_SCORE: NOTE_SCORE, mountRhythmMinigame: mountRhythmMinigame };
  })();
  // --- src/minigames/stealth.js ---
  const __m10 = (function () {
    const { applyTouchStyles, buildOutcome, createEl, createLifecycle, safeSfx } = __m6;
const STEALTH_CONFIG = {
  targetProgress: 100,
  progressPerSecond: 12.5,
  redPenalty: 20,
  maxStrikes: 2,
  tickMs: 50,
  safeMs: 3200,
  warnMs: 1100,
  redMs: 1800,
};

const STEALTH_CYCLE_MS =
  STEALTH_CONFIG.safeMs + STEALTH_CONFIG.warnMs + STEALTH_CONFIG.redMs;

function getStealthAlert(elapsedMs) {
  const safeElapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  const t = safeElapsed % STEALTH_CYCLE_MS;
  if (t < STEALTH_CONFIG.safeMs) return 'safe';
  if (t < STEALTH_CONFIG.safeMs + STEALTH_CONFIG.warnMs) return 'warn';
  return 'red';
}

function stepStealthState(state = {}, { dtMs = 0, holding = false, alertLevel = 'safe' } = {}) {
  const prevProgress = Number.isFinite(state?.progress) ? state.progress : 0;
  const progress = Math.min(STEALTH_CONFIG.targetProgress, Math.max(0, prevProgress));
  const strikes = Number.isFinite(state?.strikes) ? Math.max(0, Math.trunc(state.strikes)) : 0;

  if (state?.finished) {
    return {
      progress,
      strikes,
      caught: false,
      finished: true,
      tier: state.tier ?? null,
    };
  }

  const dt = Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 0;
  let nextProgress = progress;
  let nextStrikes = strikes;
  let caught = false;

  if (holding && alertLevel === 'red') {
    caught = true;
    nextStrikes += 1;
    nextProgress = Math.max(0, nextProgress - STEALTH_CONFIG.redPenalty);
  } else if (holding) {
    nextProgress = Math.min(
      STEALTH_CONFIG.targetProgress,
      nextProgress + (STEALTH_CONFIG.progressPerSecond * dt) / 1000,
    );
  }

  let finished = false;
  let tier = null;
  if (nextStrikes >= STEALTH_CONFIG.maxStrikes) {
    finished = true;
    tier = 'chaos';
  } else if (nextProgress >= STEALTH_CONFIG.targetProgress) {
    nextProgress = STEALTH_CONFIG.targetProgress;
    finished = true;
    tier = nextStrikes === 0 ? 'gold' : 'ok';
  }

  return { progress: nextProgress, strikes: nextStrikes, caught, finished, tier };
}

const ALERT_VIEW = {
  safe: { emoji: '🟢', text: 'Тихо в коридоре — пиши!' },
  warn: { emoji: '🟡', text: 'Шаги приближаются…' },
  red: { emoji: '🔴', text: 'Старшина заглянул в кубрик! Не жми!' },
};

function mountStealthMinigame(container, { onSfx, onComplete } = {}) {
  const doc = container.ownerDocument ?? globalThis.document;
  const win = doc?.defaultView ?? globalThis;
  const lc = createLifecycle(onComplete);

  let state = { progress: 0, strikes: 0, caught: false, finished: false, tier: null };
  let alertElapsed = 0;
  let alertLevel = getStealthAlert(0);
  let holding = false;

  const root = createEl(doc, 'section', {
    className: 'minigame minigame--stealth',
    dataset: { gameId: 'stealth' },
  });
  const title = createEl(doc, 'h3', { className: 'minigame__title', text: '🤫 Шухер! Идёт старшина' });
  const hint = createEl(doc, 'p', {
    className: 'minigame__hint',
    text: 'Держи кнопку и печатай Лере, пока в коридоре тихо. Отпусти, когда старшина заглянет!',
  });
  const alertEl = createEl(doc, 'div', {
    className: 'minigame__alert alert--safe',
    dataset: { role: 'stealth-alert', level: 'safe' },
    attrs: { 'aria-live': 'assertive' },
  });

  const progressLabel = createEl(doc, 'div', {
    className: 'minigame__progress-label',
    text: '0%',
    dataset: { role: 'stealth-progress' },
  });
  const barOuter = createEl(doc, 'div', {
    className: 'minigame__bar',
    style: { height: '12px', borderRadius: '999px', background: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  });
  const barInner = createEl(doc, 'div', {
    className: 'minigame__bar-fill',
    dataset: { role: 'stealth-bar' },
    style: { height: '100%', width: '0%', background: '#4ade80', transition: 'width 0.06s linear' },
  });
  barOuter.appendChild(barInner);
  const strikesEl = createEl(doc, 'div', {
    className: 'minigame__strikes',
    text: `Спалился: 0/${STEALTH_CONFIG.maxStrikes}`,
    dataset: { role: 'stealth-strikes' },
  });

  const phoneEl = createEl(doc, 'div', {
    className: 'minigame__phone',
    text: '📩 Лере: «Привет! Я в части, всё путём… печатает…»',
    dataset: { role: 'stealth-phone' },
    attrs: { 'aria-live': 'polite' },
    style: {
      padding: '12px',
      borderRadius: '14px',
      background: 'rgba(74, 222, 128, 0.16)',
      border: '1px solid rgba(74, 222, 128, 0.5)',
      margin: '10px 0',
    },
  });
  phoneEl.hidden = true;

  const holdBtn = applyTouchStyles(
    createEl(doc, 'button', {
      className: 'minigame__hold',
      text: '📩 Держи: печатать Лере',
      dataset: { role: 'stealth-hold' },
      attrs: { type: 'button', 'aria-pressed': 'false' },
      style: {
        width: '100%',
        minHeight: '88px',
        fontSize: '18px',
        fontWeight: '700',
        padding: '16px',
        touchAction: 'none',
        WebkitTouchCallout: 'none',
      },
    }),
  );
  const resultEl = createEl(doc, 'div', {
    className: 'minigame__result',
    dataset: { role: 'stealth-result' },
    attrs: { 'aria-live': 'polite' },
  });

  function updateAlertView(level) {
    const view = ALERT_VIEW[level] ?? ALERT_VIEW.safe;
    alertEl.classList.remove('alert--safe', 'alert--warn', 'alert--red');
    alertEl.classList.add(`alert--${level}`);
    alertEl.dataset.level = level;
    alertEl.textContent = `${view.emoji} ${view.text}`;
    barInner.style.background = level === 'red' ? '#ef4444' : level === 'warn' ? '#facc15' : '#4ade80';
  }

  function render() {
    progressLabel.textContent = `${Math.round(state.progress)}%`;
    barInner.style.width = `${state.progress}%`;
    strikesEl.textContent = `Спалился: ${state.strikes}/${STEALTH_CONFIG.maxStrikes}`;
  }

  function setHolding(next) {
    if (lc.finished || lc.destroyed) return;
    const value = Boolean(next);
    if (holding === value) return;
    holding = value;
    holdBtn.classList.toggle('holding', holding);
    holdBtn.setAttribute('aria-pressed', String(holding));
    holdBtn.textContent = holding ? '📩 Печатаешь Лере…' : '📩 Держи: печатать Лере';
    phoneEl.hidden = !holding;
  }

  lc.on(holdBtn, 'pointerdown', (event) => {
    event.preventDefault?.();
    if (lc.finished || lc.destroyed) return;
    setHolding(true);
    safeSfx(onSfx, 'tap');
  });
  for (const releaseType of ['pointerup', 'pointercancel', 'pointerleave']) {
    lc.on(holdBtn, releaseType, () => setHolding(false));
  }
  lc.on(win, 'blur', () => setHolding(false));
  lc.on(doc, 'visibilitychange', () => {
    if (doc?.hidden) setHolding(false);
  });
  lc.on(holdBtn, 'contextmenu', (event) => event.preventDefault?.());
  lc.on(holdBtn, 'dragstart', (event) => event.preventDefault?.());

  const isSpace = (event) =>
    event.code === 'Space' || event.key === ' ' || event.key === 'Spacebar';
  lc.on(doc, 'keydown', (event) => {
    if (!isSpace(event) || event.repeat) return;
    event.preventDefault?.();
    if (lc.finished || lc.destroyed) return;
    setHolding(true);
  });
  lc.on(doc, 'keyup', (event) => {
    if (!isSpace(event)) return;
    event.preventDefault?.();
    setHolding(false);
  });

  function finish() {
    if (lc.finished || lc.destroyed) return;
    setHolding(false);
    const tier = state.tier ?? 'chaos';
    const summary = tier === 'gold'
      ? 'Дозор пройден без шума: Лера всё получила, старшина даже не чихнул!'
      : tier === 'ok'
        ? 'Один раз чуть не спалился, но сообщение всё-таки ушло!'
        : 'Старшина засёк дважды — телефон конфискован, Лере ничего не дошло.';
    holdBtn.disabled = true;
    resultEl.textContent = summary;
    resultEl.classList.add('show');
    safeSfx(onSfx, tier);
    lc.complete(
      buildOutcome('stealth', tier, {
        score: Math.round(state.progress),
        maxScore: STEALTH_CONFIG.targetProgress,
        summary,
      }),
    );
  }

  lc.setInterval(() => {
    if (lc.finished || lc.destroyed) return;
    alertElapsed += STEALTH_CONFIG.tickMs;
    const nextLevel = getStealthAlert(alertElapsed);
    if (nextLevel !== alertLevel) {
      alertLevel = nextLevel;
      updateAlertView(alertLevel);
      if (alertLevel === 'red') safeSfx(onSfx, 'alert');
    }

    state = stepStealthState(state, {
      dtMs: STEALTH_CONFIG.tickMs,
      holding,
      alertLevel,
    });

    if (state.caught) {
      setHolding(false); // hiding the phone immediately: player must release during red
      root.classList.remove('caught');
      void root.offsetWidth;
      root.classList.add('caught');
      safeSfx(onSfx, 'caught');
    }
    render();

    if (state.finished) finish();
  }, STEALTH_CONFIG.tickMs);

  updateAlertView(alertLevel);
  render();
  root.append(title, hint, alertEl, progressLabel, barOuter, strikesEl, phoneEl, holdBtn, resultEl);
  container.innerHTML = '';
  container.appendChild(root);
  lc.onDestroy(() => root.remove());

  return { destroy: () => lc.destroy() };
}
    return { STEALTH_CONFIG: STEALTH_CONFIG, STEALTH_CYCLE_MS: STEALTH_CYCLE_MS, getStealthAlert: getStealthAlert, stepStealthState: stepStealthState, ALERT_VIEW: ALERT_VIEW, mountStealthMinigame: mountStealthMinigame };
  })();
  // --- src/minigames/index.js ---
  const __m11 = (function () {
    const { mountBackpackMinigame } = __m7;
    const { mountWakeupMinigame } = __m8;
    const { mountRhythmMinigame } = __m9;
    const { mountStealthMinigame } = __m10;
const MINIGAME_MOUNTERS = {
  backpack: mountBackpackMinigame,
  wakeup: mountWakeupMinigame,
  rhythm: mountRhythmMinigame,
  stealth: mountStealthMinigame,
};
    return { MINIGAME_MOUNTERS: MINIGAME_MOUNTERS, mountBackpackMinigame: mountBackpackMinigame, mountWakeupMinigame: mountWakeupMinigame, mountRhythmMinigame: mountRhythmMinigame, mountStealthMinigame: mountStealthMinigame, BACKPACK_ITEMS: __m7["BACKPACK_ITEMS"], BACKPACK_TIME_LIMIT_S: __m7["BACKPACK_TIME_LIMIT_S"], evaluateBackpackSelection: __m7["evaluateBackpackSelection"], WAKEUP_STEPS: __m8["WAKEUP_STEPS"], WAKEUP_TIME_LIMIT_S: __m8["WAKEUP_TIME_LIMIT_S"], stepWakeupSequence: __m8["stepWakeupSequence"], RHYTHM_CONFIG: __m9["RHYTHM_CONFIG"], createRhythmChart: __m9["createRhythmChart"], judgeRhythmHit: __m9["judgeRhythmHit"], STEALTH_CONFIG: __m10["STEALTH_CONFIG"], STEALTH_CYCLE_MS: __m10["STEALTH_CYCLE_MS"], getStealthAlert: __m10["getStealthAlert"], stepStealthState: __m10["stepStealthState"], computeDelta: __m6["computeDelta"] };
  })();
  // --- src/engine/assets.js ---
  const __m12 = (function () {
    const { AUDIO_MANIFEST } = __m5;
const AUDIO_FOLDER_BY_ID = new Map();
for (const folder of ['slava', 'npc', 'sfx']) {
  for (const entry of AUDIO_MANIFEST[folder] ?? []) {
    AUDIO_FOLDER_BY_ID.set(entry.id, folder);
  }
}

function resolveAssetUrl(relativePath) {
  if (typeof relativePath !== 'string' || relativePath.length === 0) return '';
  const embedded = globalThis.__ASSET_MAP__?.[relativePath];
  if (typeof embedded === 'string') return embedded;
  return `./${relativePath}`;
}

function audioPathForId(id) {
  if (typeof id !== 'string' || id.length === 0) return null;
  const folder = AUDIO_FOLDER_BY_ID.get(id);
  if (!folder) return null;
  return `assets/audio/${folder}/${id}.mp3`;
}
    return { AUDIO_FOLDER_BY_ID: AUDIO_FOLDER_BY_ID, resolveAssetUrl: resolveAssetUrl, audioPathForId: audioPathForId };
  })();
  // --- src/engine/audio.js ---
  const __m13 = (function () {
    const { audioPathForId, resolveAssetUrl: defaultResolveAssetUrl } = __m12;
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=';

const SFX_ALIASES = {
  click: 'click',
  tap: 'click',
  shot: 'shot',
  hit: 'hit',
  ui: 'click',
  drum: 'drum',
  ok: 'ok',
  warn: 'warn',
  miss: 'warn',
  alert: 'warn',
  fail: 'fail',
  bad: 'fail',
  chaos: 'fail',
  caught: 'fail',
  fanfare: 'fanfare',
  good: 'fanfare',
  gold: 'fanfare',
};

// Each note: [frequencyHz, startOffsetS, durationS, waveform, gain]
const SFX_CUES = {
  click: [[880, 0, 0.045, 'triangle', 0.06]],
  shot: [[96, 0, 0.085, 'sawtooth', 0.12]],
  hit: [[96, 0, 0.085, 'sawtooth', 0.12], [740, 0.035, 0.06, 'square', 0.045]],
  drum: [
    [130, 0, 0.16, 'sine', 0.22],
    [95, 0.13, 0.18, 'sine', 0.18],
  ],
  ok: [
    [660, 0, 0.1, 'sine', 0.08],
    [880, 0.09, 0.14, 'sine', 0.08],
  ],
  warn: [
    [440, 0, 0.12, 'square', 0.045],
    [330, 0.14, 0.16, 'square', 0.045],
  ],
  fail: [
    [392, 0, 0.14, 'sawtooth', 0.05],
    [294, 0.12, 0.16, 'sawtooth', 0.05],
    [196, 0.26, 0.24, 'sawtooth', 0.05],
  ],
  fanfare: [
    [523.25, 0, 0.12, 'triangle', 0.07],
    [659.25, 0.11, 0.12, 'triangle', 0.07],
    [783.99, 0.22, 0.12, 'triangle', 0.07],
    [1046.5, 0.33, 0.3, 'triangle', 0.08],
  ],
};

function defaultCreateAudioElement(url) {
  if (typeof globalThis.Audio !== 'function') return null;
  const audio = new globalThis.Audio();
  audio.preload = 'auto';
  audio.src = url;
  return audio;
}

function defaultCreateAudioContext() {
  const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (typeof Ctor !== 'function') return null;
  return new Ctor();
}

function createAudioController({
  resolveAssetUrl = defaultResolveAssetUrl,
  createAudioElement = defaultCreateAudioElement,
  createAudioContext = defaultCreateAudioContext,
  onPlayingChange,
} = {}) {
  const resolveUrl = typeof resolveAssetUrl === 'function' ? resolveAssetUrl : defaultResolveAssetUrl;
  const makeAudioElement =
    typeof createAudioElement === 'function' ? createAudioElement : defaultCreateAudioElement;
  const makeAudioContext =
    typeof createAudioContext === 'function' ? createAudioContext : defaultCreateAudioContext;

  let muted = false;
  let lastVoiceId = null;
  let activeVoice = null;
  let activeSfxAudio = null;
  let context = null;
  let contextUnavailable = false;
  let primed = false;
  const activeNodes = new Set();

  function notify(playing, id) {
    if (typeof onPlayingChange !== 'function') return;
    try {
      onPlayingChange(Boolean(playing), id);
    } catch {
      // UI callbacks must never break audio playback.
    }
  }

  function getContext() {
    if (context) return context;
    if (contextUnavailable) return null;
    try {
      context = makeAudioContext() || null;
      if (!context) contextUnavailable = true;
    } catch {
      context = null;
      contextUnavailable = true;
    }
    return context;
  }

  function resumeContext(ctx) {
    if (!ctx || ctx.state !== 'suspended' || typeof ctx.resume !== 'function') return;
    try {
      const result = ctx.resume();
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch {
      // Autoplay policy may reject resume until the next user gesture.
    }
  }

  function unlock() {
    const ctx = getContext();
    resumeContext(ctx);

    // iOS Safari needs an HTMLAudioElement.play() call inside the gesture once.
    try {
      if (!primed && typeof globalThis.Audio === 'function') {
        const primer = new globalThis.Audio(SILENT_WAV_DATA_URI);
        primer.preload = 'auto';
        const result = primer.play();
        const markPrimed = () => {
          primed = true;
          try {
            primer.pause();
          } catch {
            // Ignore pause failures on the silent primer.
          }
        };
        if (result && typeof result.then === 'function') {
          // Only consider primed once play() succeeds so transient failures can retry.
          result.then(markPrimed).catch(() => {});
        } else {
          markPrimed();
        }
      }
    } catch {
      // Priming is best-effort only; leave primed=false for a later gesture.
    }
  }

  function endVoice(handle, pauseFirst = true) {
    if (!handle || handle.settled) return;
    handle.settled = true;
    if (pauseFirst) {
      try {
        if (typeof handle.audio.pause === 'function') handle.audio.pause();
      } catch {
        // Ignore pause failures.
      }
    }
    if (activeVoice === handle) activeVoice = null;
    notify(false, handle.id);
  }

  function stopVoice() {
    if (activeVoice) endVoice(activeVoice, true);
  }

  function playVoice(id) {
    if (typeof id !== 'string' || id.length === 0) return;
    lastVoiceId = id;
    stopVoice();
    if (muted) return;

    let audio = null;
    try {
      const path = audioPathForId(id);
      if (!path) {
        notify(false, id);
        return;
      }
      const url = resolveUrl(path);
      audio = typeof makeAudioElement === 'function' ? makeAudioElement(url) : null;
    } catch {
      audio = null;
    }
    if (!audio) {
      notify(false, id);
      return;
    }

    const handle = { audio, id, settled: false };
    activeVoice = handle;

    const finish = () => endVoice(handle, false);
    try {
      if (typeof audio.addEventListener === 'function') {
        audio.addEventListener('ended', finish);
        audio.addEventListener('error', finish);
      }
      try {
        audio.onended = finish;
        audio.onerror = finish;
      } catch {
        // Some minimal audio shims are frozen; listeners above still work.
      }
      notify(true, id);
      const result = audio.play();
      if (result && typeof result.then === 'function') {
        result.then(undefined, () => endVoice(handle, true)).catch(() => {});
      }
    } catch {
      endVoice(handle, true);
    }
  }

  function replayVoice() {
    if (lastVoiceId) playVoice(lastVoiceId);
  }

  function trackNode(node) {
    activeNodes.add(node);
    const release = () => activeNodes.delete(node);
    try {
      if (typeof node.addEventListener === 'function') node.addEventListener('ended', release);
      node.onended = release;
    } catch {
      // Best-effort node cleanup.
    }
  }

  function scheduleCue(ctx, cueName) {
    const notes = SFX_CUES[cueName] ?? SFX_CUES.click;
    const now = typeof ctx.currentTime === 'number' ? ctx.currentTime : 0;
    for (const [freq, start, duration, waveform, gainValue] of notes) {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = waveform;
        osc.frequency.value = freq;
        if (gain.gain && typeof gain.gain.setValueAtTime === 'function') {
          gain.gain.setValueAtTime(gainValue, now + start);
          if (typeof gain.gain.exponentialRampToValueAtTime === 'function') {
            gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);
          }
        } else if (gain.gain) {
          gain.gain.value = gainValue;
        }
        osc.connect(gain);
        gain.connect(ctx.destination);
        trackNode(osc);
        osc.start(now + start);
        osc.stop(now + start + duration);
      } catch {
        // Skip a failed note; other notes (or silence) still work.
      }
    }
  }

  function stopSfx() {
    if (activeSfxAudio) {
      const audio = activeSfxAudio;
      activeSfxAudio = null;
      try {
        if (typeof audio.pause === 'function') audio.pause();
      } catch {
        // Ignore pause failures.
      }
    }
    for (const node of activeNodes) {
      try {
        if (typeof node.stop === 'function') node.stop();
      } catch {
        // Node may already have stopped.
      }
    }
    activeNodes.clear();
  }

  function playSfxFile(id) {
    stopSfx();
    try {
      const path = audioPathForId(id);
      if (!path) return;
      const url = resolveUrl(path);
      const audio = typeof makeAudioElement === 'function' ? makeAudioElement(url) : null;
      if (!audio) return;
      activeSfxAudio = audio;
      const done = () => {
        if (activeSfxAudio === audio) activeSfxAudio = null;
      };
      try {
        if (typeof audio.addEventListener === 'function') {
          audio.addEventListener('ended', done);
          audio.addEventListener('error', done);
        }
        audio.onended = done;
        audio.onerror = done;
      } catch {
        // Ignore frozen shims.
      }
      const result = audio.play();
      if (result && typeof result.then === 'function') {
        result.then(undefined, done).catch(() => {});
      }
    } catch {
      activeSfxAudio = null;
    }
  }

  function playSfx(id) {
    if (muted || typeof id !== 'string' || id.length === 0) return;
    if (id.startsWith('sfx_')) {
      playSfxFile(id);
      return;
    }
    const cue = SFX_ALIASES[id] ?? 'click';
    try {
      const ctx = getContext();
      if (!ctx || typeof ctx.createOscillator !== 'function' || typeof ctx.createGain !== 'function') {
        return;
      }
      resumeContext(ctx);
      scheduleCue(ctx, cue);
    } catch {
      // Synthesized cues are optional polish and must never throw.
    }
  }

  function playUiClick() {
    playSfx('click');
  }

  function stopAll() {
    stopVoice();
    stopSfx();
  }

  function toggleMute() {
    muted = !muted;
    if (muted) stopAll();
    return muted;
  }

  function isMuted() {
    return muted;
  }

  return {
    unlock,
    playVoice,
    replayVoice,
    stopVoice,
    playSfx,
    playUiClick,
    toggleMute,
    isMuted,
    stopAll,
  };
}
    return { SILENT_WAV_DATA_URI: SILENT_WAV_DATA_URI, SFX_ALIASES: SFX_ALIASES, SFX_CUES: SFX_CUES, defaultCreateAudioElement: defaultCreateAudioElement, defaultCreateAudioContext: defaultCreateAudioContext, createAudioController: createAudioController };
  })();
  // --- src/ui/chatScene.js ---
  const __m14 = (function () {
    const { IMAGE_MANIFEST } = __m5;
    const { resolveAssetUrl } = __m12;
function el(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function avatarClass(name) {
  const lower = String(name ?? '').toLowerCase();
  if (lower.startsWith('владос')) return 'chat-avatar--amber';
  if (lower.startsWith('русик')) return 'chat-avatar--teal';
  if (lower.startsWith('лера')) return 'chat-avatar--coral';
  return 'chat-avatar--sand';
}

function renderChatScene(sceneOrMessages, { audio } = {}) {
  const doc = globalThis.document;
  const messages = Array.isArray(sceneOrMessages)
    ? sceneOrMessages
    : sceneOrMessages?.chatMessages ?? [];

  const root = el(doc, 'section', 'chat-scene');
  root.setAttribute('aria-label', 'Тайный чат');

  const head = el(doc, 'header', 'chat-head');
  const title = el(doc, 'div', 'chat-title');
  title.append(el(doc, 'span', 'chat-online-dot'), el(doc, 'span', '', 'Тайный чат'));
  const online = el(doc, 'div', 'chat-online', 'Владос, Русик, Лера — в сети');
  head.append(title, online);

  const thread = el(doc, 'div', 'chat-thread');
  thread.setAttribute('role', 'log');
  thread.setAttribute('aria-label', 'Сообщения тайного чата');

  for (const msg of messages) {
    const side = msg.side === 'out' ? 'out' : 'in';
    const row = el(doc, 'div', `chat-row chat-row--${side}`);

    let avatar;
    if (side === 'out') {
      avatar = el(doc, 'img', 'chat-avatar chat-avatar--slava');
      avatar.src = resolveAssetUrl(IMAGE_MANIFEST.slava_stealth);
      avatar.alt = 'Славик';
    } else {
      avatar = el(doc, 'div', `chat-avatar ${avatarClass(msg.from)}`, String(msg.from ?? '?').slice(0, 1).toUpperCase());
      avatar.setAttribute('aria-hidden', 'true');
    }

    let bubble;
    if (msg.voiceId) {
      bubble = el(doc, 'button', `chat-bubble chat-bubble--${side} chat-voice`);
      bubble.type = 'button';
      bubble.dataset.voiceId = msg.voiceId;
      bubble.setAttribute('aria-label', 'Включить голосовое сообщение Славика');

      const top = el(doc, 'span', 'chat-voice-top');
      top.append(el(doc, 'span', 'chat-voice-icon', '▶'), el(doc, 'span', '', 'Голосовое Славика'));
      const wave = el(doc, 'span', 'chat-wave');
      wave.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < 14; i += 1) wave.appendChild(el(doc, 'i'));
      const caption = el(doc, 'span', 'chat-voice-caption', msg.text ?? '');
      const time = el(doc, 'span', 'chat-time', side === 'out' ? `${msg.time ?? ''} ✓✓` : msg.time ?? '');
      bubble.append(top, wave, caption, time);

      bubble.addEventListener('click', () => {
        audio?.unlock?.();
        audio?.playVoice?.(msg.voiceId);
      });
    } else {
      bubble = el(doc, 'div', `chat-bubble chat-bubble--${side}`);
      if (side === 'in' && msg.from) bubble.appendChild(el(doc, 'div', 'chat-sender', msg.from));
      bubble.appendChild(el(doc, 'p', 'chat-text', msg.text ?? ''));
      bubble.appendChild(el(doc, 'div', 'chat-time', msg.time ?? ''));
    }

    row.append(avatar, bubble);
    thread.appendChild(row);
  }

  root.append(head, thread);
  return root;
}
    return { el: el, avatarClass: avatarClass, renderChatScene: renderChatScene };
  })();
  // --- src/data/guide.js ---
  const __m15 = (function () {
const GUIDE_CARDS = [
  {
    id: 'tip_act1',
    actNumber: 1,
    title: 'Что реально взять на сборный пункт, а что завернут на КПП',
    bullets: [
      'Пластырь в рулоне и запас стелек — бери сразу: ноги скажут спасибо уже в первую неделю.',
      'Кнопочный телефон без камеры и интернета — рабочий вариант связи; смартфон на сборном пункте лучше оставить дома.',
      'Нитки с иголкой, кусачки для ногтей, тёмные носки и простые часы с подсветкой — мелочи, которые реально выручают.',
      'Запасные сим-карты и зарядка с повербанком пригодятся в дороге, но в части всё равно действуют свои правила выдачи телефонов.',
      'Не бери лишнее: вейп, алкоголь, дорогой iPhone, костюм Деда Мороза и скоропортящиеся салаты — это либо завернут на КПП, либо некуда будет деть.',
      'Документы, повестка и военный билет — в отдельный водонепроницаемый пакет и всегда при себе.',
    ],
  },
  {
    id: 'tip_act2',
    actNumber: 2,
    title: 'Первые 2 недели КМБ и ноги в берцах',
    bullets: [
      'Берцы бери по размеру: нога должна сидеть плотно, но пальцы должны шевелиться; если сомневаешься — проси на полразмера больше.',
      'Разнашивай берцы постепенно: в первые дни смазывай кожу кремом, а на места, где начинает тереть, клей пластырь до появления мозолей.',
      'Две пары стелек, лучше с супинатором, и тонкие хлопковые носки под шерстяные — база против натирания.',
      'Суши обувь каждый вечер: набивай газетами или ставь в тёплое место (не к открытому огню), а носки меняй ежедневно.',
      'Первая неделя — самая душная: не паникуй, высыпайся при любой возможности и не пытайся казаться круче, чем ты есть.',
      'Мозоль уже появилась? Не срезай её сам — обработай, заклей и покажи фельдшеру, иначе можно довести до крови.',
    ],
  },
  {
    id: 'tip_act3',
    actNumber: 3,
    title: 'Коллектив, казарма и Кавказ',
    bullets: [
      'Держи слово: пообещал — сделал. На Кавказе и в казарме это ценят выше громких слов.',
      'Не крысь: не бери чужое без спроса, не прячь общие вещи и не подставляй сослуживцев.',
      'Уважай старших, командиров и традиции местных народов: не спорь с обычаями, спрашивай и слушай внимательнее, чем говоришь.',
      'Не ведись на дешёвые провокации: истерика или драка — прямой путь к наряду, а спокойный ответ и чувство юмора решают больше.',
      'Помогай землякам и сослуживцам: поделиться зарядкой или помочь поднять кровать — лучший способ заработать ауру.',
      'Главное — всех познакомить и чтобы за столом хватило места на всех: общий стол и общие шутки лечат любые тёрки.',
    ],
  },
  {
    id: 'tip_act4',
    actNumber: 4,
    title: 'Как творческие и технические навыки спасают на срочке',
    bullets: [
      'Расскажи замполиту и старшине, что умеешь: видеомонтаж, сценарии, презентации, музыка и организация праздников — это пропуск в клуб части.',
      'Предложи конкретную пользу: концерт ко Дню части, стенгазета, оформление штаба или ролик для служебного показа — инициатива без задачи в армии встречается редко.',
      'Компьютер и проектор — твои друзья: если зовут помочь с техникой, отзывайся, но сначала спроси разрешения у непосредственного командира.',
      'Организовать концерт или репетицию — легальный повод не маршировать на плацу лишний час, а заодно заработать уважение.',
      'Не забрасывай навыки: даже вечером можно набросать сценарий или разобрать с ребятами пару приёмов танца — служба станет интереснее.',
      'Будь надёжным: если взялся за постановку, доведи до конца и не подведи тех, кто вышел с тобой на сцену.',
    ],
  },
  {
    id: 'tip_act5',
    actNumber: 5,
    title: 'Связь с домом, телефоны и отношения',
    bullets: [
      'Телефоны выдают обычно по выходным и в строго отведённое время — заранее узнай распорядок у сержанта и не нарушай его ради лишней минуты.',
      'Не держи телефон в тумбочке «на всякий случай»: найдут — получишь наряд, а режим связи ещё и ужесточат.',
      'Пиши коротко и по делу: пока есть время, лучше отправить пару тёплых сообщений и голосовое, чем залипать в ленту.',
      'С Лерой и друзьями берегите ритм: договоритесь о конкретных днях созвонов, отправляйте голосовые и письма — тепло на расстоянии держится на регулярности.',
      'Не бери в часть чужие зарядки и симки: спрашивай и пользуйся только своим, иначе крайним останешься ты.',
      'Помни, зачем ты здесь: год пролетит быстрее, чем кажется, а дома тебя ждут.',
    ],
  },
];

function formatFullGuideText() {
  const blocks = GUIDE_CARDS.map(
    (card) =>
      `Глава ${card.actNumber}. ${card.title}\n${card.bullets.map((bullet) => `□ ${bullet}`).join('\n')}`,
  );
  return ['ПАМЯТКА СРОЧНИКА ДЛЯ СЛАВОНА (365 ДНЕЙ)', ...blocks].join('\n\n');
}
    return { GUIDE_CARDS: GUIDE_CARDS, formatFullGuideText: formatFullGuideText };
  })();
  // --- src/ui/guideModal.js ---
  const __m16 = (function () {
    const { GUIDE_CARDS, formatFullGuideText } = __m15;
function el(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function buildBullets(doc, bullets) {
  const list = el(doc, 'ul', 'guide-bullets');
  for (const bullet of bullets ?? []) {
    list.appendChild(el(doc, 'li', '', bullet));
  }
  return list;
}

async function copyTextToClipboard(text) {
  try {
    const clipboard = globalThis.navigator?.clipboard;
    if (clipboard && typeof clipboard.writeText === 'function') {
      await clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the iOS Safari execCommand path.
  }

  try {
    const doc = globalThis.document;
    if (!doc?.body) return false;
    const area = doc.createElement('textarea');
    area.value = text;
    // iOS Safari refuses selection on readonly/offscreen textareas.
    area.contentEditable = 'true';
    area.readOnly = false;
    area.setAttribute('autocorrect', 'off');
    area.setAttribute('autocapitalize', 'off');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.left = '0';
    area.style.width = '1px';
    area.style.height = '1px';
    area.style.opacity = '0';
    area.style.fontSize = '16px';
    doc.body.appendChild(area);
    try {
      area.focus({ preventScroll: true });
    } catch {
      area.focus();
    }
    area.select();
    try {
      area.setSelectionRange(0, text.length);
    } catch {
      // setSelectionRange is optional on some mobile browsers.
    }
    try {
      const range = doc.createRange?.();
      if (range && typeof range.selectNodeContents === 'function') {
        range.selectNodeContents(area);
        const selection = doc.getSelection?.();
        if (selection) {
          selection.removeAllRanges();
          selection.addRange(range);
        }
      }
    } catch {
      // Range selection is a best-effort fallback for iOS.
    }
    const ok = typeof doc.execCommand === 'function' ? doc.execCommand('copy') : false;
    area.remove();
    return Boolean(ok);
  } catch {
    return false;
  }
}

function renderInlineTipCard(tipId, { onNext, nextLabel = 'К следующему акту →' } = {}) {
  const doc = globalThis.document;
  const card = GUIDE_CARDS.find((item) => item.id === tipId);
  if (!doc || !card) return null;

  const section = el(doc, 'section', 'guide-inline');
  const details = el(doc, 'details', 'guide-inline__details');
  details.open = true;

  const summary = el(doc, 'summary', 'guide-inline__summary');
  summary.append(
    el(doc, 'span', 'guide-inline__kicker', 'А если серьёзно: шпаргалка срочника'),
    el(doc, 'span', 'guide-inline__title', `Глава ${card.actNumber}. ${card.title}`),
  );
  details.append(summary, buildBullets(doc, card.bullets));
  section.appendChild(details);

  if (typeof onNext === 'function') {
    const button = el(doc, 'button', 'btn btn--primary guide-next-btn', nextLabel);
    button.type = 'button';
    button.addEventListener('click', onNext);
    section.appendChild(button);
  }

  return section;
}

let activeModal = null;

function openGuideModal({ onClose, container } = {}) {
  const doc = globalThis.document;
  if (!doc) return { close() {} };

  if (activeModal?.close) activeModal.close();

  const host = container ?? doc.body;
  const previousFocus = doc.activeElement ?? null;

  const backdrop = el(doc, 'div', 'guide-modal-backdrop');
  backdrop.dataset.role = 'guide-modal';

  const modal = el(doc, 'div', 'guide-modal');
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'Памятка срочника для Славона (365 дней)');

  const head = el(doc, 'header', 'guide-modal__head');
  const heading = el(doc, 'h2', 'guide-modal__title', 'Памятка срочника для Славона (365 дней)');
  const closeBtn = el(doc, 'button', 'icon-btn guide-modal__close', '✕');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Закрыть памятку');

  const body = el(doc, 'div', 'guide-modal__body');
  for (const card of GUIDE_CARDS) {
    const article = el(doc, 'article', 'guide-card');
    article.append(
      el(doc, 'h3', 'guide-card__title', `Глава ${card.actNumber}. ${card.title}`),
      buildBullets(doc, card.bullets),
    );
    body.appendChild(article);
  }

  const foot = el(doc, 'footer', 'guide-modal__foot');
  const copyBtn = el(doc, 'button', 'btn btn--primary copy-btn', '📋 Скопировать памятку');
  copyBtn.type = 'button';
  const copyStatus = el(doc, 'span', 'copy-status', '');
  copyStatus.setAttribute('role', 'status');
  copyStatus.setAttribute('aria-live', 'polite');
  copyStatus.style.position = 'absolute';
  copyStatus.style.width = '1px';
  copyStatus.style.height = '1px';
  copyStatus.style.overflow = 'hidden';
  copyStatus.style.clip = 'rect(0 0 0 0)';
  copyStatus.style.whiteSpace = 'nowrap';
  let resetTimer = null;
  copyBtn.addEventListener('click', async () => {
    const ok = await copyTextToClipboard(formatFullGuideText());
    const message = ok ? '✅ Скопировано!' : '⚠️ Не удалось скопировать';
    copyBtn.textContent = message;
    copyStatus.textContent = message;
    copyBtn.classList.toggle('is-copied', ok);
    if (resetTimer) clearTimeout(resetTimer);
    resetTimer = setTimeout(() => {
      copyBtn.textContent = '📋 Скопировать памятку';
      copyStatus.textContent = '';
      copyBtn.classList.remove('is-copied');
    }, 2200);
  });
  foot.append(copyBtn, copyStatus);

  head.append(heading, closeBtn);
  modal.append(head, body, foot);
  backdrop.appendChild(modal);

  let closed = false;
  const handle = { close, element: backdrop };
  function close() {
    if (closed) return;
    closed = true;
    if (resetTimer) clearTimeout(resetTimer);
    doc.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
    if (activeModal === handle) activeModal = null;
    try {
      if (previousFocus && previousFocus.isConnected !== false) previousFocus.focus();
    } catch {
      // Focus restoration is progressive enhancement.
    }
    if (typeof onClose === 'function') onClose();
  }
  function onKeyDown(event) {
    if (event.key === 'Escape') close();
  }
  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) close();
  });
  doc.addEventListener('keydown', onKeyDown);

  host.appendChild(backdrop);
  activeModal = handle;
  try {
    closeBtn.focus();
  } catch {
    // Focus is a progressive enhancement.
  }

  return handle;
}
    return { el: el, buildBullets: buildBullets, copyTextToClipboard: copyTextToClipboard, renderInlineTipCard: renderInlineTipCard, activeModal: activeModal, openGuideModal: openGuideModal };
  })();
  // --- src/ui/app.js ---
  const __m17 = (function () {
    const { mountPatrol } = __m2;
    const { GAME_CONFIG } = __m3;
    const { STAT_KEYS, applyDelta, createInitialState, loadUnlockedEndings, resolveEnding, saveUnlockedEnding, verifyPasscode } = __m4;
    const { ACTS, ENDINGS, IMAGE_MANIFEST } = __m5;
    const { MINIGAME_MOUNTERS } = __m11;
    const { resolveAssetUrl } = __m12;
    const { createAudioController } = __m13;
    const { renderChatScene } = __m14;
    const { openGuideModal, renderInlineTipCard } = __m16;
const STAT_META = {
  aura: { icon: '🔥', label: 'Аура' },
  nerves: { icon: '🧠', label: 'Нервы' },
  ustav: { icon: '🎖️', label: 'Устав' },
  director: { icon: '🎬', label: 'Режиссёрка' },
};

const TIER_LABELS = {
  gold: '🏆 Золото',
  ok: '👍 Зачёт',
  chaos: '💥 Хаос',
};

const MINIGAME_TITLES = {
  backpack: '🎒 Сборы на службу',
  wakeup: '⏰ Подъём по тревоге',
  rhythm: '🥁 Ритм-лезгинка',
  stealth: '📵 Прячем телефон',
};

const TOTAL_ENDINGS = Object.keys(ENDINGS).length;

function makeEl(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function clearNode(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function makeImage(doc, src, alt, className) {
  const img = doc.createElement('img');
  img.className = className;
  img.src = src;
  img.alt = alt ?? '';
  img.addEventListener('error', () => img.classList.add('is-missing'));
  return img;
}

function buildEq(doc, bars = 5) {
  const eq = makeEl(doc, 'div', 'eq-bars');
  eq.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < bars; i += 1) eq.appendChild(doc.createElement('i'));
  return eq;
}

function buildDeltaPills(doc, delta) {
  const wrap = makeEl(doc, 'div', 'delta-pills');
  for (const key of STAT_KEYS) {
    const change = delta?.[key];
    if (typeof change !== 'number' || change === 0) continue;
    const meta = STAT_META[key];
    const positive = change > 0;
    wrap.appendChild(
      makeEl(
        doc,
        'span',
        `delta-pill ${positive ? 'is-pos' : 'is-neg'}`,
        `${positive ? '+' : ''}${change} ${meta.icon} ${meta.label}`,
      ),
    );
  }
  return wrap;
}

function readPassOk() {
  try {
    return globalThis.localStorage?.getItem(GAME_CONFIG.storageKeys.passOk) === '1';
  } catch {
    return false;
  }
}

function writePassOk() {
  try {
    globalThis.localStorage?.setItem(GAME_CONFIG.storageKeys.passOk, '1');
  } catch {
    // Restricted storage (private mode / WebView): the gate still unlocks for this session.
  }
}

function knownUnlocked(list) {
  return [...new Set(Array.isArray(list) ? list : [])].filter((id) => Boolean(ENDINGS[id]));
}

function initApp(root) {
  const doc = globalThis.document;
  const target = root ?? doc?.getElementById('app');
  if (!doc || !target) return null;

  clearNode(target);
  const shell = makeEl(doc, 'div', 'app-shell');
  const screenEl = makeEl(doc, 'main', 'screen');
  const overlayRoot = makeEl(doc, 'div', 'overlay-root');
  shell.append(screenEl, overlayRoot);
  target.appendChild(shell);

  let state = createInitialState();
  let phase = 'scene';
  let currentScreen = 'kpp';
  let activeMinigame = null;
  let disposePatrol = null;
  let pendingReaction = null;
  let minigameResult = null;
  let actionLocked = false;
  let lockTimer = null;
  let zeroModalEl = null;
  let unlocked = knownUnlocked(loadUnlockedEndings());
  let hudEl = null;
  let bannerEl = null;
  let stageEl = null;

  const audio = createAudioController({
    resolveAssetUrl,
    onPlayingChange: (playing, id) => updateVoiceUi(id, playing),
  });

  function updateVoiceUi(id, playing) {
    if (typeof id !== 'string' || !id) return;
    for (const node of screenEl.querySelectorAll('[data-voice-id]')) {
      if (node.dataset.voiceId === id) node.classList.toggle('is-playing', Boolean(playing));
    }
  }

  function scrollTop() {
    try {
      globalThis.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      // Scrolling is cosmetic only.
    }
  }

  function setScreen(name) {
    if (currentScreen !== name) {
      disposePatrol?.();
      disposePatrol = null;
      actionLocked = false;
      if (lockTimer) {
        clearTimeout(lockTimer);
        lockTimer = null;
      }
    }
    currentScreen = name;
    shell.dataset.screen = name;
  }

  function runLocked(fn) {
    if (actionLocked) return;
    actionLocked = true;
    if (lockTimer) clearTimeout(lockTimer);
    lockTimer = setTimeout(() => {
      actionLocked = false;
      lockTimer = null;
    }, 350);
    fn();
  }

  function closeZeroModal() {
    if (zeroModalEl) {
      zeroModalEl.remove();
      zeroModalEl = null;
    }
  }

  function destroyMinigame() {
    if (!activeMinigame) return;
    const minigame = activeMinigame;
    activeMinigame = null;
    try {
      if (typeof minigame.destroy === 'function') minigame.destroy();
    } catch {
      // A broken cleanup must not trap the player mid-story.
    }
  }

  function currentAct() {
    return ACTS[state.actIndex];
  }

  function currentScene() {
    const act = currentAct();
    return act.scenes.find((scene) => scene.id === state.sceneId) ?? act.scenes[0];
  }

  // ---------------------------------------------------------------- KPP gate

  function showKpp() {
    destroyMinigame();
    closeZeroModal();
    audio.stopVoice();
    setScreen('kpp');
    clearNode(screenEl);

    const page = makeEl(doc, 'section', 'screen-kpp');
    const card = makeEl(doc, 'div', 'kpp-card card');
    const avatar = makeEl(doc, 'div', 'kpp-avatar');
    avatar.appendChild(
      makeImage(doc, resolveAssetUrl(IMAGE_MANIFEST.slava_portrait), 'Славик — личное дело №365', 'kpp-avatar__img'),
    );

    card.append(
      avatar,
      makeEl(doc, 'div', 'kpp-stamp', 'КПП части №365'),
      makeEl(doc, 'h1', 'kpp-title', 'КПП части №365 — Предъяви пропуск'),
      makeEl(doc, 'p', 'kpp-hint', 'Секретное слово от Владоса'),
    );

    const form = makeEl(doc, 'form', 'kpp-form');
    const input = makeEl(doc, 'input', 'kpp-input');
    input.type = 'text';
    input.id = 'kpp-input';
    input.name = 'passcode';
    input.placeholder = 'Пропуск...';
    input.autocomplete = 'off';
    input.autocapitalize = 'characters';
    input.spellcheck = false;
    input.setAttribute('autocorrect', 'off');
    input.setAttribute('enterkeyhint', 'go');
    input.setAttribute('aria-label', 'Пропуск на КПП');

    const submit = makeEl(doc, 'button', 'btn btn--primary', 'Предъявить пропуск');
    submit.type = 'submit';
    const feedback = makeEl(doc, 'div', 'kpp-feedback');
    feedback.setAttribute('aria-live', 'polite');
    const hintLine = makeEl(
      doc,
      'p',
      'kpp-tiny-hint',
      'Подсказка: главное слово службы, цифры года или имя виновника торжества.',
    );

    let wrongTries = 0;
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      audio.unlock();
      if (verifyPasscode(input.value, GAME_CONFIG.passcodes)) {
        writePassOk();
        audio.playSfx('ok');
        showTitle();
        return;
      }
      wrongTries += 1;
      audio.playSfx('fail');
      card.classList.remove('shake');
      void card.offsetWidth;
      card.classList.add('shake');
      feedback.textContent =
        wrongTries === 1
          ? 'Не пущу! Спроси у Владоса секретное слово — или вспомни цифры службы.'
          : 'Опять мимо! Подсказка: АУРА, 365 или СЛАВОН.';
      input.select?.();
    });

    form.append(input, submit, feedback, hintLine);
    card.appendChild(form);
    page.appendChild(card);
    screenEl.appendChild(page);
  }

  // -------------------------------------------------------------- Title page

  function showTitle() {
    destroyMinigame();
    closeZeroModal();
    audio.stopVoice();
    setScreen('title');
    unlocked = knownUnlocked([...loadUnlockedEndings(), ...unlocked]);
    clearNode(screenEl);

    const page = makeEl(doc, 'section', 'screen-title');

    const hero = makeEl(doc, 'div', 'title-hero');
    const art = makeEl(doc, 'div', 'title-art');
    art.appendChild(
      makeImage(doc, resolveAssetUrl(IMAGE_MANIFEST.title), 'Дембельский спектакль', 'title-art__img'),
    );
    const polaroid = makeEl(doc, 'figure', 'title-polaroid');
    polaroid.append(
      makeImage(doc, resolveAssetUrl(IMAGE_MANIFEST.slava_shovel), 'Славик с лопатой', 'title-polaroid__img'),
      makeEl(doc, 'figcaption', 'title-polaroid__caption', 'Личное дело №365'),
    );
    hero.append(art, polaroid);

    const content = makeEl(doc, 'div', 'title-content');
    content.append(
      makeEl(doc, 'div', 'title-kicker', '🎭 Премьера сезона'),
      makeEl(doc, 'h1', 'title-heading', 'Дембельский спектакль: 365 дней в Дагестане'),
      makeEl(doc, 'p', 'title-subtitle', 'Новогодний подарок Славону от Владоса'),
    );

    const badge = makeEl(
      doc,
      'div',
      'title-badge',
      `Открыто концовок: ${unlocked.length} / ${TOTAL_ENDINGS}`,
    );

    const listenBtn = makeEl(doc, 'button', 'btn btn--ghost listen-btn');
    listenBtn.type = 'button';
    listenBtn.dataset.voiceId = 'slava_intro';
    const idleLabel = makeEl(doc, 'span', 'listen-idle', '▶ Послушать Славика');
    const playingLabel = makeEl(doc, 'span', 'listen-playing');
    playingLabel.append(buildEq(doc, 4), makeEl(doc, 'span', '', 'Славик вещает...'));
    listenBtn.append(idleLabel, playingLabel);
    listenBtn.addEventListener('click', () => {
      audio.unlock();
      audio.playVoice('slava_intro');
    });

    const startBtn = makeEl(doc, 'button', 'btn btn--primary start-btn', 'Начать историю');
    startBtn.type = 'button';
    startBtn.addEventListener('click', () => {
      runLocked(() => {
        audio.unlock();
        audio.playUiClick();
        startNewGame();
      });
    });

    const patrol = makeEl(doc, 'button', 'btn patrol-entry', '3D  ·  Новогодний караул');
    patrol.type = 'button';
    patrol.addEventListener('click', () => {
      audio.unlock();
      audio.stopAll();
      setScreen('patrol');
      clearNode(screenEl);
      disposePatrol = mountPatrol(screenEl, audio, showTitle);
    });
    content.append(badge, listenBtn, startBtn, patrol);
    page.append(hero, content);
    screenEl.appendChild(page);
  }

  // -------------------------------------------------------------- Game screen

  function renderHud(delta = null) {
    if (!hudEl) return;
    const act = currentAct();
    clearNode(hudEl);

    const top = makeEl(doc, 'div', 'hud-top');
    const badge = makeEl(doc, 'span', 'act-badge', `Акт ${act.number}/${ACTS.length}`);
    const title = makeEl(doc, 'span', 'hud-act-title', act.title);
    const actions = makeEl(doc, 'div', 'hud-actions');

    const guideBtn = makeEl(doc, 'button', 'icon-btn', '📋');
    guideBtn.type = 'button';
    guideBtn.title = 'Памятка срочника';
    guideBtn.setAttribute('aria-label', 'Открыть памятку срочника');
    if (phase === 'minigame') {
      guideBtn.disabled = true;
      guideBtn.setAttribute('aria-disabled', 'true');
      guideBtn.title = 'Памятка недоступна во время мини-игры';
    }
    guideBtn.addEventListener('click', () => {
      if (phase === 'minigame') return;
      audio.playUiClick();
      openGuideModal();
    });

    const muteBtn = makeEl(doc, 'button', 'icon-btn', audio.isMuted() ? '🔇' : '🔊');
    muteBtn.type = 'button';
    muteBtn.dataset.action = 'mute';
    muteBtn.title = audio.isMuted() ? 'Включить звук' : 'Выключить звук';
    muteBtn.setAttribute('aria-label', muteBtn.title);
    muteBtn.addEventListener('click', () => {
      const nowMuted = audio.toggleMute();
      if (!nowMuted) audio.playUiClick();
      renderHud();
    });

    actions.append(guideBtn, muteBtn);
    top.append(badge, title, actions);

    const stats = makeEl(doc, 'div', 'hud-stats');
    for (const key of STAT_KEYS) {
      const meta = STAT_META[key];
      const value = state.stats[key];
      const meter = makeEl(doc, 'div', 'stat-meter');
      meter.dataset.stat = key;

      const head = makeEl(doc, 'div', 'stat-head');
      head.append(
        makeEl(doc, 'span', 'stat-name', `${meta.icon} ${meta.label}`),
        makeEl(doc, 'span', 'stat-value', String(value)),
      );

      const track = makeEl(doc, 'div', 'stat-track');
      const fill = makeEl(doc, 'div', `stat-fill stat-fill--${key}`);
      fill.style.width = `${Math.max(0, Math.min(100, value))}%`;
      track.appendChild(fill);
      meter.append(head, track);

      const change = delta?.[key];
      if (typeof change === 'number' && change !== 0) {
        const positive = change > 0;
        meter.appendChild(
          makeEl(doc, 'span', `stat-delta ${positive ? 'is-pos' : 'is-neg'}`, positive ? `+${change}` : String(change)),
        );
        meter.classList.add(positive ? 'stat-bump-pos' : 'stat-bump-neg');
      }
      stats.appendChild(meter);
    }

    hudEl.append(top, stats);
  }

  function refreshBanner() {
    if (!bannerEl) return;
    const act = currentAct();
    clearNode(bannerEl);
    const img = makeImage(doc, resolveAssetUrl(IMAGE_MANIFEST[act.imageId]), act.title, 'act-banner__img');
    if (act.id === 'university') img.style.objectPosition = '50% 82%';
    img.loading = 'eager';
    const caption = makeEl(doc, 'div', 'act-banner__caption');
    caption.appendChild(makeEl(doc, 'span', 'act-banner__subtitle', act.stageSubtitle));
    bannerEl.append(img, caption);
  }

  function showGameplay() {
    destroyMinigame();
    closeZeroModal();
    setScreen('game');
    clearNode(screenEl);

    const wrap = makeEl(doc, 'section', 'screen-game');
    hudEl = makeEl(doc, 'header', 'hud');
    bannerEl = makeEl(doc, 'div', 'act-banner');
    stageEl = makeEl(doc, 'div', 'stage');
    wrap.append(hudEl, bannerEl, stageEl);
    screenEl.appendChild(wrap);

    refreshBanner();
    renderHud();
  }

  function startNewGame() {
    destroyMinigame();
    closeZeroModal();
    audio.stopAll();
    state = createInitialState();
    pendingReaction = null;
    minigameResult = null;
    phase = 'scene';
    unlocked = knownUnlocked([...loadUnlockedEndings(), ...unlocked]);
    showGameplay();
    enterScene(ACTS[0].scenes[0].id);
  }

  function enterScene(sceneId) {
    const act = currentAct();
    const scene = act.scenes.find((item) => item.id === sceneId) ?? act.scenes[0];
    state = { ...state, sceneId: scene.id };
    phase = 'scene';
    audio.stopVoice();
    renderHud();
    renderStage();
    scrollTop();
    if (scene.sfxId) audio.playSfx(scene.sfxId);
    if (scene.voiceId) audio.playVoice(scene.voiceId);
  }

  function renderStage() {
    if (!stageEl) return;
    clearNode(stageEl);
    if (phase === 'scene') stageEl.appendChild(renderSceneStep());
    else if (phase === 'reaction') stageEl.appendChild(renderReactionStep());
    else if (phase === 'minigame') stageEl.appendChild(renderMinigameHost());
    else if (phase === 'minigameResult') stageEl.appendChild(renderMinigameResultStep());
    else if (phase === 'tip') stageEl.appendChild(renderTipStep());
  }

  function renderSceneStep() {
    const scene = currentScene();
    const wrapper = makeEl(doc, 'div', 'scene-step');

    if (scene.speaker === 'chat') {
      wrapper.append(
        makeEl(doc, 'p', 'scene-intro', scene.text),
        renderChatScene(scene, { audio }),
      );
    } else {
      const card = makeEl(doc, 'article', `dialogue-card dialogue-card--${scene.speaker}`);
      const head = makeEl(doc, 'div', 'dialogue-head');

      let portraitId = scene.portraitId;
      if (!portraitId && scene.speaker === 'zampolit') portraitId = 'sergeant_portrait';
      if (portraitId && IMAGE_MANIFEST[portraitId]) {
        head.appendChild(
          makeImage(doc, resolveAssetUrl(IMAGE_MANIFEST[portraitId]), scene.speakerName ?? '', 'dialogue-portrait'),
        );
      } else {
        const icon = scene.speaker === 'narrator' ? '🎬' : scene.speaker === 'zampolit' ? '🎖️' : '🎭';
        const badge = makeEl(doc, 'div', 'dialogue-icon', icon);
        badge.setAttribute('aria-hidden', 'true');
        head.appendChild(badge);
      }

      const meta = makeEl(doc, 'div', 'dialogue-meta');
      meta.appendChild(makeEl(doc, 'div', 'dialogue-name', scene.speakerName ?? ''));

      if (scene.voiceId) {
        const voiceBar = makeEl(doc, 'div', 'voice-bar');
        voiceBar.dataset.voiceId = scene.voiceId;
        const replay = makeEl(doc, 'button', 'replay-btn', '▶ Повторить');
        replay.type = 'button';
        replay.dataset.action = 'replay';
        replay.addEventListener('click', () => {
          audio.unlock();
          audio.playVoice(scene.voiceId);
        });
        voiceBar.append(buildEq(doc, 5), replay);
        meta.appendChild(voiceBar);
      }

      head.appendChild(meta);
      card.append(head, makeEl(doc, 'p', 'dialogue-text', scene.text));
      wrapper.appendChild(card);
    }

    const choices = makeEl(doc, 'nav', 'choices');
    choices.setAttribute('aria-label', 'Выбор Славика');
    for (const choice of scene.choices ?? []) {
      const btn = makeEl(doc, 'button', 'choice-btn', choice.label);
      btn.type = 'button';
      btn.dataset.choiceId = choice.id;
      btn.addEventListener('click', () => handleChoice(choice));
      choices.appendChild(btn);
    }
    wrapper.appendChild(choices);
    return wrapper;
  }

  function handleChoice(choice) {
    runLocked(() => {
      audio.playUiClick();
      const result = applyDelta(state, choice.delta);
      state = {
        ...result.state,
        history: [
          ...result.state.history,
          { actId: currentAct().id, sceneId: state.sceneId, choiceId: choice.id },
        ],
      };
      pendingReaction = {
        reaction: choice.reaction ?? '',
        delta: choice.delta ?? {},
        nextSceneId: choice.nextSceneId,
        reactionVoiceId: choice.reactionVoiceId ?? null,
      };
      phase = 'reaction';
      renderHud(choice.delta);
      renderStage();
      scrollTop();

      if (result.zeroStat) {
        audio.playVoice('slava_zalyot');
        showZeroModal(result.zeroStat);
      } else if (choice.reactionVoiceId) {
        audio.playVoice(choice.reactionVoiceId);
      }
    });
  }

  function renderReactionStep() {
    const wrap = makeEl(doc, 'section', 'reaction-card card');
    wrap.append(
      makeEl(doc, 'div', 'reaction-kicker', 'Реакция зала'),
      makeEl(doc, 'p', 'reaction-text', pendingReaction?.reaction ?? ''),
    );
    const pills = buildDeltaPills(doc, pendingReaction?.delta);
    if (pills.childElementCount > 0) wrap.appendChild(pills);

    const nextBtn = makeEl(doc, 'button', 'btn btn--primary next-btn', 'Дальше →');
    nextBtn.type = 'button';
    nextBtn.addEventListener('click', () => {
      runLocked(() => {
        audio.playUiClick();
        const target = pendingReaction?.nextSceneId;
        pendingReaction = null;
        routeFrom(target);
      });
    });
    wrap.appendChild(nextBtn);
    return wrap;
  }

  function routeFrom(target) {
    if (!target) return;
    if (target === 'MINIGAME') {
      startMinigame();
      return;
    }
    if (target === 'TIP') {
      showTip();
      return;
    }
    if (target === 'END') {
      goToEnding();
      return;
    }
    enterScene(target);
  }

  function renderMinigameHost() {
    const act = currentAct();
    const wrap = makeEl(doc, 'section', 'minigame-card card');
    wrap.appendChild(
      makeEl(doc, 'h3', 'minigame-heading', MINIGAME_TITLES[act.minigameId] ?? '🎮 Мини-игра'),
    );
    wrap.appendChild(makeEl(doc, 'div', 'minigame-host'));
    return wrap;
  }

  function startMinigame() {
    destroyMinigame();
    audio.stopVoice();
    const act = currentAct();
    phase = 'minigame';
    renderHud();
    renderStage();
    scrollTop();

    const mounter = MINIGAME_MOUNTERS[act.minigameId];
    const host = stageEl?.querySelector('.minigame-host');
    if (typeof mounter !== 'function' || !host) {
      handleMinigameComplete({
        gameId: act.minigameId,
        tier: 'ok',
        summary: 'Мини-игра пропущена — идём дальше!',
        delta: {},
      });
      return;
    }
    try {
      activeMinigame = mounter(host, {
        onSfx: (name) => audio.playSfx(name),
        onComplete: (outcome) => handleMinigameComplete(outcome),
      });
    } catch {
      activeMinigame = null;
      handleMinigameComplete({
        gameId: act.minigameId,
        tier: 'ok',
        summary: 'Мини-игра не запустилась — идём дальше!',
        delta: {},
      });
    }
  }

  function handleMinigameComplete(outcome) {
    if (phase !== 'minigame') return;
    destroyMinigame();

    const delta = outcome?.delta ?? {};
    const result = applyDelta(state, delta);
    state = {
      ...result.state,
      history: [
        ...result.state.history,
        {
          actId: currentAct().id,
          minigameId: currentAct().minigameId,
          tier: outcome?.tier ?? 'ok',
        },
      ],
    };
    minigameResult = {
      tier: outcome?.tier ?? 'ok',
      summary: outcome?.summary ?? 'Мини-игра пройдена!',
      delta,
    };
    phase = 'minigameResult';
    renderHud(delta);
    renderStage();
    scrollTop();

    if (result.zeroStat) {
      audio.playVoice('slava_zalyot');
      showZeroModal(result.zeroStat);
    }
  }

  function renderMinigameResultStep() {
    const wrap = makeEl(doc, 'section', 'reaction-card result-card card');
    wrap.appendChild(makeEl(doc, 'div', 'reaction-kicker', 'Итог мини-игры'));
    const tier = minigameResult?.tier ?? 'ok';
    wrap.appendChild(makeEl(doc, 'span', `tier-badge tier-badge--${tier}`, TIER_LABELS[tier] ?? TIER_LABELS.ok));
    if (minigameResult?.summary) {
      wrap.appendChild(makeEl(doc, 'p', 'reaction-text', minigameResult.summary));
    }
    const pills = buildDeltaPills(doc, minigameResult?.delta);
    if (pills.childElementCount > 0) wrap.appendChild(pills);

    const nextBtn = makeEl(doc, 'button', 'btn btn--primary next-btn', 'Дальше →');
    nextBtn.type = 'button';
    nextBtn.addEventListener('click', () => {
      runLocked(() => {
        audio.playUiClick();
        showTip();
      });
    });
    wrap.appendChild(nextBtn);
    return wrap;
  }

  function showTip() {
    audio.stopVoice();
    const act = currentAct();
    if (!act.tipId) {
      advanceAct();
      return;
    }
    phase = 'tip';
    renderStage();
    scrollTop();
  }

  function renderTipStep() {
    const act = currentAct();
    const card = renderInlineTipCard(act.tipId, {
      nextLabel: 'К следующему акту →',
      onNext: () => {
        runLocked(() => {
          audio.playUiClick();
          advanceAct();
        });
      },
    });
    return card ?? makeEl(doc, 'div', 'tip-step');
  }

  function advanceAct() {
    destroyMinigame();
    audio.stopVoice();
    const nextIndex = state.actIndex + 1;
    if (nextIndex >= ACTS.length) {
      goToEnding();
      return;
    }
    state = { ...state, actIndex: nextIndex, sceneId: ACTS[nextIndex].scenes[0].id };
    refreshBanner();
    enterScene(ACTS[nextIndex].scenes[0].id);
  }

  function showZeroModal(statKey) {
    closeZeroModal();
    const meta = STAT_META[statKey] ?? { icon: '🚨', label: 'Показатель' };
    const backdrop = makeEl(doc, 'div', 'modal-backdrop zero-modal');
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', 'Залёт! Наряд вне очереди!');

    const card = makeEl(doc, 'div', 'zero-card card');
    card.append(
      makeImage(doc, resolveAssetUrl(IMAGE_MANIFEST.slava_shock), 'Славик в шоке', 'zero-photo'),
      makeEl(doc, 'div', 'zero-icon', '🚨'),
      makeEl(doc, 'h2', 'zero-title', 'Залёт! Наряд вне очереди!'),
      makeEl(
        doc,
        'p',
        'zero-text',
        `${meta.icon} ${meta.label} упал(а) до нуля — но не беда: показатель восстановлен до ${GAME_CONFIG.zeroRecoveryValue}, Славик метёт плац и улыбается, а спектакль продолжается!`,
      ),
    );
    const okBtn = makeEl(doc, 'button', 'btn btn--primary zero-ok', 'Понял, исправлюсь!');
    okBtn.type = 'button';
    okBtn.addEventListener('click', () => {
      audio.playUiClick();
      closeZeroModal();
    });
    card.appendChild(okBtn);
    backdrop.appendChild(card);
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) closeZeroModal();
    });
    overlayRoot.appendChild(backdrop);
    zeroModalEl = backdrop;
    try {
      okBtn.focus();
    } catch {
      // Focus is optional polish.
    }
  }

  // ------------------------------------------------------------- Ending screen

  function goToEnding() {
    destroyMinigame();
    audio.stopVoice();
    const endingId = resolveEnding(state.stats);
    const saved = saveUnlockedEnding(endingId);
    unlocked = knownUnlocked([...unlocked, ...saved, endingId]);
    const ending = ENDINGS[endingId] ?? ENDINGS.eggs_survivor;
    showEndingScreen(ending);
    audio.playVoice(ending.voiceId);
  }

  function showEndingScreen(ending) {
    destroyMinigame();
    closeZeroModal();
    setScreen('ending');
    clearNode(screenEl);
    hudEl = null;
    bannerEl = null;
    stageEl = null;

    const page = makeEl(doc, 'section', `screen-ending ending--${ending.id}`);

    const art = makeEl(doc, 'div', 'ending-art');
    art.appendChild(
      makeImage(
        doc,
        resolveAssetUrl(IMAGE_MANIFEST[ending.imageId] ?? IMAGE_MANIFEST.act6_dembel),
        ending.title,
        'ending-art__img',
      ),
    );

    const content = makeEl(doc, 'div', 'ending-content');
    const endingHead = makeEl(doc, 'div', 'ending-head');
    const photoId = IMAGE_MANIFEST[ending.slavaPhotoId] ? ending.slavaPhotoId : 'slava_portrait';
    const endingPolaroid = makeEl(doc, 'figure', 'ending-polaroid');
    endingPolaroid.appendChild(
      makeImage(doc, resolveAssetUrl(IMAGE_MANIFEST[photoId]), ending.title, 'ending-polaroid__img'),
    );
    const endingHeading = makeEl(doc, 'div', 'ending-heading');
    endingHeading.append(
      makeEl(doc, 'div', 'ending-badge', ending.badge),
      makeEl(doc, 'h1', 'ending-title', ending.title),
      makeEl(doc, 'p', 'ending-subtitle', ending.subtitle),
    );
    endingHead.append(endingPolaroid, endingHeading);
    content.append(
      endingHead,
      makeEl(doc, 'p', 'ending-summary', ending.summary),
    );

    const voiceBar = makeEl(doc, 'div', 'ending-voice voice-bar');
    voiceBar.dataset.voiceId = ending.voiceId;
    const replayBtn = makeEl(doc, 'button', 'replay-btn', '▶ Повторить финальную реплику');
    replayBtn.type = 'button';
    replayBtn.addEventListener('click', () => {
      audio.unlock();
      audio.playVoice(ending.voiceId);
    });
    voiceBar.append(buildEq(doc, 5), replayBtn);
    content.appendChild(voiceBar);

    const stats = makeEl(doc, 'div', 'ending-stats');
    for (const key of STAT_KEYS) {
      const meta = STAT_META[key];
      const item = makeEl(doc, 'div', 'ending-stat');
      item.append(
        makeEl(doc, 'span', 'ending-stat__name', `${meta.icon} ${meta.label}`),
        makeEl(doc, 'span', `ending-stat__value stat-fill--${key}`, String(state.stats[key])),
      );
      stats.appendChild(item);
    }
    content.appendChild(stats);

    const openSet = new Set(knownUnlocked([...unlocked, ending.id]));
    const pillsWrap = makeEl(doc, 'div', 'ending-pills');
    pillsWrap.appendChild(
      makeEl(doc, 'div', 'ending-pills__title', `Открыто концовок: ${openSet.size} / ${TOTAL_ENDINGS}`),
    );
    const pillGrid = makeEl(doc, 'div', 'ending-pill-grid');
    for (const [id, item] of Object.entries(ENDINGS)) {
      const isOpen = openSet.has(id);
      const emoji = String(item.badge).split(' ')[0] ?? '🏅';
      const pill = makeEl(
        doc,
        'span',
        `ending-pill ${isOpen ? 'is-unlocked' : 'is-locked'}${id === ending.id ? ' is-current' : ''}`,
        isOpen ? `${emoji} ${item.title}` : '???',
      );
      pill.dataset.endingId = id;
      pillGrid.appendChild(pill);
    }
    pillsWrap.appendChild(pillGrid);
    content.appendChild(pillsWrap);

    const actions = makeEl(doc, 'div', 'ending-actions');
    const guideBtn = makeEl(doc, 'button', 'btn btn--ghost', '📋 Вся Памятка срочника');
    guideBtn.type = 'button';
    guideBtn.addEventListener('click', () => {
      audio.playUiClick();
      openGuideModal();
    });
    const restartBtn = makeEl(doc, 'button', 'btn btn--primary', '🔄 Пройти заново');
    restartBtn.type = 'button';
    restartBtn.addEventListener('click', () => {
      runLocked(() => {
        audio.playUiClick();
        startNewGame();
      });
    });
    actions.append(guideBtn, restartBtn);
    content.appendChild(actions);

    page.append(art, content);
    screenEl.appendChild(page);
    scrollTop();
  }

  function showInitialScreen() {
    if (readPassOk()) showTitle();
    else showKpp();
  }

  showInitialScreen();

  return {
    audio,
    showKpp,
    showTitle,
    startNewGame,
    getState: () => state,
    destroy: () => {
      disposePatrol?.();
      destroyMinigame();
      closeZeroModal();
      audio.stopAll();
    },
  };
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initApp(), { once: true });
  } else {
    initApp();
  }
}
    return { STAT_META: STAT_META, TIER_LABELS: TIER_LABELS, MINIGAME_TITLES: MINIGAME_TITLES, TOTAL_ENDINGS: TOTAL_ENDINGS, makeEl: makeEl, clearNode: clearNode, makeImage: makeImage, buildEq: buildEq, buildDeltaPills: buildDeltaPills, readPassOk: readPassOk, writePassOk: writePassOk, knownUnlocked: knownUnlocked, initApp: initApp };
  })();
})();
