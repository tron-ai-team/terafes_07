/**
 * Contract verification for TRON AI Bilingual Voice System.
 * Ensures critical voice regressions (V-01..V-20) cannot re-enter the frontend bundle.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const recorderSrc = readFileSync(join(root, 'src', 'utils', 'audioRecorder.ts'), 'utf8');
const playbackSrc = readFileSync(join(root, 'src', 'utils', 'voicePlayback.ts'), 'utf8');
const apiSrc = readFileSync(join(root, 'src', 'services', 'api.ts'), 'utf8');
const voicePageSrc = readFileSync(join(root, 'src', 'pages', 'VoiceModePage.tsx'), 'utf8');
const interviewRoomSrc = readFileSync(join(root, 'src', 'pages', 'InterviewRoomPage.tsx'), 'utf8');
const langResolverSrc = readFileSync(join(root, 'src', 'utils', 'languageResolver.ts'), 'utf8');

// Level 02 — Shared Microphone & Audio Engine
assert.match(recorderSrc, /audio\/webm;codecs=opus/, 'Must negotiate WebM/Opus');
assert.match(recorderSrc, /audio\/mp4/, 'Must negotiate MP4/AAC for Safari iOS');
assert.match(recorderSrc, /audio\/ogg/, 'Must negotiate OGG/Opus');
assert.match(recorderSrc, /recorder\.onstop/, 'Must await MediaRecorder.onstop before stopping tracks');
assert.match(recorderSrc, /resampleLinear/, 'PCM fallback must resample using actual AudioContext sampleRate');
assert.match(recorderSrc, /empty_recording/, 'Must reject empty recordings');
assert.match(recorderSrc, /MAX_RECORDING_BYTES/, 'Must validate 10MB upload ceiling');

// Level 03 & 04 — Standalone Voice Bilingual EN/JA + Pool routing + Manual next-turn
assert.match(voicePageSrc, /selectedAiPool/, 'Standalone Voice must read public AI pool (QUICK/BALANCED/DEEP)');
assert.match(voicePageSrc, /voice-lang-\$\{lang\}/, 'Standalone Voice must expose dedicated EN/JA selector');
assert.match(voicePageSrc, /voice-next-turn-btn/, 'Manual Mode must support recording second and subsequent turns');
assert.match(voicePageSrc, /TronAudioPlayer/, 'Standalone Voice must use shared TronAudioPlayer');

// Level 05 — Interview Voice Manual STT-only + URL interviewId persistence
assert.match(
  apiSrc,
  /\/api\/v1\/interviews\/\$\{interviewId\}\/voice-transcribe/,
  'api.ts must provide dedicated /voice-transcribe contract'
);
assert.match(
  interviewRoomSrc,
  /transcribeInterviewVoice/,
  'Interview Manual Mode must call transcribeInterviewVoice'
);
assert.doesNotMatch(
  interviewRoomSrc,
  /submitVoiceTurn/,
  'InterviewRoomPage must NOT route interview transcription through standalone /api/v1/voice/turn'
);
assert.match(
  interviewRoomSrc,
  /setSearchParams\(\{\s*interviewId:\s*session\.interviewId\s*\}/,
  'InterviewRoomPage must persist interviewId in URL for refresh resume'
);
assert.doesNotMatch(
  interviewRoomSrc,
  /Listening to candidate response in Japanese/,
  'InterviewRoomPage must not display Japanese-hardcoded status during English interviews'
);

// Level 07 & 08 — Playback & State Cleanup
assert.match(playbackSrc, /URL\.revokeObjectURL/, 'TronAudioPlayer must revoke owned Blob URLs');
assert.match(playbackSrc, /replayLast/, 'TronAudioPlayer must support replay without regenerating TTS');
assert.doesNotMatch(
  langResolverSrc,
  /VOICEVOX Japanese-only notice/,
  'Obsolete VOICEVOX-only English restriction notice must stay removed'
);

console.log('verify-voice-contracts: ok');
