import * as THREE from './vendor/three.module.js';

const canvas = document.getElementById('scene');
const tossButton = document.getElementById('toss-button');
const replayButton = document.getElementById('replay-button');
const statusNode = document.getElementById('lab-status');
const resultNode = document.getElementById('lab-result');
const errorNode = document.getElementById('lab-error');
const readout = document.getElementById('face-readout');

const RADIUS = 1.12;
const THICKNESS = 0.2;
const HOLE = 0.28;
const GROUND_Y = 0;
const COIN_Y = THICKNESS / 2 + 0.012;

let busy = false;
let lastFaces = null;
let lastLine = null;
let animationToken = 0;

function setStatus(text) {
  statusNode.textContent = text;
}
function clearError() {
  errorNode.hidden = true;
  errorNode.textContent = '';
}
function showError(error) {
  errorNode.hidden = false;
  errorNode.textContent = error.message || String(error);
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(canvas.clientWidth || 900, canvas.clientHeight || 620, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x080e17);
scene.fog = new THREE.Fog(0x080e17, 11, 23);

const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
camera.position.set(0, 5.1, 10.8);
camera.lookAt(0, 1.0, 0);

const ambient = new THREE.HemisphereLight(0xf0dfc2, 0x1b2637, 1.25);
scene.add(ambient);

const key = new THREE.DirectionalLight(0xffe2b0, 3.1);
key.position.set(4.5, 8, 5);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -6;
key.shadow.camera.right = 6;
key.shadow.camera.top = 6;
key.shadow.camera.bottom = -6;
key.shadow.camera.near = 0.5;
key.shadow.camera.far = 22;
key.shadow.bias = -0.0003;
scene.add(key);

const fill = new THREE.DirectionalLight(0x8fb7e8, 1.2);
fill.position.set(-5, 4, -4);
scene.add(fill);

const rim = new THREE.PointLight(0xd9b376, 10, 18, 2);
rim.position.set(-3, 3.4, 2.5);
scene.add(rim);

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(11, 96),
  new THREE.MeshPhysicalMaterial({ color: 0x0e1722, roughness: 0.88, metalness: 0.15 }),
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = GROUND_Y - 0.004;
ground.receiveShadow = true;
scene.add(ground);

for (const [radius, opacity] of [
  [4.3, 0.12],
  [6.1, 0.07],
  [7.8, 0.04],
]) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius, radius + 0.012, 96),
    new THREE.MeshBasicMaterial({
      color: 0xc6a46e,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = GROUND_Y;
  scene.add(ring);
}

function drawFace(back) {
  const size = 1024;
  const canvasFace = document.createElement('canvas');
  canvasFace.width = size;
  canvasFace.height = size;
  const ctx = canvasFace.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.translate(size / 2, size / 2);
  ctx.strokeStyle = 'rgba(239, 205, 143, .78)';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(0, 0, 438, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 230, 177, .22)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 415, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(239, 205, 143, .65)';
  ctx.lineWidth = 9;
  ctx.strokeRect(-138, -138, 276, 276);
  ctx.strokeStyle = 'rgba(245, 214, 150, .16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-122, -122, 244, 244);
  ctx.fillStyle = 'rgba(240, 207, 146, .96)';
  ctx.shadowColor = 'rgba(28, 14, 3, .85)';
  ctx.font = '600 154px "Noto Serif SC", "Songti SC", "SimSun", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(255, 225, 160, .22)';
  ctx.shadowBlur = 2;
  const chars = back ? ['寶', '泉', '通', '寶'] : ['乾', '隆', '通', '寶'];
  ctx.fillText(chars[0], 0, -290);
  ctx.fillText(chars[1], 0, 296);
  ctx.fillText(chars[2], 286, 0);
  ctx.fillText(chars[3], -286, 0);
  if (back) {
    ctx.fillStyle = 'rgba(238, 203, 140, .8)';
    ctx.font = '600 45px "Noto Serif SC", serif';
    ctx.fillText('寶泉局', 0, -62);
  }
  return canvasFace;
}

function drawBump(back) {
  const canvasFace = document.createElement('canvas');
  canvasFace.width = 1024;
  canvasFace.height = 1024;
  const ctx = canvasFace.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 1024, 1024);
  ctx.translate(512, 512);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.arc(0, 0, 438, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 12;
  ctx.strokeRect(-140, -140, 280, 280);
  ctx.fillStyle = '#fff';
  ctx.font = '600 154px "Noto Serif SC", "Songti SC", "SimSun", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const chars = back ? ['寶', '泉', '通', '寶'] : ['乾', '隆', '通', '寶'];
  ctx.fillText(chars[0], 0, -290);
  ctx.fillText(chars[1], 0, 296);
  ctx.fillText(chars[2], 286, 0);
  ctx.fillText(chars[3], -286, 0);
  return canvasFace;
}

const faceTextures = new Map();
function faceMaterial(back) {
  const key = back ? 'back' : 'front';
  if (!faceTextures.has(key)) {
    const map = new THREE.CanvasTexture(drawFace(back));
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const bump = new THREE.CanvasTexture(drawBump(back));
    bump.colorSpace = THREE.NoColorSpace;
    faceTextures.set(key, { map, bump });
  }
  const textures = faceTextures.get(key);
  return new THREE.MeshPhysicalMaterial({
    map: textures.map,
    bumpMap: textures.bump,
    bumpScale: 0.026,
    transparent: true,
    alphaTest: 0.06,
    depthWrite: false,
    side: THREE.DoubleSide,
    metalness: 0.46,
    roughness: 0.38,
    clearcoat: 0.18,
    clearcoatRoughness: 0.3,
  });
}

function createCoin(index) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, RADIUS, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.moveTo(-HOLE, -HOLE);
  hole.lineTo(HOLE, -HOLE);
  hole.lineTo(HOLE, HOLE);
  hole.lineTo(-HOLE, HOLE);
  hole.closePath();
  shape.holes.push(hole);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: THICKNESS,
    bevelEnabled: true,
    bevelSegments: 5,
    steps: 2,
    bevelSize: 0.035,
    bevelThickness: 0.028,
    curveSegments: 96,
  });
  geometry.center();
  const bronze = new THREE.MeshPhysicalMaterial({
    color: 0x8b5e2c,
    metalness: 0.94,
    roughness: 0.31,
    clearcoat: 0.22,
    clearcoatRoughness: 0.25,
  });
  const body = new THREE.Mesh(geometry, bronze);
  body.castShadow = true;
  body.receiveShadow = true;
  const root = new THREE.Group();
  root.add(body);

  const faceGeometry = new THREE.CircleGeometry(RADIUS * 0.97, 96);
  const front = new THREE.Mesh(faceGeometry, faceMaterial(false));
  front.position.z = THICKNESS / 2 + 0.045;
  front.renderOrder = 2;
  root.add(front);
  const back = new THREE.Mesh(faceGeometry, faceMaterial(true));
  back.position.z = -THICKNESS / 2 - 0.045;
  back.rotation.y = Math.PI;
  back.renderOrder = 2;
  root.add(back);

  root.position.set((index - 1) * 2.35, COIN_Y, 0);
  root.rotation.x = -Math.PI / 2;
  root.rotation.z = (index - 1) * 0.09;
  root.userData.baseX = root.position.x;
  root.userData.baseZ = 0;
  root.userData.phase = index * 0.9;
  scene.add(root);
  return root;
}

const coins = [createCoin(0), createCoin(1), createCoin(2)];

function updateCamera() {
  const width = canvas.clientWidth || 900;
  const height = canvas.clientHeight || 620;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  camera.position.set(0, width < 600 ? 5.8 : 5.1, width < 600 ? 13.4 : 10.8);
  camera.lookAt(0, 1.0, 0);
}
window.addEventListener('resize', updateCamera);
updateCamera();

function frame(time) {
  const t = time / 1000;
  coins.forEach((coin, index) => {
    if (coin.userData.landed) {
      coin.position.y = COIN_Y + Math.sin(t * 1.3 + index) * 0.006;
    }
  });
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function targetRotation(face, index) {
  const fullTurns = 2 + index;
  return face === 'back'
    ? Math.PI / 2 + Math.PI * 2 * fullTurns
    : -Math.PI / 2 + Math.PI * 2 * fullTurns;
}

function animateToss(faces) {
  animationToken += 1;
  const token = animationToken;
  const duration = 2200;
  const start = performance.now();
  const initial = coins.map((coin) => ({
    x: coin.position.x,
    y: coin.position.y,
    z: coin.position.z,
    rx: coin.rotation.x,
    ry: coin.rotation.y,
    rz: coin.rotation.z,
    target: targetRotation(faces[coins.indexOf(coin)], coins.indexOf(coin)),
  }));
  coins.forEach((coin) => {
    coin.userData.landed = false;
    coin.userData.baseX = (coins.indexOf(coin) - 1) * 2.35;
  });
  readout.innerHTML =
    '<span class="readout-title">铜钱腾空</span><span class="readout-copy">动画结束后才显示真实币面。</span>';
  setStatus('真实 API 返回已锁定 · 正在投掷');
  return new Promise((resolve) => {
    function step(now) {
      if (token !== animationToken) {
        resolve();
        return;
      }
      const t = Math.min((now - start) / duration, 1);
      const eased = easeOutCubic(t);
      coins.forEach((coin, index) => {
        const from = initial[index];
        const lift = Math.sin(Math.PI * t) * (2.8 + index * 0.35);
        const bounce = t > 0.82 ? Math.sin((t - 0.82) * Math.PI * 5) * (1 - t) * 0.16 : 0;
        coin.position.x = from.x + Math.sin(t * Math.PI + index) * 0.22 * (1 - t);
        coin.position.y = COIN_Y + lift + bounce;
        coin.position.z = from.z + Math.cos(t * Math.PI + index) * 0.24 * (1 - t);
        coin.rotation.x = from.rx + (from.target - from.rx) * eased;
        coin.rotation.y = from.ry + Math.PI * 2 * (index + 1) * eased;
        coin.rotation.z = from.rz + Math.sin(t * Math.PI * 2 + index) * 0.18 * (1 - t);
      });
      renderer.render(scene, camera);
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        coins.forEach((coin, index) => {
          coin.position.set((index - 1) * 2.35, COIN_Y, 0);
          coin.rotation.set(targetRotation(faces[index], index), 0, (index - 1) * 0.09);
          coin.userData.landed = true;
        });
        renderer.render(scene, camera);
        resolve();
      }
    }
    requestAnimationFrame(step);
  });
}

function faceLabel(face) {
  return face === 'front' ? '正' : '反';
}

function renderResult(faces, line) {
  resultNode.hidden = false;
  resultNode.replaceChildren();
  const title = document.createElement('strong');
  title.textContent = '本次真实币面';
  resultNode.append(title);
  faces.forEach((face, index) => {
    const chip = document.createElement('span');
    chip.textContent = `币 ${index + 1}：${faceLabel(face)}`;
    resultNode.append(chip);
  });
  const state = line.changing ? '变爻' : '静爻';
  const summary = document.createElement('span');
  summary.textContent = `第一爻 · 值 ${line.value} · ${line.yinYang === 'yang' ? '阳' : '阴'} · ${state}`;
  resultNode.append(summary);
  readout.innerHTML =
    '<span class="readout-title">落币完成</span><span class="readout-copy">正面 / 反面来自真实 API；动画方向与最终币面一致。</span>';
  setStatus(`完成 · 第一爻值 ${line.value} · ${line.yinYang === 'yang' ? '阳' : '阴'}`);
  replayButton.disabled = false;
}

async function toss() {
  if (busy) return;
  busy = true;
  tossButton.disabled = true;
  replayButton.disabled = true;
  clearError();
  resultNode.hidden = true;
  setStatus('请求真实随机起卦…');
  try {
    const response = await fetch('/api/iching/cast/random', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    const payload = await response.json();
    if (!response.ok)
      throw new Error(
        payload.error ? `${payload.error.code}: ${payload.error.message}` : 'API 请求失败',
      );
    const data = payload.data;
    const faces = data.input.throws[0];
    const line = data.lines[0];
    lastFaces = faces;
    lastLine = line;
    await animateToss(faces);
    renderResult(faces, line);
  } catch (error) {
    showError(error);
    setStatus('投掷失败 · 未展示虚假结果');
    readout.innerHTML =
      '<span class="readout-title">等待真实币面</span><span class="readout-copy">请求失败，未伪造动画结果。</span>';
  } finally {
    busy = false;
    tossButton.disabled = false;
    if (!lastFaces) replayButton.disabled = true;
  }
}

async function replay() {
  if (busy || !lastFaces || !lastLine) return;
  busy = true;
  tossButton.disabled = true;
  replayButton.disabled = true;
  try {
    await animateToss(lastFaces);
    renderResult(lastFaces, lastLine);
  } finally {
    busy = false;
    tossButton.disabled = false;
    replayButton.disabled = false;
  }
}

tossButton.addEventListener('click', toss);
replayButton.addEventListener('click', replay);
setStatus('就绪 · 等待真实 API');
