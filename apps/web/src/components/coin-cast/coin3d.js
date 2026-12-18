import * as THREE from '/vendor/three.module.js';

const RADIUS = 1.12;
const THICKNESS = 0.2;
const HOLE = 0.28;
// Face planes sit just outside the beveled body.
const FACE_OFFSET = THICKNESS / 2 + 0.045;
// In-place flips rotate about the coin center; keep the center high enough
// that a 90-degree edge pose never intersects the display floor.
const COIN_Y = RADIUS + 0.25;
const START_SPACING = 2.9;

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function axisQuaternion(axis, angle) {
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...axis).normalize(), angle);
}

export async function createCoin3DStage(canvas, options = {}) {
  if (!canvas) throw new Error('3D coin canvas is missing');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.32;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0e1a2b);
  scene.fog = new THREE.Fog(0x0e1a2b, 11, 23);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
  camera.position.set(0, 2.15, 12.4);
  camera.lookAt(0, 1.3, 0);

  scene.add(new THREE.HemisphereLight(0xf0dfc2, 0x1b2637, 1.5));
  const key = new THREE.DirectionalLight(0xffe2b0, 3.6);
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

  const textureLoader = new THREE.TextureLoader();
  const [frontTexture, backTexture] = await Promise.all([
    textureLoader.loadAsync('/assets/coins/just.png'),
    textureLoader.loadAsync('/assets/coins/opposite.png'),
  ]);
  const faceTextures = { front: frontTexture, back: backTexture };
  for (const texture of Object.values(faceTextures)) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  }
  function faceMaterial(back) {
    return new THREE.MeshBasicMaterial({
      map: faceTextures[back ? 'back' : 'front'],
      transparent: true,
      alphaTest: 0.01,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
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
    const body = new THREE.Mesh(
      geometry,
      new THREE.MeshPhysicalMaterial({
        color: 0x8b5e2c,
        metalness: 0.94,
        roughness: 0.31,
        clearcoat: 0.22,
        clearcoatRoughness: 0.25,
      }),
    );
    body.castShadow = true;
    body.receiveShadow = true;
    const root = new THREE.Group();
    root.add(body);
    const faceGeometry = new THREE.CircleGeometry(RADIUS * 0.97, 96);
    const front = new THREE.Mesh(faceGeometry, faceMaterial(false));
    front.position.z = FACE_OFFSET;
    front.renderOrder = 2;
    root.add(front);
    const back = new THREE.Mesh(faceGeometry, faceMaterial(true));
    back.position.z = -FACE_OFFSET;
    back.rotation.y = Math.PI;
    back.renderOrder = 2;
    root.add(back);
    root.position.set((index - 1) * START_SPACING, COIN_Y, 0);
    root.rotation.z = (index - 1) * 0.04;
    scene.add(root);
    return root;
  }

  const coins = [createCoin(0), createCoin(1), createCoin(2)];

  let disposed = false;
  let token = 0;
  let reducedMotion = Boolean(options.reducedMotion);

  function resize() {
    if (disposed) return;
    const width = canvas.clientWidth || canvas.parentElement?.clientWidth || 900;
    const height = canvas.clientHeight || canvas.parentElement?.clientHeight || 620;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const narrow = width < 600;
    const veryNarrow = width < 300;
    camera.position.set(0, 2.15, veryNarrow ? 15.6 : narrow ? 12.8 : 12.4);
    camera.lookAt(0, 1.3, 0);
    renderer.render(scene, camera);
  }

  function renderOnce() {
    if (!disposed) renderer.render(scene, camera);
  }
  resize();
  const onResize = () => resize();
  window.addEventListener('resize', onResize);

  function faceQuaternion(face, index) {
    return new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0, face === 'back' ? Math.PI : 0, (index - 1) * 0.04),
    );
  }

  function reset() {
    token += 1;
    coins.forEach((coin, index) => {
      coin.position.set((index - 1) * START_SPACING, COIN_Y, 0);
      coin.quaternion.copy(faceQuaternion('front', index));
      coin.userData.landed = false;
    });
    renderOnce();
  }

  function setFaces(faces) {
    token += 1;
    coins.forEach((coin, index) => {
      coin.position.set((index - 1) * START_SPACING, COIN_Y, 0);
      coin.quaternion.copy(faceQuaternion(faces[index] || 'front', index));
      coin.userData.landed = true;
    });
    renderOnce();
  }

  function animate(faces, duration = 2200) {
    if (disposed) return Promise.resolve();
    token += 1;
    const localToken = token;
    const actualDuration = reducedMotion ? 220 : duration;
    const targetQuaternions = faces.map((face, index) => faceQuaternion(face, index));

    if (reducedMotion) {
      const starts = coins.map((coin, index) => ({
        quaternion: coin.quaternion.clone(),
        target: targetQuaternions[index],
      }));
      const start = performance.now();
      return new Promise((resolve) => {
        function quickStep(now) {
          if (disposed || localToken !== token) {
            resolve();
            return;
          }
          const t = Math.min((now - start) / actualDuration, 1);
          const eased = easeOutCubic(t);
          coins.forEach((coin, index) => {
            const from = starts[index];
            coin.quaternion.copy(from.quaternion).slerp(from.target, eased);
          });
          renderOnce();
          if (t < 1) {
            requestAnimationFrame(quickStep);
          } else {
            coins.forEach((coin, index) => {
              coin.quaternion.copy(targetQuaternions[index]);
              coin.userData.landed = true;
            });
            renderOnce();
            resolve();
          }
        }
        requestAnimationFrame(quickStep);
      });
    }

    // The old Workbench used a 3-key rotateY animation:
    // [0, 360 * spins, 360 * spins + finalFace]
    // with durations 1.1 / 1.6 / 2.1 s. Reproduce that feel here, but on
    // real 3D coins whose positions never change.
    const spins = [8, 10, 9];
    const durations = [1100, 1600, 2100];
    const frontQuaternions = coins.map((_, index) => faceQuaternion('front', index));
    coins.forEach((coin, index) => {
      coin.quaternion.copy(frontQuaternions[index]);
      coin.userData.landed = false;
    });
    const start = performance.now();

    return new Promise((resolve) => {
      function step(now) {
        if (disposed || localToken !== token) {
          resolve();
          return;
        }
        const elapsed = now - start;
        coins.forEach((coin, index) => {
          const t = Math.min(elapsed / (reducedMotion ? actualDuration : durations[index]), 1);
          const finalAngle = faces[index] === 'back' ? Math.PI : 0;
          let angle;
          if (t < 0.75) {
            angle = (t / 0.75) * Math.PI * 2 * spins[index];
          } else {
            angle = Math.PI * 2 * spins[index] + easeOutCubic((t - 0.75) / 0.25) * finalAngle;
          }
          coin.quaternion.copy(frontQuaternions[index]).multiply(axisQuaternion([0, 1, 0], angle));
          if (t >= 1) {
            coin.quaternion.copy(targetQuaternions[index]);
            coin.userData.landed = true;
          }
        });
        renderOnce();
        if (elapsed < actualDuration) {
          requestAnimationFrame(step);
        } else {
          coins.forEach((coin, index) => {
            coin.quaternion.copy(targetQuaternions[index]);
            coin.userData.landed = true;
          });
          renderOnce();
          resolve();
        }
      }
      requestAnimationFrame(step);
    });
  }

  function dispose() {
    disposed = true;
    token += 1;
    window.removeEventListener('resize', onResize);
    scene.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      const materials = Array.isArray(object.material)
        ? object.material
        : object.material
          ? [object.material]
          : [];
      for (const material of materials) {
        for (const value of Object.values(material)) {
          if (value && value.isTexture) value.dispose();
        }
        material.dispose();
      }
    });
    renderer.dispose();
  }

  function setReducedMotion(value) {
    reducedMotion = Boolean(value);
  }
  reset();
  return { animate, setFaces, reset, dispose, resize, setReducedMotion, isAvailable: true };
}
