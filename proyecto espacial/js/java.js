/**
 * STELLAR NAVIGATOR — script.js
 * Motor de simulación Three.js para viaje Sol → Próxima Centauri
 * Sistema de matrices 4×4, corrección A⁻¹, eventos espaciales, HUD
 */

'use strict';

// ══════════════════════════════════════════════════════
//  CONSTANTES Y CONFIGURACIÓN
// ══════════════════════════════════════════════════════
const AU = 50;          // 1 UA = 50 unidades Three.js (escala visual)
const LY_SCALE = 4000;  // Próxima Centauri a 4000 unidades (escala log)

const PLANET_DATA = {
  mercury: { name: 'MERCURIO', orbit: 0.39,  radius: 0.8,  color: 0x8a8a8a, emissive: 0x222222, speed: 0.047, au: 0.39 },
  venus:   { name: 'VENUS',    orbit: 0.72,  radius: 1.2,  color: 0xe8b86c, emissive: 0x3a2000, speed: 0.035, au: 0.72 },
  earth:   { name: 'TIERRA',   orbit: 1.00,  radius: 1.3,  color: 0x2a7fff, emissive: 0x001133, speed: 0.030, au: 1.00 },
  mars:    { name: 'MARTE',    orbit: 1.52,  radius: 1.0,  color: 0xc1440e, emissive: 0x2a0800, speed: 0.024, au: 1.52 },
  jupiter: { name: 'JÚPITER',  orbit: 5.20,  radius: 4.0,  color: 0xd6a96e, emissive: 0x1a0a00, speed: 0.013, au: 5.20 },
  saturn:  { name: 'SATURNO',  orbit: 9.58,  radius: 3.2,  color: 0xe8d5a3, emissive: 0x1a1200, speed: 0.010, au: 9.58 },
  uranus:  { name: 'URANO',    orbit: 19.2,  radius: 2.2,  color: 0x7de8e8, emissive: 0x003333, speed: 0.007, au: 19.2 },
  neptune: { name: 'NEPTUNO',  orbit: 30.05, radius: 2.0,  color: 0x2c4bff, emissive: 0x000d33, speed: 0.005, au: 30.05 },
};

const PROXIMA = {
  name: 'PRÓXIMA CENTAURI',
  position: new THREE.Vector3(LY_SCALE, 200, -LY_SCALE * 0.4),
  au: 4.24 * 63241, // AU equivalente
  ly: 4.24,
};

const EVENTS = [
  { name: 'CINTURÓN DE ASTEROIDES', trigger: (d) => d > 2.0 && d < 3.5, color: '#ffb300', intensity: 0.4 },
  { name: 'POZO GRAVITACIONAL JÚPITER', trigger: (d) => d > 4.5 && d < 6.5, color: '#ff6600', intensity: 0.7 },
  { name: 'VIENTO SOLAR INTENSO',    trigger: (d) => d < 0.5,             color: '#ff3c38', intensity: 0.5 },
  { name: 'RADIACIÓN CÓSMICA',       trigger: (d) => d > 20,              color: '#cc00ff', intensity: 0.3 },
  { name: 'ANOMALÍA MAGNÉTICA',      trigger: (d) => d > 8 && d < 12,    color: '#00ff88', intensity: 0.45 },
];

// ══════════════════════════════════════════════════════
//  ESTADO GLOBAL
// ══════════════════════════════════════════════════════
let scene, camera, renderer, clock;
let ship, shipGroup;
let planets = {}, planetMeshes = {}, orbitLines = {};
let starField, warpStars;
let sunMesh, sunLight, sunGlow;
let proximaMesh, proximaLight;
let asteroidBelt;

let targetKey = 'mercury';
let targetPosition = new THREE.Vector3();
let shipPosition  = new THREE.Vector3(0, 0, 0);
let shipVelocity  = new THREE.Vector3();
let shipQuat      = new THREE.Quaternion();

let warpActive      = false;
let autoTourActive  = false;
let autoTourIndex   = 0;
let simSpeed        = 1.0;
let travelTime      = 0;
let currentEvent    = null;
let isDeviated      = false;
let deviationMatrix = new THREE.Matrix4().identity();
let correctionMatrix= new THREE.Matrix4().identity();

const autoTourTargets = ['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune','proxima'];

// Matrices para telemetría
let shipTransformMatrix = new THREE.Matrix4();
let cameraTarget = new THREE.Vector3();

let eventLog = [];
let planetAngles = {};

// ══════════════════════════════════════════════════════
//  BOOT SEQUENCE
// ══════════════════════════════════════════════════════
const bootMessages = [
  'Inicializando motor Three.js…',
  'Cargando mapas estelares…',
  'Calibrando giroscopios cuánticos…',
  'Verificando matrices de navegación…',
  'Calculando efemérides planetarias…',
  'Configurando propulsores Warp…',
  'Conectando computador de vuelo…',
  'Sistema listo. Bienvenido, Comandante.',
];

function runBoot() {
  const bar    = document.getElementById('boot-bar');
  const status = document.getElementById('boot-status');
  const overlay = document.getElementById('boot-overlay');
  let step = 0;
  const total = bootMessages.length;

  function nextStep() {
    if (step >= total) {
      overlay.classList.add('fade-out');
      setTimeout(() => overlay.style.display = 'none', 900);
      return;
    }
    status.textContent = bootMessages[step];
    bar.style.width = ((step + 1) / total * 100) + '%';
    step++;
    setTimeout(nextStep, 300 + Math.random() * 200);
  }
  nextStep();
}

// ══════════════════════════════════════════════════════
//  INICIALIZACIÓN THREE.JS
// ══════════════════════════════════════════════════════
function init() {
  // Scene
  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x000008, 0.00015);

  // Camera
  camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 50000);
  camera.position.set(0, 40, 120);
  camera.lookAt(0, 0, 0);

  // Renderer
  renderer = new THREE.WebGLRenderer({
    canvas: document.getElementById('space-canvas'),
    antialias: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;

  clock = new THREE.Clock();

  // Build scene
  buildStarField();
  buildWarpStars();
  buildSun();
  buildPlanets();
  buildAsteroidBelt();
  buildProxima();
  buildShip();
  buildLighting();

  // Set initial target
  updateTarget('mercury');

  // Events
  window.addEventListener('resize', onResize);
  setupUI();
  runBoot();
  updateMinimap();

  animate();
}

// ══════════════════════════════════════════════════════
//  STARFIELD
// ══════════════════════════════════════════════════════
function buildStarField() {
  const count = 15000;
  const geo   = new THREE.BufferGeometry();
  const pos   = new Float32Array(count * 3);
  const colors= new Float32Array(count * 3);
  const sizes = new Float32Array(count);

  const palette = [
    [1.0, 0.9, 0.8], // yellow-white
    [0.8, 0.9, 1.0], // blue-white
    [1.0, 0.7, 0.5], // orange
    [0.7, 0.8, 1.0], // blue
    [1.0, 1.0, 1.0], // white
  ];

  for (let i = 0; i < count; i++) {
    const r = 8000 + Math.random() * 6000;
    const theta = Math.random() * Math.PI * 2;
    const phi   = Math.acos(2 * Math.random() - 1);
    pos[i*3]   = r * Math.sin(phi) * Math.cos(theta);
    pos[i*3+1] = r * Math.sin(phi) * Math.sin(theta) * 0.25; // flattened (galaxy disc)
    pos[i*3+2] = r * Math.cos(phi);

    const c = palette[Math.floor(Math.random() * palette.length)];
    colors[i*3]   = c[0];
    colors[i*3+1] = c[1];
    colors[i*3+2] = c[2];
    sizes[i] = 0.5 + Math.random() * 2.5;
  }

  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color',    new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('size',     new THREE.BufferAttribute(sizes, 1));

  const mat = new THREE.PointsMaterial({
    size: 1.5, vertexColors: true,
    sizeAttenuation: true,
    transparent: true, opacity: 0.85,
  });

  starField = new THREE.Points(geo, mat);
  scene.add(starField);

  // Milky Way band — extra stars in a band
  const mwCount = 8000;
  const mwGeo   = new THREE.BufferGeometry();
  const mwPos   = new Float32Array(mwCount * 3);
  const mwCol   = new Float32Array(mwCount * 3);
  for (let i = 0; i < mwCount; i++) {
    const r     = 3000 + Math.random() * 8000;
    const theta = Math.random() * Math.PI * 2;
    const band  = (Math.random() - 0.5) * 600;
    mwPos[i*3]   = r * Math.cos(theta);
    mwPos[i*3+1] = band;
    mwPos[i*3+2] = r * Math.sin(theta);
    const t = 0.5 + Math.random() * 0.5;
    mwCol[i*3]   = t * 0.7;
    mwCol[i*3+1] = t * 0.75;
    mwCol[i*3+2] = t;
  }
  mwGeo.setAttribute('position', new THREE.BufferAttribute(mwPos, 3));
  mwGeo.setAttribute('color',    new THREE.BufferAttribute(mwCol, 3));
  const mwMat = new THREE.PointsMaterial({ size: 1.0, vertexColors: true, transparent: true, opacity: 0.5 });
  const milkyWay = new THREE.Points(mwGeo, mwMat);
  scene.add(milkyWay);
}

// ══════════════════════════════════════════════════════
//  WARP STARS (para efecto warp)
// ══════════════════════════════════════════════════════
function buildWarpStars() {
  const count = 500;
  const geo   = new THREE.BufferGeometry();
  const pos   = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i*3]   = (Math.random() - 0.5) * 200;
    pos[i*3+1] = (Math.random() - 0.5) * 200;
    pos[i*3+2] = (Math.random() - 0.5) * 200;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ size: 1.0, color: 0x00f5ff, transparent: true, opacity: 0 });
  warpStars = new THREE.Points(geo, mat);
  scene.add(warpStars);
}

// ══════════════════════════════════════════════════════
//  SOL
// ══════════════════════════════════════════════════════
function buildSun() {
  const geo = new THREE.SphereGeometry(8, 64, 64);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
  sunMesh = new THREE.Mesh(geo, mat);
  scene.add(sunMesh);

  // Corona glow
  const glowGeo = new THREE.SphereGeometry(12, 32, 32);
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xff8800, transparent: true, opacity: 0.12, side: THREE.BackSide,
  });
  sunGlow = new THREE.Mesh(glowGeo, glowMat);
  scene.add(sunGlow);

  // Outer halo
  const halo2Geo = new THREE.SphereGeometry(18, 32, 32);
  const halo2Mat = new THREE.MeshBasicMaterial({
    color: 0xffaa00, transparent: true, opacity: 0.05, side: THREE.BackSide,
  });
  scene.add(new THREE.Mesh(halo2Geo, halo2Mat));

  sunLight = new THREE.PointLight(0xffe8aa, 3.0, 5000);
  scene.add(sunLight);
}

// ══════════════════════════════════════════════════════
//  PLANETAS
// ══════════════════════════════════════════════════════
function buildPlanets() {
  Object.keys(PLANET_DATA).forEach(key => {
    const d = PLANET_DATA[key];
    const dist = logScale(d.orbit) * AU;

    planetAngles[key] = Math.random() * Math.PI * 2;

    // Orbit line
    const orbitGeo = new THREE.BufferGeometry();
    const points = [];
    for (let i = 0; i <= 128; i++) {
      const a = (i / 128) * Math.PI * 2;
      points.push(new THREE.Vector3(Math.cos(a) * dist, 0, Math.sin(a) * dist));
    }
    orbitGeo.setFromPoints(points);
    const orbitMat = new THREE.LineBasicMaterial({ color: 0x00f5ff, transparent: true, opacity: 0.15 });
    orbitLines[key] = new THREE.Line(orbitGeo, orbitMat);
    scene.add(orbitLines[key]);

    // Planet mesh
    const geo = new THREE.SphereGeometry(d.radius, 32, 32);
    const mat = new THREE.MeshPhongMaterial({
      color:    d.color,
      emissive: d.emissive,
      shininess: 30,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    planetMeshes[key] = mesh;
    scene.add(mesh);

    // Label (sprite)
    addPlanetLabel(key, d.name, mesh);

    // Saturn rings
    if (key === 'saturn') {
      addSaturnRings(mesh);
    }
    // Jupiter bands
    if (key === 'jupiter') {
      mat.color.set(0xd6a96e);
    }

    planets[key] = { ...d, mesh, dist };
  });
}

function logScale(auDist) {
  return 1 + Math.log10(1 + auDist * 3) * 2.5;
}

function addSaturnRings(parent) {
  const rGeo = new THREE.RingGeometry(4.5, 8.0, 64);
  const rMat = new THREE.MeshBasicMaterial({
    color: 0xc8b89a, side: THREE.DoubleSide, transparent: true, opacity: 0.7,
  });
  const ring = new THREE.Mesh(rGeo, rMat);
  ring.rotation.x = Math.PI / 2.5;
  parent.add(ring);
}

function addPlanetLabel(key, name, mesh) {
  // We'll render labels in CSS overlay via DOM; skip canvas texture for performance
}

// ══════════════════════════════════════════════════════
//  CINTURÓN DE ASTEROIDES
// ══════════════════════════════════════════════════════
function buildAsteroidBelt() {
  const count = 1200;
  const geo   = new THREE.BufferGeometry();
  const pos   = new Float32Array(count * 3);
  const innerR = logScale(2.2) * AU;
  const outerR = logScale(3.2) * AU;

  for (let i = 0; i < count; i++) {
    const r     = innerR + Math.random() * (outerR - innerR);
    const theta = Math.random() * Math.PI * 2;
    const y     = (Math.random() - 0.5) * 4;
    pos[i*3]   = r * Math.cos(theta);
    pos[i*3+1] = y;
    pos[i*3+2] = r * Math.sin(theta);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ size: 0.8, color: 0x888888, transparent: true, opacity: 0.7 });
  asteroidBelt = new THREE.Points(geo, mat);
  scene.add(asteroidBelt);
}

// ══════════════════════════════════════════════════════
//  PRÓXIMA CENTAURI
// ══════════════════════════════════════════════════════
function buildProxima() {
  const geo = new THREE.SphereGeometry(5, 32, 32);
  const mat = new THREE.MeshBasicMaterial({ color: 0xff4444 });
  proximaMesh = new THREE.Mesh(geo, mat);
  proximaMesh.position.copy(PROXIMA.position);
  scene.add(proximaMesh);

  // Glow
  const gGeo = new THREE.SphereGeometry(9, 32, 32);
  const gMat = new THREE.MeshBasicMaterial({ color: 0xff2200, transparent: true, opacity: 0.1, side: THREE.BackSide });
  const g = new THREE.Mesh(gGeo, gMat);
  proximaMesh.add(g);

  proximaLight = new THREE.PointLight(0xff4400, 2.0, 2000);
  proximaLight.position.copy(PROXIMA.position);
  scene.add(proximaLight);
}

// ══════════════════════════════════════════════════════
//  NAVE ESPACIAL
// ══════════════════════════════════════════════════════
function buildShip() {
  shipGroup = new THREE.Group();

  // Hull principal
  const bodyGeo = new THREE.ConeGeometry(1.0, 4.0, 8);
  const bodyMat = new THREE.MeshPhongMaterial({ color: 0x88ccff, emissive: 0x001133, shininess: 80 });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.rotation.x = -Math.PI / 2;
  shipGroup.add(body);

  // Alas
  const wingGeo = new THREE.BoxGeometry(5, 0.15, 1.5);
  const wingMat = new THREE.MeshPhongMaterial({ color: 0x4488bb, emissive: 0x001122 });
  const wings = new THREE.Mesh(wingGeo, wingMat);
  wings.position.z = 0.5;
  shipGroup.add(wings);

  // Motor glow
  const thrustGeo = new THREE.SphereGeometry(0.5, 16, 16);
  const thrustMat = new THREE.MeshBasicMaterial({ color: 0x00f5ff, transparent: true, opacity: 0.8 });
  const thrust = new THREE.Mesh(thrustGeo, thrustMat);
  thrust.position.z = 2.2;
  thrust.name = 'thrust';
  shipGroup.add(thrust);

  // Engine light
  const eLight = new THREE.PointLight(0x00f5ff, 1.5, 20);
  eLight.position.z = 2.5;
  shipGroup.add(eLight);

  shipPosition.set(0, 0, 0);
  shipGroup.position.copy(shipPosition);
  scene.add(shipGroup);
  ship = shipGroup;
}

// ══════════════════════════════════════════════════════
//  ILUMINACIÓN AMBIENTAL
// ══════════════════════════════════════════════════════
function buildLighting() {
  const ambient = new THREE.AmbientLight(0x111133, 0.5);
  scene.add(ambient);

  const dirLight = new THREE.DirectionalLight(0xffe8aa, 0.3);
  dirLight.position.set(1, 1, 0);
  scene.add(dirLight);
}

// ══════════════════════════════════════════════════════
//  ACTUALIZAR DESTINO
// ══════════════════════════════════════════════════════
function updateTarget(key) {
  targetKey = key;

  // Update button states
  document.querySelectorAll('.dest-btn').forEach(btn => btn.classList.remove('active'));
  const activeBtn = document.querySelector(`[data-target="${key}"]`);
  if (activeBtn) activeBtn.classList.add('active');

  // Set target position
  if (key === 'proxima') {
    targetPosition.copy(PROXIMA.position);
  } else {
    targetPosition.copy(planetMeshes[key].position);
  }

  document.getElementById('tele-target').textContent = key === 'proxima' ? 'PRÓXIMA CENTAURI' : PLANET_DATA[key].name;
  logEvent(`Nuevo destino: ${key === 'proxima' ? 'PRÓXIMA CENTAURI' : PLANET_DATA[key].name}`, false);
}

// ══════════════════════════════════════════════════════
//  SISTEMA DE MATRICES 4×4
// ══════════════════════════════════════════════════════
function buildTransformMatrix(pos, quat, scale) {
  const m = new THREE.Matrix4();
  m.compose(pos, quat, scale || new THREE.Vector3(1,1,1));
  return m;
}

function buildDeviationMatrix(intensity) {
  // Matriz de perturbación aleatoria
  const m = new THREE.Matrix4();
  const r = () => (Math.random() - 0.5) * intensity;
  m.set(
    1 + r()*0.1,  r()*0.05,     r()*0.05,     r() * 5,
    r()*0.05,     1 + r()*0.1,  r()*0.05,     r() * 5,
    r()*0.05,     r()*0.05,     1 + r()*0.1,  r() * 5,
    0,            0,            0,            1
  );
  return m;
}

function matrixInverse(m) {
  const inv = new THREE.Matrix4();
  inv.copy(m).invert();
  return inv;
}

function renderMatrix(tbodyId, m) {
  const e  = m.elements; // column-major
  const tbody = document.getElementById(tbodyId);
  if (!tbody) return;
  tbody.innerHTML = '';
  // Display as row-major for readability
  const rows = [
    [e[0],e[4],e[8], e[12]],
    [e[1],e[5],e[9], e[13]],
    [e[2],e[6],e[10],e[14]],
    [e[3],e[7],e[11],e[15]],
  ];
  rows.forEach((row, ri) => {
    const tr = document.createElement('tr');
    row.forEach((val, ci) => {
      const td = document.createElement('td');
      td.textContent = val.toFixed(3);
      // Highlight diagonal
      if (ri === ci) td.classList.add('matrix-highlight');
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
}

// ══════════════════════════════════════════════════════
//  EVENTOS ESPACIALES
// ══════════════════════════════════════════════════════
function checkSpaceEvents(auDist) {
  let active = null;
  EVENTS.forEach(ev => {
    if (ev.trigger(auDist)) active = ev;
  });

  const el = document.getElementById('tele-event');
  if (active) {
    if (!currentEvent || currentEvent.name !== active.name) {
      currentEvent = active;
      el.textContent = active.name;
      el.className = 'tele-value danger';
      logEvent(`⚠ Evento: ${active.name}`, true);
    }

    // Apply deviation matrix
    if (!warpActive) {
      const newDev = buildDeviationMatrix(active.intensity * 0.15);
      deviationMatrix.multiply(newDev);
      // Extract translation perturbation
      const dx = (Math.random() - 0.5) * active.intensity * 0.3;
      const dy = (Math.random() - 0.5) * active.intensity * 0.1;
      const dz = (Math.random() - 0.5) * active.intensity * 0.3;
      shipPosition.x += dx;
      shipPosition.y += dy;
      shipPosition.z += dz;
      isDeviated = true;
    }
  } else {
    if (currentEvent) {
      logEvent(`✓ Evento terminado: ${currentEvent.name}`, false);
      currentEvent = null;
    }
    el.textContent = 'NINGUNO';
    el.className = 'tele-value ok';
    isDeviated = false;
  }

  document.getElementById('tele-trajectory').textContent = isDeviated ? 'DESVIADA' : 'ESTABLE';
  document.getElementById('tele-trajectory').className   = isDeviated ? 'tele-value danger' : 'tele-value ok';
}

// ══════════════════════════════════════════════════════
//  CORRECCIÓN WARP (A⁻¹)
// ══════════════════════════════════════════════════════
function activateWarp() {
  if (warpActive) {
    deactivateWarp(); return;
  }
  warpActive = true;
  document.getElementById('warp-btn').classList.add('active');
  document.getElementById('hud-warp').textContent = 'ACTIVO';
  document.getElementById('hud-warp').style.color  = '#00f5ff';

  // Flash overlay
  const ov = document.getElementById('warp-overlay');
  ov.classList.add('active');
  setTimeout(() => ov.classList.remove('active'), 400);

  // Reset deviation
  deviationMatrix.identity();
  isDeviated = false;

  // Warp stars
  if (warpStars) warpStars.material.opacity = 0.8;

  logEvent('⚡ WARP DRIVE activado — Corrección A⁻¹', false);
}

function deactivateWarp() {
  warpActive = false;
  document.getElementById('warp-btn').classList.remove('active');
  document.getElementById('hud-warp').textContent = 'OFF';
  document.getElementById('hud-warp').style.color  = '';
  if (warpStars) warpStars.material.opacity = 0;
  logEvent('Warp Drive desactivado', false);
}

// ══════════════════════════════════════════════════════
//  UTILS — DISTANCIA UA / LY
// ══════════════════════════════════════════════════════
function getDistanceToTarget() {
  const d3d = shipPosition.distanceTo(targetPosition);
  if (targetKey === 'proxima') {
    const ly  = d3d / LY_SCALE * 4.24;
    return { val: ly.toFixed(4), unit: 'años luz', au: ly * 63241 };
  }
  const au = d3d / AU;
  return { val: au.toFixed(4), unit: 'UA', au };
}

function getShipAU() {
  return shipPosition.length() / AU;
}

// ══════════════════════════════════════════════════════
//  LOG DE EVENTOS
// ══════════════════════════════════════════════════════
function logEvent(text, isDanger) {
  const now = new Date();
  const t   = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}:${String(now.getSeconds()).padStart(2,'0')}`;
  eventLog.unshift({ t, text, isDanger });
  if (eventLog.length > 15) eventLog.pop();
  renderEventLog();
}

function renderEventLog() {
  const el = document.getElementById('event-log');
  el.innerHTML = eventLog.slice(0,6).map(e =>
    `<div class="event-entry ${e.isDanger ? 'danger' : ''}">
      <span class="ev-time">${e.t}</span>
      <span class="ev-text">${e.text}</span>
    </div>`
  ).join('');
}

// ══════════════════════════════════════════════════════
//  AUTO TOUR
// ══════════════════════════════════════════════════════
function startAutoTour() {
  autoTourActive = true;
  autoTourIndex  = 0;
  updateTarget(autoTourTargets[0]);
  activateWarp();
  document.getElementById('auto-tour-btn').textContent = '⏹ DETENER TOUR';
  logEvent('▶ Auto-Tour iniciado', false);
}

function stopAutoTour() {
  autoTourActive = false;
  deactivateWarp();
  document.getElementById('auto-tour-btn').textContent = '▶ AUTO-TOUR COMPLETO';
  logEvent('Tour detenido', false);
}

function checkAutoTourProgress() {
  if (!autoTourActive) return;
  const dist = shipPosition.distanceTo(targetPosition);
  const arrivalThresh = targetKey === 'proxima' ? 80 : 18;
  if (dist < arrivalThresh) {
    showArrival(targetKey);
    autoTourIndex++;
    if (autoTourIndex < autoTourTargets.length) {
      setTimeout(() => updateTarget(autoTourTargets[autoTourIndex]), 2000);
    } else {
      setTimeout(stopAutoTour, 3000);
    }
  }
}

function showArrival(key) {
  const name = key === 'proxima' ? 'PRÓXIMA CENTAURI' : PLANET_DATA[key].name;
  document.getElementById('toast-title').textContent = '✦ LLEGADA';
  document.getElementById('toast-body').textContent  = name;
  const toast = document.getElementById('arrival-toast');
  toast.classList.remove('hidden');
  setTimeout(() => toast.classList.add('hidden'), 3500);
  logEvent(`✦ Llegada a ${name}`, false);
}

// ══════════════════════════════════════════════════════
//  MINIMAP
// ══════════════════════════════════════════════════════
function updateMinimap() {
  const canvas = document.getElementById('minimap');
  const ctx    = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(0,0,0,0.8)';
  ctx.fillRect(0, 0, W, H);

  const scale = 1.8;
  const cx = W / 2, cy = H / 2;

  // Draw orbits
  const maxOrbit = logScale(30.05) * AU;
  Object.keys(PLANET_DATA).forEach(key => {
    const d = PLANET_DATA[key];
    const r = (logScale(d.orbit) * AU / maxOrbit) * (Math.min(W,H)/2 - 10) * scale;
    if (r > W/2) return;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI*2);
    ctx.strokeStyle = 'rgba(0,245,255,0.15)';
    ctx.lineWidth = 0.5;
    ctx.stroke();

    // Planet dot
    const pm = planetMeshes[key];
    if (!pm) return;
    const px = (pm.position.x / maxOrbit) * (Math.min(W,H)/2 - 10) * scale + cx;
    const py = (pm.position.z / maxOrbit) * (Math.min(W,H)/2 - 10) * scale + cy;
    ctx.beginPath();
    ctx.arc(px, py, 2, 0, Math.PI*2);
    ctx.fillStyle = '#' + PLANET_DATA[key].color.toString(16).padStart(6,'0');
    ctx.fill();
  });

  // Sun
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI*2);
  ctx.fillStyle = '#ffe066';
  ctx.fill();

  // Ship
  const sx = (shipPosition.x / maxOrbit) * (Math.min(W,H)/2 - 10) * scale + cx;
  const sy = (shipPosition.z / maxOrbit) * (Math.min(W,H)/2 - 10) * scale + cy;
  ctx.beginPath();
  ctx.arc(sx, sy, 2.5, 0, Math.PI*2);
  ctx.fillStyle = '#00f5ff';
  ctx.shadowColor = '#00f5ff';
  ctx.shadowBlur  = 5;
  ctx.fill();
  ctx.shadowBlur = 0;
}

// ══════════════════════════════════════════════════════
//  UI SETUP
// ══════════════════════════════════════════════════════
function setupUI() {
  document.querySelectorAll('.dest-btn').forEach(btn => {
    btn.addEventListener('click', () => updateTarget(btn.dataset.target));
  });

  document.getElementById('warp-btn').addEventListener('click', activateWarp);

  document.getElementById('auto-tour-btn').addEventListener('click', () => {
    if (autoTourActive) stopAutoTour(); else startAutoTour();
  });

  document.getElementById('speed-slider').addEventListener('input', function() {
    simSpeed = parseFloat(this.value);
    document.getElementById('speed-display').textContent = simSpeed.toFixed(1) + '×';
  });
}

// ══════════════════════════════════════════════════════
//  RESIZE
// ══════════════════════════════════════════════════════
function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

// ══════════════════════════════════════════════════════
//  HUD UPDATE
// ══════════════════════════════════════════════════════
let hudTimer = 0;
function updateHUD(dt) {
  hudTimer += dt;
  travelTime += dt;

  // Position
  document.getElementById('pos-x').textContent = shipPosition.x.toFixed(2);
  document.getElementById('pos-y').textContent = shipPosition.y.toFixed(2);
  document.getElementById('pos-z').textContent = shipPosition.z.toFixed(2);

  // Distance
  const distInfo = getDistanceToTarget();
  document.getElementById('tele-distance').textContent = `${distInfo.val} ${distInfo.unit}`;

  // Speed
  const spd = shipVelocity.length() / AU;
  document.getElementById('tele-speed').textContent = (spd * 60).toFixed(3) + ' UA/s';

  // Pitch/Yaw (euler from quat)
  const euler = new THREE.Euler().setFromQuaternion(shipQuat);
  document.getElementById('hud-pitch').textContent = (euler.x * 180 / Math.PI).toFixed(1) + '°';
  document.getElementById('hud-yaw').textContent   = (euler.y * 180 / Math.PI).toFixed(1) + '°';

  // Gravity proxy
  const au = getShipAU();
  const g  = Math.max(0, 1 / (au * au + 0.001));
  document.getElementById('hud-gravity').textContent = Math.min(g, 9.99).toFixed(3) + ' g';

  // Radiation
  const rad = au < 0.5 ? 'ALTA' : au < 2 ? 'MEDIA' : 'BAJA';
  document.getElementById('hud-radiation').textContent = rad;
  document.getElementById('hud-radiation').style.color = rad === 'ALTA' ? '#ff3c38' : rad === 'MEDIA' ? '#ffb300' : '#39ff14';

  // Travel time
  const h = Math.floor(travelTime / 3600);
  const m = Math.floor((travelTime % 3600) / 60);
  const s = Math.floor(travelTime % 60);
  document.getElementById('tele-time').textContent =
    `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;

  // Matrices — update every 0.25s for readability
  if (hudTimer > 0.25) {
    hudTimer = 0;
    // Compose current ship transform matrix
    shipTransformMatrix.compose(
      shipPosition,
      shipQuat,
      new THREE.Vector3(1,1,1)
    );
    // If deviated, multiply by deviation
    if (isDeviated && !warpActive) {
      shipTransformMatrix.multiply(deviationMatrix);
    }
    renderMatrix('matrix-body', shipTransformMatrix);

    // Inverse (correction) matrix
    correctionMatrix = matrixInverse(deviationMatrix);
    renderMatrix('inv-matrix-body', correctionMatrix);
  }

  // Space events
  checkSpaceEvents(au);

  // Auto-tour
  checkAutoTourProgress();

  // Minimap
  updateMinimap();

  // Ship status
  const statusEl = document.getElementById('ship-status-top');
  if (warpActive) {
    statusEl.textContent = 'WARP';
    statusEl.className   = 'tb-value status-warn';
  } else if (isDeviated) {
    statusEl.textContent = 'DESVIADA';
    statusEl.className   = 'tb-value status-err';
  } else {
    statusEl.textContent = 'NOMINAL';
    statusEl.className   = 'tb-value status-ok';
  }
}

// ══════════════════════════════════════════════════════
//  ANIMACIÓN PRINCIPAL
// ══════════════════════════════════════════════════════
function animate() {
  requestAnimationFrame(animate);

  const rawDt = clock.getDelta();
  const dt    = Math.min(rawDt * simSpeed, 0.1);

  // Rotate planets
  Object.keys(PLANET_DATA).forEach(key => {
    const d    = PLANET_DATA[key];
    const dist = logScale(d.orbit) * AU;
    planetAngles[key] += d.speed * dt * simSpeed * 0.3;
    const x = Math.cos(planetAngles[key]) * dist;
    const z = Math.sin(planetAngles[key]) * dist;
    planetMeshes[key].position.set(x, 0, z);
    planetMeshes[key].rotation.y += dt * 0.5;
  });

  // Update target position (planets move)
  if (targetKey !== 'proxima') {
    targetPosition.copy(planetMeshes[targetKey].position);
  }

  // Ship movement
  const direction = new THREE.Vector3().subVectors(targetPosition, shipPosition);
  const distance  = direction.length();

  if (distance > 5) {
    direction.normalize();
    const baseSpeed = warpActive ? 120 : 35;
    const spd = baseSpeed * simSpeed * dt;
    const move = Math.min(spd, distance * 0.05 + spd * 0.95);

    // If warp: apply correction matrix to keep trajectory
    if (warpActive) {
      // Apply inverse correction: remove deviation
      const corrDir = direction.clone().applyMatrix4(correctionMatrix);
      corrDir.normalize();
      shipVelocity.lerp(corrDir.multiplyScalar(move), 0.15);
    } else {
      shipVelocity.lerp(direction.multiplyScalar(move), 0.08);
    }

    shipPosition.add(shipVelocity);

    // Smooth ship orientation toward velocity
    if (shipVelocity.length() > 0.01) {
      const targetQuat = new THREE.Quaternion();
      const lookDir    = shipVelocity.clone().normalize();
      const m          = new THREE.Matrix4().lookAt(
        new THREE.Vector3(0,0,0),
        lookDir.negate(),
        new THREE.Vector3(0,1,0)
      );
      targetQuat.setFromRotationMatrix(m);
      shipQuat.slerp(targetQuat, 0.06);
    }
  } else {
    shipVelocity.multiplyScalar(0.9);
  }

  ship.position.copy(shipPosition);
  ship.quaternion.copy(shipQuat);

  // Thrust pulse
  const thrust = ship.getObjectByName('thrust');
  if (thrust) {
    const s = warpActive ? 1.5 + Math.sin(Date.now() * 0.01) * 0.5 : 1 + Math.sin(Date.now() * 0.005) * 0.3;
    thrust.scale.setScalar(s);
    thrust.material.opacity = warpActive ? 0.9 : 0.6;
    thrust.material.color.set(warpActive ? 0x88ffff : 0x00f5ff);
  }

  // Sun rotation / pulse
  if (sunMesh) sunMesh.rotation.y += dt * 0.05;
  if (sunGlow) {
    sunGlow.scale.setScalar(1 + Math.sin(Date.now() * 0.002) * 0.05);
  }

  // Proxima twinkle
  if (proximaMesh) {
    proximaMesh.rotation.y += dt * 0.1;
    proximaMesh.scale.setScalar(1 + Math.sin(Date.now() * 0.003) * 0.08);
  }

  // Asteroid belt rotation
  if (asteroidBelt) asteroidBelt.rotation.y += dt * 0.005;

  // Warp stars effect
  if (warpStars) {
    if (warpActive) {
      const pos = warpStars.geometry.attributes.position.array;
      for (let i = 0; i < pos.length; i += 3) {
        pos[i+2] -= dt * 80;
        if (pos[i+2] < -150) pos[i+2] = 150;
      }
      warpStars.geometry.attributes.position.needsUpdate = true;
      warpStars.position.copy(shipPosition);
    }
  }

  // Camera Lerp — follow ship
  const camOffset = new THREE.Vector3(0, 15, 55);
  const idealCamPos = shipPosition.clone().add(camOffset);
  camera.position.lerp(idealCamPos, 0.04);

  // Camera look target — slightly ahead of ship in direction of travel
  const lookAhead = shipPosition.clone().add(shipVelocity.clone().normalize().multiplyScalar(20));
  cameraTarget.lerp(lookAhead, 0.05);
  camera.lookAt(cameraTarget);

  // Background star field follows camera slowly
  starField.position.lerp(camera.position, 0.002);

  // HUD
  updateHUD(rawDt);

  renderer.render(scene, camera);
}

// ══════════════════════════════════════════════════════
//  START
// ══════════════════════════════════════════════════════
window.addEventListener('DOMContentLoaded', () => {
  init();
  logEvent('Sistema inicializado. Bienvenido, Comandante.', false);
  logEvent('Destino inicial: MERCURIO', false);
});