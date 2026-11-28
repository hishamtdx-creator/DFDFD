import type { CharacterPowerKind } from '../shared/characters';
import type { GunType } from '../shared/weapons';

/**
 * 100% Procedural Web Audio API Horror Soundscape & SFX Engine.
 * Zero external MP3/WAV files — zero 404 risk.
 */
export class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientRunning = false;
  private muted = false;
  private nextHeartbeatAt = 0;
  private nextMonsterStepAt = 0;
  private nextPlayerStepAt = 0;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.7;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.ambientRunning) {
      this.startAmbientDrone();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.7, this.ctx.currentTime, 0.05);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private startAmbientDrone(): void {
    if (!this.ctx || !this.masterGain || this.ambientRunning) return;
    this.ambientRunning = true;

    const amb = this.ctx.createGain();
    amb.gain.value = 0.14;
    amb.connect(this.masterGain);
    this.ambientGain = amb;

    // Sub-bass detuned horror drone
    const freqs = [41.2, 43.1, 61.7];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      filter.type = 'lowpass';
      filter.frequency.value = 140;
      const g = this.ctx.createGain();
      g.gain.value = 0.18;
      osc.connect(filter);
      filter.connect(g);
      g.connect(amb);
      osc.start();
    }

    // Filtered wind hiss buffer
    const bufSize = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 320;
    bp.Q.value = 3.5;

    const ng = this.ctx.createGain();
    ng.gain.value = 0.07;

    noise.connect(bp);
    bp.connect(ng);
    ng.connect(amb);
    noise.start();
  }

  public setAmbientPaused(paused: boolean): void {
    if (!this.ambientGain || !this.ctx) return;
    this.ambientGain.gain.setTargetAtTime(paused ? 0.01 : 0.14, this.ctx.currentTime, 0.12);
  }

  /**
   * Drives dynamic heartbeat + distant monster footsteps based on proximity.
   */
  public tickProximity(monsterDist: number, monsterChasing: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Proximity heartbeat inside 22m
    if (monsterDist < 22) {
      const threat = Math.max(0, Math.min(1, 1 - monsterDist / 22));
      const interval = 1.05 - threat * 0.68; // 57 BPM up to 162 BPM
      if (now >= this.nextHeartbeatAt) {
        this.nextHeartbeatAt = now + interval;
        this.playHeartbeat(0.12 + threat * 0.42);
      }
    }

    // Heavy monster footsteps inside 24m
    if (monsterDist < 24) {
      const vol = Math.max(0.03, (1 - monsterDist / 24) * 0.36);
      const stepInterval = monsterChasing ? 0.34 : 0.62;
      if (now >= this.nextMonsterStepAt) {
        this.nextMonsterStepAt = now + stepInterval;
        this.playMonsterFootstep(vol);
      }
    }
  }

  public tickPlayerFootstep(moving: boolean, sprinting: boolean, crouching: boolean): void {
    if (!moving || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const interval = sprinting ? 0.3 : crouching ? 0.64 : 0.46;
    if (now < this.nextPlayerStepAt) return;
    this.nextPlayerStepAt = now + interval;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const pitchJitter = 0.92 + Math.random() * 0.16;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime((sprinting ? 145 : crouching ? 85 : 112) * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.075);

    const vol = sprinting ? 0.18 : crouching ? 0.045 : 0.1;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  private playHeartbeat(volume: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    for (const [offset, freq, gainScale] of [
      [0, 58, 1],
      [0.16, 48, 0.72],
    ] as const) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.14);
      g.gain.setValueAtTime(volume * gainScale, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.18);
    }
  }

  private playMonsterFootstep(volume: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(72 + Math.random() * 14, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 0.16);
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playFlashlightClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.03);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playKeyPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [880, 1318, 1760].forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.14, now + idx * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.32);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.34);
    });
  }

  public playGeneratorActivate(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(65, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.45);
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.68);
  }

  public playLockerDoor(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.linearRampToValueAtTime(160, now + 0.18);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playSecretOpen(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.linearRampToValueAtTime(48, now + 0.7);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.8);
  }

  public playMonsterSpotted(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Classic horror dissonant sting
    for (const f of [311, 329, 622]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.12, now + 0.5);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.62);
    }
  }

  public playPlayerHit(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.32);
    g.gain.setValueAtTime(0.38, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public playExitUnlocked(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [440, 554, 659, 880].forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.16, now + idx * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.55);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.58);
    });
  }

  public playMedkitUse(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Soft cloth/wrap latch click followed by warm restorative two-note chime
    [523.25, 659.25, 783.99].forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.075);
      g.gain.setValueAtTime(0.14, now + idx * 0.075);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.075 + 0.38);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + idx * 0.075);
      osc.stop(now + idx * 0.075 + 0.42);
    });
  }

  public playPowerActivate(powerKind?: CharacterPowerKind): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    if (powerKind === 'iron_skin') {
      // Heavy metallic armor clang + fortified low fifth chord
      [146.83, 220.0, 293.66, 440.0].forEach((f, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = idx < 2 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(f * 1.06, now + idx * 0.03);
        osc.frequency.exponentialRampToValueAtTime(f, now + idx * 0.03 + 0.32);
        g.gain.setValueAtTime(0.14, now + idx * 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.03 + 0.44);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now + idx * 0.03);
        osc.stop(now + idx * 0.03 + 0.46);
      });
      return;
    }

    if (powerKind === 'stamina_surge') {
      // Rapid ascending adrenaline heartbeat & synth rush
      [293.66, 440.0, 587.33, 880.0, 1174.66].forEach((f, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f * 0.88, now + idx * 0.032);
        osc.frequency.exponentialRampToValueAtTime(f * 1.14, now + idx * 0.032 + 0.22);
        g.gain.setValueAtTime(0.11, now + idx * 0.032);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.032 + 0.26);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now + idx * 0.032);
        osc.stop(now + idx * 0.032 + 0.28);
      });
      return;
    }

    if (powerKind === 'self_patch') {
      // Warm harmonic triage recovery chime
      [392.0, 493.88, 587.33, 783.99].forEach((f, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + idx * 0.06);
        g.gain.setValueAtTime(0.15, now + idx * 0.06);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.48);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now + idx * 0.06);
        osc.stop(now + idx * 0.06 + 0.5);
      });
      return;
    }

    if (powerKind === 'silent_veil') {
      // Shadowy ethereal descending vanish sweep
      [622.25, 466.16, 311.13].forEach((f, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + idx * 0.05);
        osc.frequency.exponentialRampToValueAtTime(f * 0.58, now + idx * 0.05 + 0.42);
        g.gain.setValueAtTime(0.12, now + idx * 0.05);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.46);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now + idx * 0.05);
        osc.stop(now + idx * 0.05 + 0.48);
      });
      return;
    }

    if (powerKind === 'overclock') {
      // High-voltage turbine spin-up & wrench spark
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.36);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.48);

      const spark = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      spark.type = 'square';
      spark.frequency.setValueAtTime(1480, now + 0.14);
      spark.frequency.exponentialRampToValueAtTime(660, now + 0.32);
      sg.gain.setValueAtTime(0.09, now + 0.14);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      spark.connect(sg);
      sg.connect(this.masterGain);
      spark.start(now + 0.14);
      spark.stop(now + 0.36);
      return;
    }

    if (powerKind === 'scout_pulse') {
      // Crisp tactical sonar ping + echo harmonic
      for (const [offset, freq, vol] of [
        [0, 1046.5, 0.16],
        [0.14, 1567.98, 0.1],
        [0.3, 1046.5, 0.06],
      ] as const) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + offset);
        g.gain.setValueAtTime(vol, now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.38);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now + offset);
        osc.stop(now + offset + 0.4);
      }
      return;
    }

    // Default / flash_flare bright rising chord
    [329.63, 493.88, 659.25, 987.77].forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f * 0.85, now + idx * 0.045);
      osc.frequency.exponentialRampToValueAtTime(f * 1.08, now + idx * 0.045 + 0.28);
      g.gain.setValueAtTime(0.13, now + idx * 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.36);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.4);
    });
  }

  public playWeaknessCue(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Low descending fatigue/warning two-tone drop
    for (const [offset, startHz, endHz] of [
      [0, 210, 125],
      [0.14, 155, 82],
    ] as const) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(startHz, now + offset);
      osc.frequency.exponentialRampToValueAtTime(endHz, now + offset + 0.22);
      g.gain.setValueAtTime(0.14, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.26);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.28);
    }
  }

  public playGunshot(gunType: GunType): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const profile: Record<GunType, { dur: number; lp: number; punchHz: number; vol: number }> = {
      pistol: { dur: 0.19, lp: 1850, punchHz: 155, vol: 0.42 },
      shotgun: { dur: 0.34, lp: 1150, punchHz: 95, vol: 0.58 },
      smg: { dur: 0.13, lp: 2400, punchHz: 210, vol: 0.34 },
      rifle: { dur: 0.24, lp: 1950, punchHz: 130, vol: 0.48 },
      magnum: { dur: 0.32, lp: 1450, punchHz: 105, vol: 0.56 },
    };
    const p = profile[gunType] ?? profile.pistol;

    // Explosive filtered white-noise crack
    const sampleCount = Math.floor(this.ctx.sampleRate * p.dur);
    const buf = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const env = Math.pow(1 - i / sampleCount, 2.2);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(p.lp * 1.4, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + p.dur);

    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(p.vol, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + p.dur);

    noise.connect(filter);
    filter.connect(ng);
    ng.connect(this.masterGain);
    noise.start(now);

    // Sub-bass chamber punch
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(p.punchHz, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + p.dur * 0.75);
    og.gain.setValueAtTime(p.vol * 0.85, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + p.dur * 0.8);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + p.dur);
  }

  public playDryFire(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.025);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  public playGunPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Metallic slide rack two-click sound
    for (const [offset, freq] of [
      [0, 740],
      [0.085, 1180],
    ] as const) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.52, now + offset + 0.06);
      g.gain.setValueAtTime(0.16, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.07);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.08);
    }
  }

  public playMonsterStunned(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.48);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.55);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
