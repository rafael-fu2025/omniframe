// Universal deterministic frame clock & scene contract for OmniFrame.
// Works both in headless deterministic render mode and live browser preview.

export function getSceneConfig() {
  const params = new URLSearchParams(window.location.search);
  let props = {};
  try {
    props = params.get('props') ? JSON.parse(params.get('props')) : {};
  } catch {
    props = {};
  }
  const width = Number(params.get('w')) || window.innerWidth || 1080;
  const height = Number(params.get('h')) || window.innerHeight || 1920;
  const fps = Number(params.get('fps')) || 30;
  const duration = Number(params.get('duration')) || 4;
  const totalFrames = Math.max(1, Math.round(duration * fps));
  return { width, height, fps, duration, totalFrames, props };
}

export function registerScene(renderFn) {
  const config = getSceneConfig();
  let currentFrame = 0;

  const api = {
    ready: false,
    config,
    async seek(frameIndex) {
      currentFrame = frameIndex;
      const t = frameIndex / config.fps;
      const progress = config.totalFrames > 1 ? frameIndex / (config.totalFrames - 1) : 1;
      await renderFn({
        t,
        frame: frameIndex,
        fps: config.fps,
        duration: config.duration,
        totalFrames: config.totalFrames,
        progress,
        width: config.width,
        height: config.height,
        props: config.props,
      });
    },
  };

  window.__OMNIFRAME__ = api;

  // Render frame 0 immediately so readiness guarantees first paint
  Promise.resolve(api.seek(0)).then(() => {
    api.ready = true;
  });

  // If opened directly in a normal desktop browser (not Playwright), auto-loop preview
  if (!navigator.webdriver && !window.location.search.includes('fps=')) {
    const start = performance.now();
    const loop = (now) => {
      const elapsed = ((now - start) / 1000) % config.duration;
      const f = Math.floor(elapsed * config.fps);
      if (f !== currentFrame) {
        api.seek(f);
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  return api;
}
