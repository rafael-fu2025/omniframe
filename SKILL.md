---
name: omniframe-video-engine
description: Build and render dynamic, theme-agnostic videos up to 3 minutes long (Kinetic Typography, 2D Stickman/Canvas, Three.js 3D WebGL, SVG, or custom HTML/JS) with TTS narration, auto-ducked background music, and visual frame QA.
---

# OmniFrame Dynamic Video-as-Code Skill

Use this skill whenever the user asks for a rendered MP4 video (up to 180 seconds / 3 minutes) in any visual style — kinetic typography, stickman explainers, Three.js 3D product/concept scenes, data charts, or custom creative coding.

## Core Principle: Never Lock to One Theme

Every scene is a standalone `.html` file registering one deterministic render callback:

```html
<script type="module">
  import { registerScene, getSceneConfig } from '/@omniframe/runtime/bridge.js';
  const { width, height, props } = getSceneConfig();

  registerScene(({ t, frame, fps, duration, progress }) => {
    // Draw ANY visual style purely as a function of `t` (seconds) or `progress` (0..1).
  });
</script>
```

Never rely on `Date.now()`, `Math.random()`, CSS wall-clock timers, or `requestAnimationFrame` for animation state.

## Anti-AI-Slop Visual Craft Rules (MANDATORY)

Avoid generic AI visual clichés unless the user explicitly asks for them:
- **NO purple-to-cyan gradients** (`#38bdf8 -> #a855f7`), NO radial neon background glows, NO glassmorphism cards, NO floating glowing orbs.
- **Use intentional editorial palettes:** e.g. Archival Paper (`#F4F1EA`) + Matte Ink (`#111111`) + Vermilion (`#E03E2D`); or Industrial Warm Gray (`#EAE8E2`) + Graphite (`#1C1C1E`) + International Orange (`#FF4D00`); or Pure Matte Obsidian (`#0B0B0C`) + Bone (`#F5F5F0`) + Signal Yellow (`#F5C400`).
- **Typography:** Strong Swiss hierarchy, tight tracking on display headlines, generous whitespace, hairline rules (`1px–2px`), zero awkward clipping across aspect ratios (always scale with `vw` or `width / 1080`).
- **3D Materials:** Prefer tactile matte clay, brushed aluminum, architectural concrete, or crisp CAD wireframe over shiny neon plastic.
- **Motion:** Use damped springs or cubic easing with staggered entrances and intentional holds; avoid constant jittery motion.

## Audio, TTS & 3-Minute Long-Form Support

Configure narration and auto-ducked background music directly in `project.json`:

```json
{
  "preset": "9:16",
  "fps": 30,
  "maxDuration": 180,
  "concurrency": 2,
  "audio": {
    "voiceover": { "provider": "edge", "voice": "en-US-AndrewNeural", "text": "..." },
    "music": "assets/bgm.mp3",
    "musicVolume": 0.22,
    "normalizeLufs": true
  },
  "scenes": [ ... ]
}
```

Supported TTS providers: `edge` (free neural voices via `edge-tts`), `openai`, `elevenlabs`, or `{ "file": "assets/vo.wav" }`. OmniFrame automatically sidechain-ducks background music under speech and normalizes output to `-14 LUFS`.

## Mandatory Build & Visual QA Workflow

1. Create `project.json` and one `.html` per scene (up to 180s total).
2. Render with `node bin/omniframe.mjs render path/to/project.json -o out/video.mp4`.
3. Inspect with `node bin/omniframe.mjs inspect out/video.mp4 -o out/contact-sheet.png`.
4. Visually inspect `out/contact-sheet.png` for clipped text, contrast, or slop patterns; fix and re-render (unchanged scenes load from `.omniframe-cache/`).
