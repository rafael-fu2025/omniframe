<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="assets/logo-light.png" />
    <img alt="OmniFrame Logo" src="assets/logo-light.png" width="128" />
  </picture>
</p>

# OmniFrame

A **dynamic, theme-agnostic video-as-code engine** built for AI coding agents (OpenCode, Claude Code, Cursor, Codex) and developers.

Unlike rigid template-locked video generators, OmniFrame decouples the **deterministic frame-stepping renderer** from the **visual medium**. Every scene is a plain HTML/ES-module file that implements one tiny clock contract (`registerScene(({ t, frame, fps, duration, progress, width, height, props }) => ...)`). That means a single video timeline can switch or mix visual worlds on demand:

- **Kinetic Typography & Motion Graphics** — HTML/CSS/SVG + damped spring physics, per-character 3D rigs, and editorial layouts
- **2D Procedural Stickman & Whiteboard Explainers** — Canvas 2D articulated stickman rig with pose blending (`walk`, `wave`, `point`, `celebrate`, `idle`), expressions, and Shorts/Reels trivia or story formats
- **Three.js PBR 3D WebGL Scenes** — `RoomEnvironment` IBL reflections, `ACESFilmic` tone mapping, `RoundedBoxGeometry`, procedural textures, sky domes, and `loadGLTF()` for `.glb`/`.gltf` models (bundled locally, zero CDN required)
- **Blender EEVEE / Cycles Backend (`renderer: "blender"`)** — optional headless Blender scene rendering (`scene.py` + `.blend` rigs/assets) plugged directly into OmniFrame's cache, transitions, audio master, and contact-sheet QA
- **After Effects–Grade FX (`ae-fx.js`)** — keyframe tracks, anticipate-snap easing, impact pulses, camera shake, 35mm film grain, SVG line boil, and per-character animation rigs
- **Full Audio Mastering Pipeline** — pluggable TTS narration (`edge-tts`, OpenAI, ElevenLabs, or pre-generated WAV/MP3), background music with automatic FFmpeg `sidechaincompress` ducking, and EBU R128 `-14 LUFS` loudness normalization
- **Up to 60fps & 3-Minute (180s) Timelines** — parallel Chromium worker pool (`--concurrency`) and per-scene disk caching (`.omniframe-cache/`) so editing one scene only re-renders that scene

## One-Shot AI Agent Setup

Paste this prompt into **OpenCode, Claude Code, Cursor, Codex**, or any coding agent—it will install, verify, and configure OmniFrame so you can start generating videos right away:

> Set up the **OmniFrame** video-as-code engine from `https://github.com/rafael-fu2025/omniframe.git` in my workspace:
>
> 1. Clone the repository (or use the current folder if already cloned) and run `npm install`.
> 2. Run `node bin/omniframe.mjs doctor` to verify **Node.js 18+**, **FFmpeg / ffprobe**, and **Chrome / Chromium / Edge**. If any requirement is missing, install it (or give me the exact one-line install command for my OS) and re-run `doctor` until all checks pass.
> 3. Run `npm test` to confirm end-to-end rendering and contact-sheet generation work in my environment.
> 4. Read `SKILL.md` in full and follow its rules for every video I ask you to create: pick or combine visual renderers dynamically from my prompt (kinetic typography, 2D stickman/whiteboard trivia, Three.js 3D, SVG, or custom Canvas/WebGL), use my exact script verbatim without making up extra lines, include real TTS narration and sidechain-ducked background music when audio is needed, support up to 3-minute timelines with scene caching, and visually inspect the generated contact sheet before handing me the final MP4.
>
> Once `doctor` and `npm test` pass, confirm you're ready and ask me for my first video idea or script.

## Prompt Recipes

Once your agent has run the One-Shot Setup, paste any of these recipes to get consistent, studio-grade results:

### 1. 60fps 3D Macro VS Code Lyric Video

> Using OmniFrame, create a **60fps `9:16` 3D macro VS Code lyric video** based on `templates/vscode-macro-replica`:
> - **Lyrics / lines:** `[paste chorus or lines]`
> - **Audio:** `[path to local .mp3/.wav, or "silent synced to XX BPM"]`
> - Style as idiomatic TypeScript (`filename.ts`) on a pitch-black OLED canvas with neon syntax bloom, glowing caret, and a blurred vertically-flipped glass reflection under the active line.
> - Use `createSpringCamera` from `src/adapters/ae-fx.js` with a continuous fractional caret target and velocity-coupled 3D banking so the macro camera glides smoothly at 60fps, pulling back slightly on phrase climaxes.
> - Add authentic IDE micro-details timed to key lines (git gutter bar, red wavy underline + inline Error Lens pill, IntelliSense popup).
> - Render to MP4, run `omniframe inspect` for a contact sheet, verify zero clipping or 3D Z-drift, and deliver the video.

### 2. Viral Stickman Trivia / Explainer Short

> Using OmniFrame, create a **`9:16` Stickman Trivia Short** based on `templates/psych-stickman-trivia`:
> - **Exact script (verbatim — do not add made-up dialogue):** `"[paste script]"`
> - Use a clean sketchbook/whiteboard dot-grid background with bold black-ink stickman presenting diagrams, scorecards, and yellow highlighter captions synced to exact TTS narration pauses, plus subtle auto-ducked background music (`-14 LUFS`).
> - Render with scene caching, inspect the contact sheet for text padding/alignment, and deliver the MP4.

### 3. After Effects–Grade Kinetic Typography + Three.js 3D

> Using OmniFrame, create a **`9:16` (or `16:9`) multi-style video** mixing `kinetic-type.js`, `ae-fx.js` (`buildCharRig`, `cameraShake`, `impactPulse`), and `three3d.js` based on `templates/ae-showcase`:
> - **Topic / script:** `[paste topic or script, up to 3 minutes]`
> - Avoid generic purple/cyan neon gradients; use an intentional editorial palette, real TTS narration with sidechain-ducked music, and visually inspect the contact sheet before delivering the final MP4.

## Architecture

```text
project.json (timeline + aspect preset + transitions + TTS/music audio)
   ├── scene-01.html  ──▶ Kinetic Typography / Editorial HTML
   ├── scene-02.html  ──▶ Canvas 2D Stickman / Whiteboard Explainer
   └── scene-03.html  ──▶ Three.js WebGL 3D Scene
            │
            ▼
   Playwright Headless Chromium (in-memory virtual routing @ https://omniframe.local)
            │  (deterministic frame stepping -> raw PNG stream over stdin pipe)
            ▼
   Parallel Scene Worker Pool + .omniframe-cache/
            │
            ▼
   FFmpeg H.264/AAC Stitcher (concat / xfade) + Sidechain Audio Mastering (-14 LUFS)
            │
            ▼
   output.mp4  ──▶  omniframe inspect  ──▶  contact-sheet.png (for AI visual QA)
```

## Included Adapters (`src/adapters/`)

| Adapter | Purpose |
| --- | --- |
| `kinetic-type.js` | Staggered word/line reveals and kinetic typography helpers |
| `stickman.js` | Articulated 2D Canvas stickman rig with pose blending and expressions |
| `three3d.js` | PBR Three.js studio stage (`RoomEnvironment` IBL, `ACESFilmic`, `RoundedBoxGeometry`, `loadGLTF`, sky dome, surface textures) |
| `ae-fx.js` | `keyframeTrack`, `easeAnticipateSnap`, `impactPulse`, `cameraShake`, `createSpringCamera`, `mountFilmGrain`, `mountLineBoilFilter`, `buildCharRig` |
| `captions.js` | Synced Shorts/Reels caption overlays |

## Included Templates (`templates/`)

| Template | Format | Description |
| --- | --- | --- |
| `multi-style-demo` | 9:16 | Editorial 3-scene showcase mixing Kinetic Typography, Stickman, and Three.js 3D |
| `ae-showcase` | 9:16 | After Effects–grade kinetic flips, action stickman, and multi-cam 3D exploded view |
| `three-minute-essay` | 9:16 | Full 180-second (3-minute), 10-chapter multi-style video pipeline stress test |
| `psych-attachment` | 9:16 | 35mm noir film-essay style with pause-synced narration |
| `psych-stickman-shorts` | 9:16 | High-contrast dark charcoal sketchbook stickman storytelling Short |
| `psych-stickman-trivia` | 9:16 | Viral whiteboard stickman psychology trivia explainer with verbatim highlighter captions |
| `vscode-macro-replica` | 9:16 @ 60fps | 3D macro-camera VS Code lyric edit with 120Hz spring tracking, OLED reflection, Error Lens pill & IntelliSense popup |
| `vscode-lyrics-demo` | 9:16 | Clean 91 BPM TypeScript VS Code character-by-character lyric editor |

> **Note on media assets:** Rendered `.mp4` videos, contact sheets, and generated `.wav`/`.mp3` audio files are excluded via `.gitignore` to keep the repository lightweight. Drop your own `vo.wav` / `bgm.mp3` into a template's `assets/` folder or configure `audio.tts` in `project.json` to synthesize narration automatically.

## Requirements

- **Node.js** 18+
- **FFmpeg** (`ffmpeg` and `ffprobe` on `PATH`)
- **Chrome / Chromium / Edge** (auto-detected on Windows, macOS, and Linux, or set `OMNIFRAME_CHROME`)

## Quick Start

```bash
npm install
node bin/omniframe.mjs doctor
npm test
```

Render a project timeline:

```bash
node bin/omniframe.mjs render templates/psych-stickman-trivia/project.json -o out/trivia.mp4 --concurrency 3
node bin/omniframe.mjs inspect out/trivia.mp4 -o out/trivia-sheet.png --cols 5 --rows 2
```

Render a single standalone scene HTML file:

```bash
node bin/omniframe.mjs render path/to/scene.html --format 9:16 --fps 24 --duration 5 -o out/clip.mp4
```

## Using with AI Coding Agents

Point OpenCode, Claude Code, Cursor, or Codex to [`SKILL.md`](./SKILL.md). The skill guides the agent to select or combine adapters dynamically from a user's prompt, avoid generic AI-slop aesthetics, sync scenes to real narration pauses, render with caching, and visually inspect the contact sheet before delivering the final MP4.

## License

MIT
