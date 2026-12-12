// Cinematic PBR Three.js 3D WebGL adapter for OmniFrame.
// Supports local Three.js + JSM addons (RoomEnvironment IBL, RoundedBoxGeometry, GLTFLoader)
// with zero CDN dependency.

import * as THREE from '/@omniframe/three/build/three.module.js';
import { RoomEnvironment } from '/@omniframe/three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from '/@omniframe/three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from '/@omniframe/three/examples/jsm/loaders/GLTFLoader.js';

export { THREE, RoundedBoxGeometry, GLTFLoader };

/**
 * Bootstraps a studio-grade PBR Three.js stage with ACES Filmic tone mapping,
 * optional RoomEnvironment IBL reflections, soft shadows, and lighting presets.
 */
export function createThreeStage({
  width,
  height,
  canvas = null,
  background = 0x0b0d12,
  fov = 42,
  preset = 'studio', // 'studio' | 'daylight'
  ibl = true,
  shadows = false,
  exposure = 1.08,
  fog = null, // { color, density }
} = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas: canvas || undefined,
    antialias: true,
    alpha: background === null,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(width, height, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;

  if (shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  if (!canvas) {
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    document.body.appendChild(renderer.domElement);
  }

  const scene = new THREE.Scene();
  if (background !== null) {
    scene.background = new THREE.Color(background);
  }
  if (fog) {
    scene.fog = new THREE.FogExp2(fog.color ?? 0xdbeafe, fog.density ?? 0.012);
  }

  // Real PBR Image-Based Lighting (RoomEnvironment) for realistic specular & rim reflections
  if (ibl) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = preset === 'daylight' ? 0.65 : 0.9;
    pmrem.dispose();
  }

  const camera = new THREE.PerspectiveCamera(fov, width / height, 0.1, 250);
  camera.position.set(0, 1.8, 6.0);

  const lights = {};
  if (preset === 'daylight') {
    lights.hemi = new THREE.HemisphereLight(0xdbeafe, 0x5c7c48, 0.85);
    lights.sun = new THREE.DirectionalLight(0xfff4dc, 2.2);
    lights.sun.position.set(14, 24, 16);
    if (shadows) {
      lights.sun.castShadow = true;
      lights.sun.shadow.mapSize.set(1024, 1024);
      lights.sun.shadow.bias = -0.0005;
      const d = 18;
      lights.sun.shadow.camera.left = -d;
      lights.sun.shadow.camera.right = d;
      lights.sun.shadow.camera.top = d;
      lights.sun.shadow.camera.bottom = -d;
    }
    lights.rim = new THREE.DirectionalLight(0x93c5fd, 0.75);
    lights.rim.position.set(-14, 10, -12);
    scene.add(lights.hemi, lights.sun, lights.rim);
  } else {
    // Neutral architectural gallery 3-point rig (zero purple/cyan AI slop)
    lights.hemi = new THREE.HemisphereLight(0xf8fafc, 0x262930, 0.75);
    lights.key = new THREE.DirectionalLight(0xfff9f0, 2.1);
    lights.key.position.set(6, 10, 8);
    lights.rim = new THREE.DirectionalLight(0xe2e8f0, 1.1);
    lights.rim.position.set(-7, 5, -6);
    scene.add(lights.hemi, lights.key, lights.rim);
  }

  return {
    THREE,
    scene,
    camera,
    renderer,
    lights,
    render() {
      renderer.render(scene, camera);
    },
  };
}

/**
 * Creates a sunlit gradient sky dome with soft procedural painted clouds.
 */
export function createSkyDome({
  topColor = '#1E73E8',
  horizonColor = '#BFE3FF',
  cloudCount = 14,
} = {}) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const g = c.getContext('2d');

  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, topColor);
  grad.addColorStop(0.55, '#6AB8FF');
  grad.addColorStop(0.82, horizonColor);
  grad.addColorStop(1.0, '#E8F4FF');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 512);

  // Soft stylized cumulus clouds (deterministic positions)
  g.fillStyle = 'rgba(255, 255, 255, 0.72)';
  for (let i = 0; i < cloudCount; i++) {
    const cx = ((i * 197 + 60) % 960) + 32;
    const cy = 95 + ((i * 73) % 150);
    const w = 54 + (i % 4) * 20;
    g.beginPath();
    g.ellipse(cx, cy, w, w * 0.34, 0, 0, Math.PI * 2);
    g.ellipse(cx - w * 0.45, cy + 8, w * 0.55, w * 0.25, 0, 0, Math.PI * 2);
    g.ellipse(cx + w * 0.45, cy + 6, w * 0.6, w * 0.26, 0, 0, Math.PI * 2);
    g.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.SphereGeometry(110, 28, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
  );
}

/**
 * Generates crisp repeatable procedural PBR surface textures (siding, asphalt, grass, tile).
 */
export function createSurfaceTexture(kind, baseColor = '#3B82F6') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = baseColor;
  g.fillRect(0, 0, 256, 256);

  if (kind === 'siding') {
    // Horizontal suburban clapboard planks with subtle shading
    for (let y = 0; y < 256; y += 24) {
      const grd = g.createLinearGradient(0, y, 0, y + 24);
      grd.addColorStop(0, 'rgba(255,255,255,0.12)');
      grd.addColorStop(0.82, 'rgba(0,0,0,0.0)');
      grd.addColorStop(1, 'rgba(0,0,0,0.28)');
      g.fillStyle = grd;
      g.fillRect(0, y, 256, 24);
    }
  } else if (kind === 'asphalt') {
    for (let i = 0; i < 2400; i++) {
      const x = (i * 53) % 256;
      const y = (i * 97) % 256;
      g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
      g.fillRect(x, y, 2, 2);
    }
  } else if (kind === 'grass') {
    for (let i = 0; i < 1800; i++) {
      const x = (i * 67) % 256;
      const y = (i * 113) % 256;
      g.fillStyle = i % 2 === 0 ? 'rgba(255,255,180,0.07)' : 'rgba(0,40,0,0.09)';
      g.fillRect(x, y, 3, 5);
    }
  } else if (kind === 'checkered') {
    const step = 64;
    for (let y = 0; y < 256; y += step) {
      for (let x = 0; x < 256; x += step) {
        g.fillStyle = ((x / step + y / step) % 2 === 0) ? '#FAF7F0' : '#C92A2A';
        g.fillRect(x, y, step, step);
        g.strokeStyle = 'rgba(0,0,0,0.12)';
        g.lineWidth = 2;
        g.strokeRect(x, y, step, step);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Soft radial ground contact shadow disc (instant grounded look with zero shadow-map cost).
 */
export function createContactShadow(radius = 0.9, opacity = 0.34) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 6, 64, 64, 60);
  grd.addColorStop(0, `rgba(10, 14, 24, ${opacity})`);
  grd.addColorStop(0.55, `rgba(10, 14, 24, ${opacity * 0.45})`);
  grd.addColorStop(1, 'rgba(10, 14, 24, 0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  return mesh;
}

/**
 * Loads a local .glb / .gltf 3D model from the project's assets/ folder.
 */
export function loadGLTF(url) {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(url, resolve, undefined, reject);
  });
}
