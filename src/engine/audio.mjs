import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function runCommand(cmd, args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    proc.stdout.on('data', (d) => (out += d.toString()));
    proc.stderr.on('data', (d) => (err += d.toString()));
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve(out.trim());
      else reject(new Error(`${cmd} exited ${code}:\n${err.slice(-1500)}`));
    });
  });
}

export async function probeDuration(mediaPath) {
  const out = await runCommand('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1',
    path.resolve(mediaPath),
  ]);
  return parseFloat(out) || 0;
}

/**
 * Generates TTS narration using a pluggable provider:
 * - "edge": Free neural voices via `edge-tts` CLI (with word-level timing VTT/JSON)
 * - "openai": OpenAI Audio Speech API (requires OPENAI_API_KEY)
 * - "elevenlabs": ElevenLabs TTS API (requires ELEVENLABS_API_KEY)
 * - "file": Uses an existing local .wav/.mp3 file directly
 */
export async function resolveVoiceover(ttsConfig, projectDir, tempDir) {
  if (!ttsConfig) return null;

  if (typeof ttsConfig === 'string') {
    const abs = path.resolve(projectDir, ttsConfig);
    if (!fs.existsSync(abs)) throw new Error(`Voiceover file not found: ${abs}`);
    return { audioPath: abs, duration: await probeDuration(abs), words: null };
  }

  if (ttsConfig.file) {
    const abs = path.resolve(projectDir, ttsConfig.file);
    if (!fs.existsSync(abs)) throw new Error(`Voiceover file not found: ${abs}`);
    return { audioPath: abs, duration: await probeDuration(abs), words: ttsConfig.words || null };
  }

  const provider = ttsConfig.provider || 'edge';
  const text = ttsConfig.text;
  if (!text) throw new Error('TTS config requires either `file` or `text`.');

  const outAudio = path.join(tempDir, 'voiceover.mp3');

  if (provider === 'edge') {
    const voice = ttsConfig.voice || 'en-US-AndrewNeural';
    const rate = ttsConfig.rate || '+0%';
    const vttPath = path.join(tempDir, 'voiceover.vtt');
    await runCommand('edge-tts', [
      '--voice', voice,
      '--rate', rate,
      '--text', text,
      '--write-media', outAudio,
      '--write-subtitles', vttPath,
    ]);
    return { audioPath: outAudio, duration: await probeDuration(outAudio), vttPath };
  }

  if (provider === 'openai') {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error('OPENAI_API_KEY is required for openai TTS provider.');
    const res = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: ttsConfig.model || 'gpt-4o-mini-tts',
        voice: ttsConfig.voice || 'alloy',
        input: text,
      }),
    });
    if (!res.ok) throw new Error(`OpenAI TTS failed: ${res.status} ${await res.text()}`);
    fs.writeFileSync(outAudio, Buffer.from(await res.arrayBuffer()));
    return { audioPath: outAudio, duration: await probeDuration(outAudio), words: null };
  }

  if (provider === 'elevenlabs') {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey) throw new Error('ELEVENLABS_API_KEY is required for elevenlabs TTS provider.');
    const voiceId = ttsConfig.voiceId || '21m00Tcm4TlvDq8ikWAM';
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text,
        model_id: ttsConfig.model || 'eleven_multilingual_v2',
      }),
    });
    if (!res.ok) throw new Error(`ElevenLabs TTS failed: ${res.status} ${await res.text()}`);
    fs.writeFileSync(outAudio, Buffer.from(await res.arrayBuffer()));
    return { audioPath: outAudio, duration: await probeDuration(outAudio), words: null };
  }

  throw new Error(`Unknown TTS provider: ${provider}`);
}

/**
 * Mixes voiceover + background music with automatic sidechain ducking,
 * fade-in/fade-out, and EBU R128 broadcast loudness normalization (-14 LUFS).
 */
export async function mixAudioTracks({
  voiceoverPath,
  musicPath,
  targetDuration,
  outputPath,
  musicVolume = 0.22,
  fadeIn = 0.4,
  fadeOut = 1.0,
  normalizeLufs = true,
}) {
  if (!voiceoverPath && !musicPath) return null;

  const args = ['-y'];
  const filters = [];
  const fadeOutStart = Math.max(0, targetDuration - fadeOut);

  if (voiceoverPath && musicPath) {
    args.push('-i', voiceoverPath);
    args.push('-stream_loop', '-1', '-i', musicPath);

    // Split voiceover so one copy triggers sidechain ducking on the music bed
    filters.push('[0:a]aformat=sample_rates=48000:channel_layouts=stereo,apad,atrim=0:' + targetDuration.toFixed(3) + ',asplit=2[vo_main][vo_sc]');
    filters.push(
      `[1:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:${targetDuration.toFixed(3)},volume=${musicVolume},afade=t=in:st=0:d=${fadeIn},afade=t=out:st=${fadeOutStart.toFixed(3)}:d=${fadeOut}[bgm_pre]`
    );
    filters.push('[bgm_pre][vo_sc]sidechaincompress=threshold=0.025:ratio=6:attack=40:release=350[bgm_ducked]');
    filters.push('[vo_main][bgm_ducked]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[mixed]');
  } else if (voiceoverPath) {
    args.push('-i', voiceoverPath);
    filters.push(`[0:a]aformat=sample_rates=48000:channel_layouts=stereo,apad,atrim=0:${targetDuration.toFixed(3)}[mixed]`);
  } else {
    args.push('-stream_loop', '-1', '-i', musicPath);
    filters.push(
      `[0:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:${targetDuration.toFixed(3)},volume=${musicVolume},afade=t=in:st=0:d=${fadeIn},afade=t=out:st=${fadeOutStart.toFixed(3)}:d=${fadeOut}[mixed]`
    );
  }

  if (normalizeLufs) {
    filters.push('[mixed]loudnorm=I=-14:TP=-1.5:LRA=11[aout]');
  } else {
    filters.push('[mixed]anull[aout]');
  }

  args.push('-filter_complex', filters.join(';'));
  args.push('-map', '[aout]', '-c:a', 'aac', '-b:a', '192k', outputPath);

  await runCommand('ffmpeg', args);
  return outputPath;
}
