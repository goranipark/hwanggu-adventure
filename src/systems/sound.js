// 소리: 파일 없이 Web Audio로 칩튠 효과음과 배경음악을 만든다.
// public/assets/sound/에 sfx_{이름}.mp3, bgm_{장소}.mp3를 넣으면 그 파일이 대신 나온다.
// 브라우저는 사용자가 한 번 누르기 전에는 소리를 막으므로 첫 누르기에서 소리 장치를 깨운다.

// 효과음 이름 (디자인 가이드: 정답, 오답, 물건 얻기, 받아칠 말 배우기, 장면 이동, 클릭 반응, 구슬, 결투 승·패, 글자)
export const SFX_NAMES = ['correct', 'wrong', 'item', 'learn', 'move', 'click', 'orb', 'win', 'lose', 'text'];

// 장소 → 배경음악 이름 (맑아진 연못은 엔딩 곡)
const MUSIC_OF_REGION = { map: 'map', sky: 'sky', stream: 'stream', lab: 'lab', farm: 'farm', pond: 'pond', pondClear: 'ending' };

// 음 이름(C4, F#5 등)을 주파수로
function freq(note) {
  const m = /^([A-G])(#?)(\d)$/.exec(note);
  if (!m) return 0;
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] ? 1 : 0);
  const midi = (Number(m[3]) + 1) * 12 + base;
  return 440 * 2 ** ((midi - 69) / 12);
}

// public/assets/sound/에 실제 있는 mp3 목록(빌드·개발 서버 시작 때 vite.config.js가 채운다).
const AVAILABLE_SOUND_FILES = new Set(typeof __SOUND_FILES__ !== 'undefined' ? __SOUND_FILES__ : []);

// 곡: 8분음표 한 칸씩. '-'는 앞 음을 잇고, '.'는 쉼표.
export const SONGS = {
  // 마을 지도: 밝고 통통 튀는 모험 주제곡
  map: {
    bpm: 132, lead: 'square',
    melody: 'C5 E5 G5 E5 F5 A5 G5 - E5 G5 C6 G5 A5 G5 E5 - D5 F5 A5 F5 G5 F5 E5 D5 C5 E5 D5 B4 C5 - . .',
    bass: 'C3 . G2 . F2 . G2 . C3 . G2 . F2 . C3 . D3 . A2 . G2 . G2 . C3 . G2 . C3 - . .'
  },
  // 천문대: 느리고 신비로운 곡
  sky: {
    bpm: 84, lead: 'triangle',
    melody: 'A4 - C5 - E5 - D5 - C5 - B4 - A4 - - - F4 - A4 - C5 - B4 - G4 - E4 - - - . .',
    bass: 'A2 - - - A2 - - - F2 - - - F2 - - - D2 - - - D2 - - - E2 - - - E2 - - -'
  },
  // 개울: 맑고 경쾌한 곡
  stream: {
    bpm: 120, lead: 'square',
    melody: 'D5 F#5 A5 F#5 E5 G5 B5 G5 F#5 A5 D6 A5 B5 A5 F#5 - G5 B5 A5 F#5 E5 F#5 D5 E5 F#5 E5 D5 C#5 D5 - . .',
    bass: 'D3 . A2 . E3 . B2 . D3 . A2 . G2 . D3 . G2 . D3 . A2 . E3 . D3 . A2 . D3 - . .'
  },
  // 과학관: 호기심 있게 통통 튀는 곡
  lab: {
    bpm: 140, lead: 'square',
    melody: 'E5 . G5 . A5 . G5 E5 C5 . D5 . E5 . . . F5 . A5 . B5 . A5 F5 D5 . E5 . C5 . . .',
    bass: 'C3 C3 . C3 G2 G2 . G2 A2 A2 . A2 G2 G2 . G2 F2 F2 . F2 G2 G2 . G2 C3 C3 . C3 C3 . . .'
  },
  // 풍차 언덕: 바람이 섞인 밝은 곡
  farm: {
    bpm: 116, lead: 'triangle',
    melody: 'G4 B4 D5 - E5 D5 B4 - C5 E5 G5 - A5 G5 E5 - D5 - B4 - C5 - A4 - B4 G4 A4 F#4 G4 - . .',
    bass: 'G2 . D3 . G2 . D3 . C3 . G2 . C3 . G2 . D3 . G2 . E2 . D2 . G2 . D2 . G2 - . .'
  },
  // 결투: 빠르고 긴장감 있지만 우스꽝스러운 곡
  duel: {
    bpm: 168, lead: 'square',
    melody: 'E5 E5 . E5 G5 . E5 . D5 D5 . D5 F#5 . D5 . C5 C5 . C5 E5 . C5 . B4 . D#5 . F#5 . B5 .',
    bass: 'E2 E3 E2 E3 E2 E3 E2 E3 D2 D3 D2 D3 D2 D3 D2 D3 C2 C3 C2 C3 C2 C3 C2 C3 B1 B2 B1 B2 B1 B2 B1 B2'
  },
  // 흐린 연못: 조금 쓸쓸한 곡
  pond: {
    bpm: 80, lead: 'triangle',
    melody: 'E5 - D5 - C5 - B4 - A4 - - - . . . . C5 - B4 - A4 - G#4 - A4 - - - . . . .',
    bass: 'A2 - - - E2 - - - A2 - - - . . . . F2 - - - E2 - - - A2 - - - . . . .'
  },
  // 맑아진 연못·엔딩: 따뜻하고 밝은 곡
  ending: {
    bpm: 100, lead: 'triangle',
    melody: 'C5 - E5 - G5 - C6 - B5 - G5 - A5 - - - F5 - A5 - G5 - E5 - D5 - - - C5 - . .',
    bass: 'C3 - - - E2 - - - F2 - - - F2 - - - D2 - - - G2 - - - C3 - - - C3 - - -'
  }
};

function parse(line) {
  return line.trim().split(/\s+/);
}

export const sound = {
  enabled: true,
  volume: 0.5,
  ctx: null,
  master: null,
  musicBus: null,
  sfxBus: null,
  files: new Map(), // 이름 → { audio, ok }
  current: null, // 지금 곡 이름
  wanted: null, // 깨우기 전에 틀려고 했던 곡
  timer: null,
  fileMusic: null,
  textCount: 0,

  init({ enabled, volume }) {
    this.enabled = enabled;
    this.volume = volume ?? 0.5;
    // 실제로 넣어 둔 mp3만 미리 알아본다(없으면 404 요청 없이 만든 소리 사용).
    for (const name of SFX_NAMES) if (AVAILABLE_SOUND_FILES.has(`sfx_${name}.mp3`)) this.probe(`sfx_${name}`);
    for (const name of Object.keys(SONGS)) if (AVAILABLE_SOUND_FILES.has(`bgm_${name}.mp3`)) this.probe(`bgm_${name}`);
    const wake = () => this.unlock();
    window.addEventListener('pointerdown', wake, { capture: true });
    window.addEventListener('keydown', wake, { capture: true });
  },

  probe(name) {
    const audio = new Audio();
    const entry = { audio, ok: null };
    this.files.set(name, entry);
    audio.preload = 'auto';
    audio.addEventListener('canplaythrough', () => (entry.ok = true), { once: true });
    audio.addEventListener('error', () => (entry.ok = false), { once: true });
    audio.src = `${import.meta.env.BASE_URL}assets/sound/${name}.mp3`;
  },

  fileOf(name) {
    const entry = this.files.get(name);
    return entry?.ok ? entry.audio : null;
  },

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.35;
      this.musicBus.connect(this.master);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.8;
      this.sfxBus.connect(this.master);
      this.applyVolume();
    }
    const startWanted = () => {
      if (this.wanted && !this.timer && !this.fileMusic) this.music(this.wanted, true);
    };
    if (this.ctx.state === 'suspended') this.ctx.resume().then(startWanted).catch(() => {});
    else startWanted();
  },

  applyVolume() {
    if (this.master) this.master.gain.value = this.enabled ? this.volume : 0;
    if (this.fileMusic) this.fileMusic.volume = this.enabled ? this.volume * 0.6 : 0;
  },

  setEnabled(on) {
    this.enabled = on;
    this.applyVolume();
  },

  // ----- 효과음 -----

  sfx(name) {
    if (!this.enabled) return;
    const file = this.fileOf(`sfx_${name}`);
    if (file) {
      const a = file.cloneNode();
      a.volume = this.volume;
      a.play().catch(() => {});
      return;
    }
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + 0.01;
    const seq = (notes, step, wave = 'square', gain = 0.18) =>
      notes.forEach((n, i) => n && this.tone(freq(n), t + i * step, step * 0.95, wave, gain, this.sfxBus));
    switch (name) {
      case 'correct': return seq(['C5', 'E5', 'G5', 'C6'], 0.07);
      case 'wrong': return seq(['D#4', 'C4'], 0.13, 'square', 0.14);
      case 'item': return seq(['G5', 'C6'], 0.06);
      case 'learn': return seq(['C5', 'E5', 'G5', 'E5', 'G5', 'C6'], 0.06, 'triangle', 0.3);
      case 'move': return this.sweep(260, 520, t, 0.12, 'triangle', 0.18);
      case 'click': return seq(['A5'], 0.04, 'square', 0.1);
      case 'orb': return seq(['C5', 'G5', 'C6', 'E6', 'G6', 'C7'], 0.08, 'triangle', 0.3);
      case 'win': return seq(['C5', 'C5', 'C5', 'G5', null, 'E5', 'G5', 'C6'], 0.09);
      case 'lose': return seq(['G4', 'F#4', 'F4', 'E4'], 0.16, 'triangle', 0.3);
      case 'text': {
        // 글자 소리는 세 글자에 한 번만, 아주 작게
        this.textCount = (this.textCount + 1) % 3;
        if (this.textCount === 0) this.tone(880, t, 0.025, 'square', 0.04, this.sfxBus);
        return undefined;
      }
      default: return undefined;
    }
  },

  tone(f, start, dur, wave, gain, bus) {
    if (!f) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.value = f;
    g.gain.setValueAtTime(gain, start);
    g.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.connect(g).connect(bus);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  },

  sweep(f1, f2, start, dur, wave, gain) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(f1, start);
    osc.frequency.exponentialRampToValueAtTime(f2, start + dur);
    g.gain.setValueAtTime(gain, start);
    g.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.connect(g).connect(this.sfxBus);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  },

  // ----- 배경음악 -----

  // 장면의 지역으로 곡을 고른다.
  musicForRegion(region) {
    this.music(MUSIC_OF_REGION[region] ?? 'map');
  },

  music(name, force = false) {
    if (!force && name === this.current) return;
    this.stopMusic();
    this.current = name;
    this.wanted = name;
    const file = this.fileOf(`bgm_${name}`);
    if (file) {
      this.fileMusic = file;
      file.loop = true;
      file.currentTime = 0;
      this.applyVolume();
      file.play().catch(() => {});
      return;
    }
    const song = SONGS[name];
    if (!song || !this.ctx) return; // 아직 깨우기 전: 첫 누르기에서 튼다
    const melody = parse(song.melody);
    const bass = parse(song.bass);
    const step = 60 / song.bpm / 2;
    let i = 0;
    let next = this.ctx.currentTime + 0.1;
    // 0.1초마다 앞으로 0.3초 안의 음을 미리 예약한다.
    const tick = () => {
      const now = this.ctx.currentTime;
      // 다른 탭을 보고 돌아와 시간이 밀렸을 때 밀린 음을 한꺼번에 틀지 않는다.
      if (next < now) next = now + 0.05;
      while (next < now + 0.3) {
        this.playStep(melody, i, step, next, song.lead, 0.09);
        this.playStep(bass, i, step, next, 'triangle', 0.22);
        i = (i + 1) % melody.length;
        next += step;
      }
    };
    tick();
    this.timer = setInterval(tick, 100);
  },

  playStep(line, i, step, at, wave, gain) {
    const n = line[i];
    if (!n || n === '-' || n === '.') return;
    // 뒤에 이어지는 '-' 수만큼 길게
    let len = 1;
    while (line[(i + len) % line.length] === '-' && len < line.length) len += 1;
    this.tone(freq(n), at, step * len * 0.9, wave, gain, this.musicBus);
  },

  stopMusic() {
    clearInterval(this.timer);
    this.timer = null;
    if (this.fileMusic) {
      this.fileMusic.pause();
      this.fileMusic = null;
    }
    this.current = null;
  }
};
