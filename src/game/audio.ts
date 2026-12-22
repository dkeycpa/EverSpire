let ctx: AudioContext | null = null;
let muted = false;
let batch = false;
let avatarNoise: AudioBuffer | null = null;

export function setMuted(next: boolean) {
  muted = next;
}

export function setBatchAudio(next: boolean) {
  batch = next;
}

export function unlockAudio() {
  if (typeof window === "undefined") return;
  const AudioCtx = window.AudioContext;
  if (!ctx) ctx = new AudioCtx();
  if (ctx.state === "suspended") void ctx.resume();
}

function tone(freq: number, duration: number, type: OscillatorType, gainValue: number) {
  if (muted || batch || !ctx) return;
  const start = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(gainValue, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration);
}

function paper(when: number, duration: number, gainValue: number, freq: number) {
  if (muted || !ctx) return;
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    const env = 1 - i / length;
    data[i] = (Math.random() * 2 - 1) * env * env;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(freq, when);
  filter.Q.setValueAtTime(0.8, when);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainValue, when);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(when);
  source.stop(when + duration);
}

function sweep(when: number, from: number, to: number, duration: number, type: OscillatorType, volume: number) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, when);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), when + duration);
  gain.gain.setValueAtTime(volume, when);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(when);
  osc.stop(when + duration);
}

function impactNoise(when: number, duration: number, volume: number, cutoff: number, type: BiquadFilterType = "lowpass") {
  if (!ctx) return;
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(cutoff, when);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, when);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(when);
  source.stop(when + duration);
}

function metalHit(when: number) {
  if (!ctx || muted || batch) return;
  impactNoise(when, 0.11, 0.055, 2400, "highpass");
  sweep(when, 1080, 620, 0.19, "triangle", 0.035);
  sweep(when + 0.012, 1570, 920, 0.14, "sine", 0.022);
}

function arrowHit(when: number) {
  if (!ctx || muted || batch) return;
  impactNoise(when, 0.13, 0.09, 950);
  sweep(when, 145, 58, 0.12, "sine", 0.065);
  sweep(when + 0.025, 460, 190, 0.07, "triangle", 0.025);
}

function spellHit(when: number) {
  if (!ctx || muted || batch) return;
  sweep(when, 390, 760, 0.2, "sine", 0.04);
  sweep(when + 0.045, 820, 1240, 0.23, "sine", 0.026);
  impactNoise(when + 0.16, 0.1, 0.035, 2600, "highpass");
}

/** Four muted, staggered bootfalls under the party's entrance. */
export function marchIn() {
  unlockAudio();
  if (muted || batch || !ctx) return;
  const start = ctx.currentTime + 0.035;
  for (let i = 0; i < 4; i += 1) {
    const when = start + i * 0.19;
    impactNoise(when, 0.1, 0.055, 360);
    sweep(when, 92 - (i % 2) * 8, 48, 0.105, "sine", 0.055);
  }
}

export function sfxForAttack(sound: "metal" | "arrow" | "spell") {
  unlockAudio();
  if (!ctx || muted || batch) return;
  const when = ctx.currentTime;
  if (sound === "metal") metalHit(when);
  else if (sound === "arrow") arrowHit(when);
  else spellHit(when);
}

/** A short, airy rasp as Driggs releases his choking smoke screen. */
export function sfxSmokeScreen() {
  unlockAudio();
  if (!ctx || muted || batch) return;
  const when = ctx.currentTime;
  impactNoise(when, 0.72, 0.12, 900);
  sweep(when, 740, 190, 0.62, "sawtooth", 0.025);
  sweep(when + 0.08, 460, 120, 0.48, "triangle", 0.02);
}

/** Five quick flicks, like cards leaving a deck one after another. */
export function dealHand(count = 5) {
  unlockAudio();
  if (muted || !ctx || count <= 0) return;
  const start = ctx.currentTime + 0.04;
  for (let i = 0; i < count; i += 1) {
    paper(start + i * 0.11, 0.06, 0.22, 1400 + i * 90);
  }
}

/** A card sliding home under a fighter. */
export function assignCard() {
  unlockAudio();
  if (muted || !ctx) return;
  const start = ctx.currentTime;
  paper(start, 0.09, 0.2, 700);
  paper(start + 0.045, 0.04, 0.12, 2100);
}

export function sfx(kind: "hit" | "block" | "heal" | "click" | "win" | "lose" | "info") {
  unlockAudio();
  if (kind === "hit") tone(160, 0.12, "square", 0.035);
  if (kind === "block") tone(240, 0.1, "triangle", 0.04);
  if (kind === "heal") tone(420, 0.16, "sine", 0.04);
  if (kind === "click") tone(520, 0.05, "sine", 0.02);
  if (kind === "info") tone(300, 0.06, "sine", 0.02);
  if (kind === "win") {
    tone(392, 0.14, "triangle", 0.04);
    tone(523, 0.2, "triangle", 0.04);
  }
  if (kind === "lose") tone(110, 0.28, "sawtooth", 0.03);
}

export function sfxForEvent(kind: "melee" | "magic" | "block" | "heal" | "recover" | "info", attackSound?: "metal" | "arrow" | "spell" | "smoke") {
  if (attackSound === "smoke") {
    sfxSmokeScreen();
    return;
  }
  if ((kind === "melee" || kind === "magic") && attackSound) sfxForAttack(attackSound);
  else if (kind === "melee" || kind === "magic") sfx("hit");
  else if (kind === "block") sfx("block");
  else if (kind === "heal" || kind === "recover") sfx("heal");
  else sfx("info");
}

/** Preview avatar cues routed through EverSpire's one shared, mute-aware audio bus. */
function avatarVoice(source: AudioScheduledSourceNode, input: AudioNode, when: number, duration: number, attack: number, level: number, hold = 0) {
  if (!ctx) return;
  const envelope = ctx.createGain();
  input.connect(envelope);
  envelope.connect(ctx.destination);
  envelope.gain.setValueAtTime(0.0001, when);
  envelope.gain.exponentialRampToValueAtTime(level * 0.24, when + attack);
  if (hold > 0) envelope.gain.exponentialRampToValueAtTime(level * 0.18, when + attack + hold);
  envelope.gain.exponentialRampToValueAtTime(0.0001, when + duration);
  source.onended = () => { source.disconnect(); if (input !== source) input.disconnect(); envelope.disconnect(); };
  source.start(when);
  source.stop(when + duration);
}

function avatarBreath(when: number, duration: number, attack: number, level: number, from: number, to: number) {
  if (!ctx) return;
  if (!avatarNoise) {
    avatarNoise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.45), ctx.sampleRate);
    const samples = avatarNoise.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
  }
  const source = ctx.createBufferSource(); source.buffer = avatarNoise;
  const filter = ctx.createBiquadFilter(); filter.type = "bandpass"; filter.Q.value = 0.65;
  filter.frequency.setValueAtTime(from, when); filter.frequency.exponentialRampToValueAtTime(to, when + duration);
  source.connect(filter); avatarVoice(source, filter, when, duration, attack, level);
}

function avatarTone(when: number, duration: number, level: number, from: number, to: number, type: OscillatorType = "triangle") {
  if (!ctx) return;
  const source = ctx.createOscillator(); source.type = type;
  source.frequency.setValueAtTime(from, when); source.frequency.exponentialRampToValueAtTime(Math.max(1, to), when + duration);
  avatarVoice(source, source, when, duration, 0.005, level);
}

/** The avatar preview's authored synthesized cues, scheduled on the game's shared audio context. */
export function sfxAvatarAction(action: NonNullable<import("./types").CombatEvent["avatarAction"]>, avatar = "") {
  unlockAudio();
  if (!ctx || muted || batch) return;
  const beat = ctx.currentTime + 0.035;
  if (action === "melee") {
    const factionPitch = avatar.startsWith("goblin-") ? (avatar === "goblin-guntak" || avatar === "goblin-grukk" || avatar === "goblin-warboss" ? 1.25 : 1.08) : avatar === "warden" || avatar === "spire-brute" ? .86 : 1;
    const bossSound: Record<string, [number, number, number, number, number, number]> = { kingpin: [-.076,.17,.07,.17,440,930], "crime-lord": [-.027,.083,.027,.17,1730,2530], underboss: [-.055,.123,.022,.17,810,385] };
    const texture = bossSound[avatar];
    if (texture) avatarBreath(beat + texture[0], texture[1], texture[2], texture[3], texture[4], texture[5]);
    else avatarBreath(beat - .046, .135, .046, .20, 630 * factionPitch, 1740 * factionPitch);
    avatarTone(beat, .055, .019, 285 * factionPitch, 180 * factionPitch);
  } else if (action === "bow" || action === "wind") {
    avatarTone(beat, .10, .12, 215, 93);
    avatarBreath(beat, .115, .012, .11, 1850, 650);
    if (action === "wind") avatarBreath(beat - .034, .22, .047, .085, 540, 970);
  } else if (action === "block") {
    avatarBreath(beat, .049, .004, .115, avatar === "warden" ? 1320 : 1860, 850); avatarTone(beat, .045, .044, avatar === "warden" ? 330 : 440, 275);
  } else if (action === "scorch") {
    avatarBreath(beat-.067,.30,.067,.25,325,520); avatarBreath(beat-.035,.262,.058,.19,780,1670); avatarBreath(beat+.078,.16,.034,.115,1370,2220); avatarBreath(beat+.118,.106,.012,.049,2400,1160);
  } else if (action === "magic") {
    if (["goblin-elder", "goblin-driggs", "cultist"].includes(avatar)) {
      avatarBreath(beat-.11,.34,.09,.16,avatar === "cultist" ? 570 : 310,190);
      avatarTone(beat-.02,.23,.06,avatar === "cultist" ? 196 : 104,avatar === "cultist" ? 148 : 82,"sine");
      avatarBreath(beat+.055,.20,.03,.10,620,1420);
    } else { avatarBreath(beat-.038,.25,.038,.23,410,230); avatarBreath(beat-.024,.24,.034,.16,850,1580); avatarBreath(beat+.018,.152,.026,.064,2050,760); }
  } else if (action === "shadow" || action === "consumeSoul" || action === "lifeSiphon" || action === "soulHarvest") {
    avatarBreath(beat - .11, .34, .085, .105, action === "shadow" ? 360 : 280, 155);
    avatarTone(beat - .025, .25, .052, action === "soulHarvest" ? 92 : 138, 71, "sine");
    avatarBreath(beat + .06, .21, .03, .075, 520, 1260);
  } else if (action === "wail") {
    avatarBreath(beat - .14, .42, .17, .10, 460, 910);
    avatarTone(beat - .035, .36, .06, 740, 270, "sine");
  } else if (action === "rotGrab" || action === "graveDust") {
    avatarBreath(beat - .05, .19, .035, .12, action === "graveDust" ? 880 : 530, action === "graveDust" ? 360 : 170);
    avatarTone(beat + .01, .16, .045, action === "graveDust" ? 180 : 110, 70, "triangle");
  } else if (action === "unholyGround" || action === "mendGuards") {
    avatarBreath(beat - .1, .32, .09, .075, 240, 630);
    avatarTone(beat, .28, .04, 110, 196, "sine");
  } else if (action === "boneVolley" || action === "markGrave") {
    avatarTone(beat, .10, .11, action === "boneVolley" ? 235 : 180, 90);
    avatarBreath(beat, .12, .012, .10, 1720, 530);
  } else if (action === "crossbow") {
    avatarTone(beat,.065,.12,305,108); avatarBreath(beat,.081,.005,.105,1420,740);
  } else if (action === "pilfer") {
    avatarBreath(beat-.026,.095,.032,.105,740,1230); avatarBreath(beat+.075,.106,.025,.066,980,520); avatarTone(beat+.123,.063,.051,1755,1725,"sine"); avatarTone(beat+.142,.043,.028,2310,2260,"sine");
  } else if (action === "bleed") {
    avatarBreath(beat-.027,.103,.027,.135,1450,2200); avatarBreath(beat+.006,.105,.013,.091,890,345);
  } else if (action === "rush") {
    avatarBreath(beat-.126,.091,.01,.12,385,190); avatarBreath(beat-.055,.12,.029,.096,605,340); avatarBreath(beat,.15,.009,.225,435,195); avatarTone(beat,.11,.10,94,53,"sine");
  } else if (action === "stone") {
    avatarBreath(beat-.034,.13,.037,.105,540,1170); avatarBreath(beat+.128,.083,.008,.087,520,220);
  } else if (action === "dirtBomb") {
    avatarBreath(beat-.021,.105,.025,.075,790,1440); avatarBreath(beat+.133,.17,.015,.17,510,220); avatarBreath(beat+.158,.134,.021,.078,1850,720);
  } else if (action === "root") {
    avatarBreath(beat-.034,.30,.067,.141,500,1040); avatarBreath(beat+.014,.059,.006,.105,1140,510); avatarBreath(beat+.072,.071,.008,.133,1640,670); avatarBreath(beat+.126,.081,.009,.097,1310,380);
  } else if (action === "oldToby") {
    avatarBreath(beat-.074,.21,.074,.074,790,1180); avatarBreath(beat+.108,.18,.066,.045,790,390); avatarTone(beat+.085,.20,.030,587.33,587.33,"sine"); avatarTone(beat+.118,.18,.023,880,880,"sine");
  } else if (action === "enfeeble") {
    avatarBreath(beat-.021,.26,.061,.086,1200,420); avatarTone(beat+.042,.192,.039,173,139,"sine");
  } else if (action === "giveBlood") {
    avatarBreath(beat-.09,.26,.09,.09,370,870); avatarTone(beat,.23,.075,124,175,"sine"); avatarTone(beat+.026,.18,.044,176,185,"sine");
  } else if (action === "takeBlood") {
    avatarBreath(beat-.055,.25,.13,.12,1140,300); avatarTone(beat,.24,.068,198,88,"sine"); avatarTone(beat+.084,.20,.053,105,76,"sine");
  } else if (action === "resurrect") {
    if (avatar === "necromancer") { avatarBreath(beat-.18,.37,.18,.108,425,990); avatarTone(beat-.065,.31,.082,110,96,"sine"); avatarTone(beat-.013,.26,.063,155.56,147,"sine"); avatarTone(beat+.08,.24,.037,211,187,"sine"); }
    else { avatarBreath(beat-.14,.32,.14,.043,500,1250); for (const [offset,pitch,level,duration] of [[-.115,392,.031,.18],[-.061,493.88,.042,.20],[0,587.33,.059,.25],[.057,783.99,.044,.24],[.10,987.77,.024,.19]]) avatarTone(beat+offset,duration,level,pitch,pitch,"sine"); }
  } else if (action === "bless" || action === "mend") {
    avatarBreath(beat-.15,.29,.14,.038,1100,2000); for (const [offset,pitch,level,duration] of [[-.105,1318.51,.027,.104],[-.059,987.77,.036,.124],[0,659.25,.052,.201],[.034,1318.51,.031,.146],[.082,1567.98,.021,.138]]) { avatarTone(beat+offset,duration,level,pitch,pitch,"sine"); avatarTone(beat+offset,duration*.43,level*.23,pitch*2.41,pitch*2.41,"sine"); }
  } else if (action === "shout") {
    avatarTone(beat-.08,.148,.18,52,69,"triangle"); avatarBreath(beat-.052,.08,.024,.075,460,890); avatarBreath(beat+.101,.168,.062,.074,1340,680);
  } else if (action === "grapple") {
    avatarBreath(beat-.113,.16,.047,.077,940,1870); avatarTone(beat+.035,.057,.073,505,235); avatarBreath(beat+.096,.16,.045,.119,1440,460);
  } else if (action === "knife") {
    avatarBreath(beat-.016,.087,.016,.105,1400,2450);
  } else if (action === "backstab") {
    avatarBreath(beat-.044,.075,.025,.091,840,1960); avatarBreath(beat,.094,.004,.175,1180,310); avatarTone(beat,.096,.116,153,68);
  } else if (action === "backup") {
    if (avatar.startsWith("goblin-")) {
      const pitch = avatar === "goblin-shaman" ? 2.4 : avatar === "goblin-warboss" ? 1.87 : avatar === "goblin-elder" ? 2.12 : 2.65;
      avatarBreath(beat-.04,.09,.025,.065,1050,660);
      avatarTone(beat,.12,.075,233*pitch,294*pitch,"sine");
      avatarTone(beat+.13,.14,.065,294*pitch,392*pitch,"triangle");
    } else { avatarTone(beat, .19, .1, 233, 311, "sawtooth"); avatarTone(beat + .184, .22, .1, 311, 466, "sine"); }
  } else if (action === "knit") {
    avatarBreath(beat-.09,.24,.07,.09,520,1180); avatarTone(beat,.20,.05,392,587.33,"sine"); avatarTone(beat+.11,.18,.035,587.33,784,"sine");
  } else if (action === "infect") {
    avatarBreath(beat-.03,.19,.025,.12,1480,380); avatarTone(beat+.06,.17,.05,210,92,"sawtooth");
  } else if (action === "shotgun") {
    avatarBreath(beat-.018,.07,.006,.18,780,180); avatarTone(beat,.10,.11,124,62,"sawtooth"); avatarBreath(beat+.035,.16,.018,.13,340,120);
  } else if (action === "net") {
    avatarBreath(beat-.03,.14,.014,.08,400,1250); avatarTone(beat+.02,.075,.06,290,115,"sine");
  } else if (action === "focus") {
    avatarBreath(beat-.05,.13,.02,.08,580,1320); avatarTone(beat+.03,.16,.055,180,260,"triangle");
  } else if (action === "sacrifice") {
    avatarBreath(beat-.08,.22,.04,.12,740,220); avatarTone(beat,.24,.08,164,82,"sine");
  } else if (action === "smokeScreen") {
    sfxSmokeScreen();
  }
}

export function sfxEliteStone(cue: "awaken" | "windup" | "fracture" | "tremor" | "fist" | "crush" | "quake") {
  if (muted || batch || !ctx) return;
  if (cue === "fist" || cue === "crush" || cue === "quake") {
    tone(cue === "quake" ? 48 : 72, cue === "fist" ? .19 : .31, "triangle", .075);
    paper(ctx.currentTime, cue === "fist" ? .15 : .35, .24, cue === "quake" ? 260 : 465);
  } else {
    paper(ctx.currentTime, cue === "fracture" ? .18 : .32, .14, cue === "fracture" ? 1250 : 310);
    if (cue === "awaken" || cue === "tremor") tone(64, .28, "sine", .045);
  }
}
