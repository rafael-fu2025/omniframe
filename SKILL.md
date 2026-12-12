---
name: omniframe-video-engine
description: Build and render dynamic, theme-agnostic videos up to 3 minutes long and up to 60fps (Kinetic Typography, 2D Stickman Trivia/Explainers, 3D Macro VS Code Lyric Edits, Three.js 3D WebGL, SVG, or custom HTML/JS) with TTS narration, auto-ducked background music, and visual frame QA.
---

# OmniFrame Dynamic Video-as-Code Skill

Use this skill whenever the user asks for a rendered MP4 video (up to 180 seconds / 3 minutes, 24/30/60fps, any aspect ratio) in any visual style — kinetic typography, stickman trivia or storytelling, 3D macro VS Code lyric edits, Three.js 3D scenes, data charts, or custom creative coding.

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

## Verbatim Script & Format Fidelity

- **Use the user's exact script verbatim** when they provide one — never invent extra story dialogue, fake text messages, or off-script lines.
- **Match the requested format:** e.g. for trivia/explainer requests, build whiteboard diagrams, scorecards, and highlighter captions (`templates/psych-stickman-trivia`) rather than a fictional story.
- **Sync to real audio pauses:** When using a voiceover file, probe phrase boundaries with `ffmpeg -af silencedetect` so every visual beat and caption lands on the exact spoken words.

## Anti-AI-Slop Visual Craft Rules (MANDATORY)

Avoid generic AI visual clichés unless the user explicitly asks for them:
- **NO purple-to-cyan gradients** (`#38bdf8 -> #a855f7`), NO generic radial neon background glows, NO cheesy glassmorphism cards, NO floating glowing orbs.
- **Use intentional palettes:** e.g. Sketchbook Paper (`#FAF8F2`) + Matte Ink (`#14181F`) + Highlighter Yellow (`#FFE047`) + Marker Red (`#E53935`); Archival Paper (`#F4F1EA`) + Vermilion (`#E03E2D`); or Pitch-Black OLED (`#010103`) for macro code-editor edits.
- **Typography:** Strong hierarchy, tight tracking on display headlines, generous padding inside cards, zero clipping across aspect ratios (always scale with `width / 720` or `vw`).
- **3D Materials:** Prefer tactile matte clay, brushed aluminum, architectural concrete, or crisp CAD wireframe over shiny neon plastic.

## 60fps Camera Motion & After Effects–Grade FX (`src/adapters/ae-fx.js`)

Available helpers in `/@omniframe/adapters/ae-fx.js`:
- `createSpringCamera(targetFn, { duration, omegaX, omegaY, simHz })` — pre-simulates a deterministic 120Hz critically damped spring-damper camera for buttery-smooth 60fps tracking with instantaneous velocity (`vx`) for gimbal banking.
- `keyframeTrack`, `easeAnticipateSnap`, `impactPulse`, `cameraShake`, `buildCharRig`, `mountFilmGrain`, `mountLineBoilFilter`.

When building **60fps macro 3D camera-tracking scenes** (like `templates/vscode-macro-replica`):
1. Feed `createSpringCamera` a **continuous fractional target** (never `Math.floor(chars)` integer jumps).
2. Always apply the 3D transform with the active target at the 3D rotation pivot to prevent Z-drift on deep lines:
   `translate3d(screenX, screenY, 0) rotateX(...) rotateY(...) rotateZ(...) scale(zoom) translate3d(-camX, -camY, 0)` using `toFixed(3)` sub-pixel precision.
3. Avoid rebuilding `innerHTML` on frames where visible characters/popups haven't changed, and skip per-frame canvas grain at 60fps to keep renders fast.

## High-Craft 3D: PBR Three.js & Headless Blender EEVEE/Cycles

- **Three.js PBR (`/@omniframe/adapters/three3d.js`):** Always use `createThreeStage({ preset: 'daylight' | 'studio', ibl: true })` for `RoomEnvironment` PBR reflections + `ACESFilmic` tone mapping, `RoundedBoxGeometry` instead of raw sharp cubes, `createSkyDome()`, `createSurfaceTexture()`, `createContactShadow()`, and `loadGLTF('assets/model.glb')` for real 3D meshes.
- **Blender EEVEE / Cycles (`renderer: "blender"`):** For studio-grade 3D character animation (e.g., Roblox-style rigged town stories or complex `.blend` environments), set `"renderer": "blender"` and `"file": "scene.py"` (plus optional `"blendFile"`) in `project.json`. OmniFrame passes `--omniframe-config <json>` to Blender, encodes the PNG frames with FFmpeg, and caches/stitches/masters audio identically to Chromium scenes.

## Reference Templates (`templates/`)

- `templates/vscode-macro-replica` — 60fps 3D macro VS Code lyric video (`createSpringCamera`, OLED phosphor bloom, active-line glass reflection, Error Lens pill, IntelliSense popup)
- `templates/vscode-lyrics-demo` — Clean 91 BPM TypeScript VS Code lyric editor
- `templates/psych-stickman-trivia` — Viral whiteboard stickman psychology trivia explainer with verbatim highlighter captions
- `templates/psych-stickman-shorts` — Dark charcoal sketchbook stickman storytelling Short
- `templates/ae-showcase` — After Effects–grade kinetic typography + action stickman + multi-cam Three.js 3D
- `templates/three-minute-essay` — Full 180-second (3-minute), 10-chapter multi-style pipeline
- `templates/multi-style-demo` — Lightweight 3-scene multi-renderer starter

## Audio, TTS, Aspect Ratios & 3-Minute Support

Built-in presets: `9:16` (`1080×1920`), `9:16-hd` (`720×1280`), `9:16-preview` (`540×960`), `16:9` (`1920×1080`), `16:9-preview` (`960×540`), `1:1` (`1080×1080`), or any custom `width` and `height` in `project.json`.

```json
{
  "preset": "9:16-hd",
  "fps": 60,
  "maxDuration": 180,
  "concurrency": 3,
  "audio": {
    "voiceover": { "provider": "edge", "voice": "en-US-AndrewNeural", "text": "..." },
    "music": "assets/bgm.mp3",
    "musicVolume": 0.22,
    "normalizeLufs": true
  },
  "scenes": [ ... ]
}
```

Supported TTS providers: `edge` (free neural voices via `edge-tts`), `openai`, `elevenlabs`, or `{ "file": "assets/vo.wav" }`. Local audio files (`.mp3`, `.wav`, `.m4a`, `.ogg`, `.flac`) work directly for `audio.music` and `audio.voiceover`. OmniFrame automatically sidechain-ducks music under speech and normalizes to `-14 LUFS`.

## Mandatory Build & Visual QA Workflow

1. Create `project.json` and one `.html` per scene (up to 180s total).
2. Render with `node bin/omniframe.mjs render path/to/project.json -o out/video.mp4`.
3. Inspect with `node bin/omniframe.mjs inspect out/video.mp4 -o out/contact-sheet.png --cols 6 --rows 4`.
4. Visually inspect `out/contact-sheet.png` for clipped text, 3D Z-drift, contrast, or slop patterns; fix and re-render (unchanged scenes load from `.omniframe-cache/`).
