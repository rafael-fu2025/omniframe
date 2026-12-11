// Deterministic Three.js 3D WebGL adapter for OmniFrame.
// Imports Three.js directly from the local OmniFrame asset server (no CDN required).

import * as THREE from '/@omniframe/three/build/three.module.js';

export { THREE };

export function createThreeStage({ width, height, background = 0x070913, fov = 42 } = {}) {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: background === null,
    preserveDrawingBuffer: true, // Required for deterministic Playwright frame capture
    powerPreference: 'high-performance',
  });
  renderer.setSize(width, height, false);
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  if (background !== null) {
    scene.background = new THREE.Color(background);
  }

  const camera = new THREE.PerspectiveCamera(fov, width / height, 0.1, 100);
  camera.position.set(0, 1.4, 5.5);

  // Clean 3-point studio lighting
  const ambient = new THREE.AmbientLight(0x94a3b8, 0.7);
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
  keyLight.position.set(4, 6, 5);
  const rimLight = new THREE.PointLight(0x38bdf8, 8, 25);
  rimLight.position.set(-4, 2, -3);
  const fillLight = new THREE.PointLight(0xa855f7, 6, 25);
  fillLight.position.set(4, -2, -2);

  scene.add(ambient, keyLight, rimLight, fillLight);

  return {
    THREE,
    scene,
    camera,
    renderer,
    lights: { ambient, keyLight, rimLight, fillLight },
    render() {
      renderer.render(scene, camera);
    },
  };
}
