// All clips are local. The browser only fetches and decodes them after interaction.
(() => {
  'use strict';

  // Offset and length in effects.mp3, in seconds.
  const clips = {
    switch: [.06,.24], scan: [.36,.38], lock: [.80,.37], snap: [1.23,.39],
    boom: [1.68,1.40], charge: [3.14,.82], thrust: [4.17,2],
    shot: [6.23,.68], glass: [6.97,.91], pass: [7.94,1.20], blaster: [9.20,.85]
  };
  let ac, master, analyser, spectrum, effects, cabin, solar, wind, score, music, glow, journey, battle, loading;
  let cruising = true, lastPass = -2, duckUntil = 0, hushUntil = 0;
  let enabled = false, starting = false, failed = false, request = 0, nextMeter = 0;
  const voices = new Set();
  const lastPlayed = new Map();

  function build() {
    ac = new (window.AudioContext || window.webkitAudioContext)({latencyHint:'interactive'});
    master = ac.createGain();
    master.gain.value = 0;
    const limiter = ac.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 8;
    limiter.ratio.value = 6;
    analyser = ac.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = .6;
    spectrum = new Uint8Array(analyser.frequencyBinCount);
    master.connect(limiter).connect(analyser).connect(ac.destination);
    // Two minutes of decoded music takes over 40 MB, so stream the cockpit score.
    // It is created and first played inside the click, which Safari requires.
    music = new Audio('assets/audio/orbit.mp3?v=3');
    score = connect(ac.createMediaElementSource(music),3);
    music.onended = music.onerror = () => { score = music = null; };
    music.play().catch(()=>{});
    ac.onstatechange = () => {
      syncMusic();
      api.onchange?.();
    };
  }

  // Suspending the audio context doesn't stop a media element.
  function syncMusic() {
    if (ac.state!=='running') music?.pause();
    else music?.play().catch(()=>{});
  }

  async function load(name, decoder=ac) {
    const response = await fetch('assets/audio/'+name+'?v=3');
    if (!response.ok) throw new Error('Cannot load '+name);
    return decoder.decodeAudioData(await response.arrayBuffer());
  }

  function ambience(buffer, presence) {
    const source = ac.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.start();
    return connect(source,presence);
  }

  function connect(source, presence) {
    const gain = ac.createGain();
    gain.gain.value = 0;
    // Bring out the air passing the hull on speakers that lose the engine bass.
    const air = ac.createBiquadFilter();
    air.type = 'highshelf';
    air.frequency.value = 310;
    air.gain.value = presence;
    source.connect(air).connect(gain).connect(master);
    return {source, volume:gain.gain};
  }

  // A soft pad that swells and fades like breathing. Each breath moves to the next chord,
  // in the same key as the "How it works" chimes.
  const BREATH = 8;
  const chords = [[131,196,330,494],[110,196,262,392],[87,175,262,330],[98,196,294,440]];
  function pad() {
    const filter = ac.createBiquadFilter(), swell = ac.createGain(), level = ac.createGain();
    filter.type = 'lowpass';
    swell.gain.value = level.gain.value = 0;
    filter.connect(swell).connect(level).connect(master);
    const strings = chords[0].map((pitch,i) => [-5,5].map(cents => {
      const source = ac.createOscillator(), soft = ac.createGain();
      source.type = i<2 ? 'sawtooth' : 'triangle';
      source.frequency.value = pitch;
      source.detune.value = cents;
      soft.gain.value = i<2 ? .16 : .24;
      source.connect(soft).connect(filter);
      source.start();
      return source.frequency;
    }));
    const born = ac.currentTime;
    let breath = 0;
    return (volume,time) => {
      const age = (time-born)/BREATH, light = .5-.5*Math.cos(age*2*Math.PI);
      // Change chord at the bottom of the breath, where it can't be heard.
      if (Math.floor(age)!==breath) {
        breath = Math.floor(age);
        strings.forEach((pair,i) => pair.forEach(pitch => pitch.setTargetAtTime(chords[breath%chords.length][i],time,.08)));
      }
      swell.gain.setTargetAtTime(.2+.8*light,time,.1);
      filter.frequency.setTargetAtTime(320+1100*light,time,.1);
      level.gain.setTargetAtTime(volume,time,.8);
    };
  }

  // Orchestral music that stops while silent and picks up where it left off.
  // Safari won't start a media element outside a click, so these are decoded clips,
  // at half the usual sample rate to halve the memory.
  function track(file, rewind) {
    const small = new OfflineAudioContext(2,1,24000), volume = ac.createGain();
    let buffer, source, started = 0, offset = 0, heard = 0;
    volume.gain.value = 0;
    volume.connect(master);
    load(file,small).then(clip => { buffer = clip; }).catch(() => console.warn('Cannot load '+file));
    function halt() {
      source?.stop();
      source?.disconnect();
      source = null;
    }
    return {
      get ready() { return !!buffer; },
      // Come in at full volume on an exact moment of the recording.
      cue(at, time) {
        halt();
        offset = at;
        volume.gain.cancelScheduledValues(time);
        volume.gain.setValueAtTime(1,time);
      },
      play(level, time, pace=.25) {
        if (level && buffer) {
          if (!source) {
            if (rewind && time-heard>rewind) offset = 0;
            source = ac.createBufferSource();
            source.buffer = buffer;
            source.loop = true;
            source.connect(volume);
            source.start(time,offset);
            started = time-offset;
          }
          heard = time;
        } else if (source && time-heard>2.5) {
          offset = (time-started)%buffer.duration;
          halt();
        }
        volume.gain.setTargetAtTime(level,time,level ? pace : .5);
      }
    };
  }

  async function prepare() {
    const [bank, engine, sun] = await Promise.all(['effects.mp3','cabin.mp3','sun.mp3'].map(name => load(name)));
    cabin = ambience(engine,12);
    solar = ambience(sun,6);
    effects = bank;
    glow = pad();
    journey = track('flight.m4a');
    battle = track('fight.m4a',4);
    // Keep the first interaction responsive even on a slow connection.
    load('wind.mp3').then(buffer => {
      wind = ambience(buffer,0);
    }).catch(() => console.warn('Wind unavailable. Continuing with flybys.'));
  }

  function fade(volume) {
    master.gain.cancelScheduledValues(ac.currentTime);
    master.gain.setTargetAtTime(volume,ac.currentTime,.012);
  }

  function stopVoices() {
    for (const voice of voices) voice.stop(ac.currentTime+.05);
    voices.clear();
    lastPlayed.clear();
  }

  function play(name, gain, rate=1, delay=0) {
    if (!api.on || voices.size>=10) return;
    const time = ac.currentTime + delay;
    // A fast scroll can expose several panels in a single frame.
    if (time - (lastPlayed.get(name) ?? -1) < .075) return;
    lastPlayed.set(name,time);
    if (name==='pass' || name==='blaster') {
      duckUntil = time + (name==='pass' ? .56 : .26);
      if (name==='pass') lastPass = time;
    }
    const [offset,length] = clips[name];
    const source = ac.createBufferSource();
    const level = ac.createGain();
    source.buffer = effects;
    source.playbackRate.value = rate;
    level.gain.value = gain;
    const end = time + length/rate;
    level.gain.setValueAtTime(gain,end-.025);
    level.gain.linearRampToValueAtTime(0,end);
    source.connect(level).connect(master);
    voices.add(source);
    source.onended = () => voices.delete(source);
    source.start(time,offset,length);
    source.stop(end);
  }

  function blaster(rate) {
    play('blaster',.6,rate);
    tone(1500*rate,.06,.17,0,'sawtooth',.16);
    // The second cannon, a hair behind the first.
    play('shot',.3,rate*1.12,.045);
  }

  // The finishing shot is lower and heavier.
  function cannon() {
    play('blaster',.8,.74);
    play('boom',.26,1.75);
    tone(980,.1,.34,0,'sawtooth',.09);
  }

  const attacks = [
    () => refract(),
    () => sting(),
    () => { play('lock',.64,.72); play('charge',.29,.79,.09); },
    () => swallow(),
    () => { play('pass',.65,1.2); play('snap',.42,1.5,.4); },
    () => express(),
    () => grab(),
    () => engulf()
  ];

  function tone(pitch, gain, length=.18, delay=0, type='triangle', slide=1) {
    if (!api.on || voices.size>=10) return;
    const time = ac.currentTime + delay, end = time + length;
    const source = ac.createOscillator();
    const level = ac.createGain();
    source.type = type;
    source.frequency.setValueAtTime(pitch,time);
    source.frequency.exponentialRampToValueAtTime(pitch*slide,end);
    level.gain.setValueAtTime(0,time);
    level.gain.linearRampToValueAtTime(gain,time+.008);
    level.gain.exponentialRampToValueAtTime(.0001,end);
    source.connect(level).connect(master);
    voices.add(source);
    source.onended = () => voices.delete(source);
    source.start(time);
    source.stop(end);
  }

  // A whip crack, then a buzz.
  function sting() {
    play('charge',.2,1.7);
    play('pass',.75,1.7,.2);
    play('snap',.4,.8,.42);
    play('blaster',.4,.6,.44);
    tone(96,.1,.55,.45,'sawtooth',.7);
    tone(143,.07,.5,.47,'square',.6);
  }

  // Tentacles lash and clamp, the eye scans, then a confident chime and a throw.
  function grab() {
    play('pass',.6,1.9);
    play('lock',.6,.7,.44);
    play('scan',.32,.8,.8);
    tone(740,.08,.1,1.3);
    tone(988,.08,.22,1.42);
    play('pass',.7,1.4,1.95);
  }

  // A wet lash, a plunge, then bubbles.
  function engulf() {
    play('pass',.6,1.5,.2);
    play('boom',.5,1.7,.45);
    tone(320,.2,.4,.45,'sine',.25);
    for (let i=0;i<4;i++) tone(230+i*47%130,.07,.1,.56+i*.1,'sine',2.1);
  }
  function boil() {
    play('thrust',.6,.7);
    for (let i=0;i<5;i++) tone(150+i*61%170,.09,.1,i*.075,'sine',2.4);
  }
  function curdle() {
    play('lock',.6,.5);
    tone(260,.14,.5,0,'sawtooth',.2);
  }
  // Two dull blows on rock. The third breaks it.
  function pound(i) {
    play('boom',.6+.15*i,1.3-.2*i);
    tone(120-18*i,.2,.22,0,'sine',.4);
    if (i>1) crackle();
  }
  function slurp() {
    play('pass',.55,.8);
    tone(90,.13,.7,0,'sawtooth',5);
  }
  function crackle() {
    for (let i=0;i<4;i++) play(i%2?'glass':'snap',.42,.6+.12*i,i*.09);
  }
  function scatter() {
    play('pass',.6,.7);
    play('thrust',.3,1.7,.1);
  }


  // Follow each bank with a short rush. The longer rising sweep signals a reversal.
  function gust(reverse) {
    play('pass',reverse ? .78 : .44,reverse ? 1.05 : 1.85);
    play('snap',.3,reverse ? .8 : 1.6,.06);
    if (reverse) tone(130,.13,.34,0,'triangle',5);
  }

  // White light, then one note for each colour.
  function refract() {
    play('charge',.3,1.3);
    play('glass',.34,.9,.42);
    [523,587,659,784,880,1047].forEach((pitch,i) => tone(pitch,.055,.5,.45+i*.05));
  }

  // One more colour escapes the prism, a step up the scale each time.
  const SCALE = [523,587,659,784,880,1047,1319];
  function leak(i) {
    play('glass',.2+.03*i,.8+.1*i);
    tone(SCALE[i],.09,.5);
    tone(SCALE[i]/4,.09,.2,0,'sawtooth',1.6);
  }

  // Buzzing mains hum with crackles on top.
  function fry() {
    play('blaster',.6,.55);
    play('boom',.4,1.5);
    tone(96,.13,.8,0,'sawtooth',.8);
    tone(151,.08,.78,.02,'square',.7);
    for (const at of [.16,.34,.52,.68]) play('snap',.3,.8+at,at);
  }
  // Each mouthful goes down lower than the last.
  function gulp(i) {
    tone(300-70*i,.2,.2,0,'sine',.35);
    play('boom',.35+.1*i,1.5-.2*i,.06);
    play('pass',.4,2);
  }
  function nova() {
    play('boom',1,.55);
    play('charge',.4,.7,.05);
    tone(42,.4,1.4,0,'sine',.6);
    [1047,1568,2093].forEach((pitch,i) => tone(pitch,.04,1,.12+i*.08,'sine'));
  }
  function label(i) {
    play('scan',.24,1.5+.15*i);
    tone(880+110*i,.08,.08,.05,'square');
    tone(1320+110*i,.06,.1,.13,'square');
  }
  function denied() { for (const at of [0,.13]) tone(196,.16,.11,at,'square'); }
  function unplug(i) {
    play('switch',.34,1.5-.08*i);
    tone(620-38*i,.07,.09,0,'sine',.5);
  }
  function dim() {
    play('glass',.5,1.2);
    tone(430,.12,.55,.05,'sawtooth',.12);
  }
  function splat() {
    play('boom',.5,1.8);
    tone(210,.2,.2,0,'sine',.45);
    tone(900,.05,.5,.22,'sine',.3);
  }
  function brakes() {
    for (const pitch of [1510,1730]) tone(pitch,.035,.42,0,'sawtooth',.72);
    play('thrust',.6,1.3);
  }
  function crunch(i) {
    play('boom',.42+.04*i,1.55-.1*i);
    play('glass',.22,.8+.13*i,.02);
    play('lock',.3,.55+.06*i);
  }
  function tink() { tone(2349,.09,.35,0,'sine'); }
  function whistle() { for (const pitch of [520,655]) tone(pitch,.07,.3,0,'sawtooth',2.6); }
  function boiler() {
    play('thrust',.9,.6);
    play('glass',.35,.6,.08);
  }
  function bounce(i) { tone(290-45*i,.16-.03*i,.13,0,'sine',.6); }
  function peck(i) {
    play('snap',.4,1.5+.18*i);
    tone(1250+190*i,.05,.07,0,'square',1.5);
  }
  function crease(i) {
    play('snap',.55,.9+.35*i);
    play('pass',.3,2.4+.3*i);
  }
  function scrunch(i) {
    [0,.025,.05].forEach((at,n) => play('snap',.4,.62+.2*n-.06*i,at));
    play('glass',.12,1.9,.01);
  }
  // A pop, then the freed birds chirping as they leave.
  function confetti() {
    play('snap',.8,.55);
    [0,.09,.2,.27,.4,.5].forEach((at,i) => tone(1500+260*(i%3),.045,.08,.18+at,'sine',1.6));
  }
  function freeze() {
    play('lock',.7,.5);
    tone(1760,.07,.5,0,'sine');
    hush();
  }
  // Ticks that speed up over a rising sweep.
  function rewind() {
    tone(140,.11,.6,0,'sawtooth',6);
    [0,.13,.24,.33,.41,.48,.54].forEach((at,i) => play('switch',.34,1+.12*i,at));
  }
  function pour() {
    play('thrust',.75,1.7);
    play('glass',.4,.75,.02);
  }
  // The long whistle of something heavy coming down.
  function plummet() {
    tone(1500,.09,1.05,.12,'sine',.12);
    play('thrust',.6,.8,.1);
    play('pass',.9,.75,.45);
  }

  // A rumble under the struggle, then a faster whoosh for each pass round the ring.
  function swallow() {
    play('thrust',.8,1.1);
    tone(165,.1,.95,0,'sawtooth',.6);
    [[.95,1.1],[1.4,1.5],[1.75,1.9]].forEach(([at,rate],i) => play('pass',.4+.08*i,rate,at));
    tone(420,.12,.6,1.62,'sine',.18);
  }
  function hush() { hushUntil = ac ? ac.currentTime+.3 : 0; }
  function spit() {
    play('boom',.9,.8);
    play('pass',.8,1.35,.08);
    tone(135,.32,.55,0,'sine',.3);
  }
  function implode() {
    play('charge',.4,1.35);
    tone(70,.2,.6,0,'sawtooth',5);
  }

  // A two-note horn that drops in pitch as the train goes by.
  function express() {
    for (const pitch of [311,370,466]) tone(pitch,.05,.75,0,'sawtooth',.8);
    play('thrust',.75,.62,.1);
    play('pass',1,.8,.5);
  }
  const typing = () => [0,.09,.2,.29].forEach((delay,i) => play('switch',.2,1.45+.12*(i%2),delay));
  const alert = () => { tone(880,.1,.11); tone(660,.1,.16,.12); };
  const coin = () => { tone(988,.09,.09); tone(1319,.1,.32,.08); };
  const blip = (pitch=740) => tone(pitch,.09,.12);
  const done = () => [523,659,784].forEach((pitch,i) => tone(pitch,.1,.42,i*.09));
  const paper = () => play('snap',.2,1.6);
  const latch = () => play('lock',.32,1.2);
  const scan = (rate=1.2) => play('scan',.17,rate);
  const power = (rate=1.3) => play('charge',.17,rate);

  // What is heard as each "How it works" animation passes these points, in steps.
  // The times match the movements in mission-scenes.js.
  const stories = [
    [[.28,typing],[.98,latch],[1.4,paper],[1.95,scan],[2.4,() => blip()],[3,power],[3.55,done]],
    [[.3,scan],[1.4,alert],[2.08,() => scan(.85)],[2.58,() => blip(988)],[3.12,paper],[3.7,latch],[3.74,done]],
    [[.24,() => [0,.13,.26].forEach(t => tone(880,.09,.1,t))],[1.48,latch],[2.38,() => play('boom',.2,1.9)],
      [3.1,paper],[3.6,() => blip(988)],[4.35,power],[4.68,done]],
    [[.36,coin],[.85,coin],[1.15,() => [0,.1,.2].forEach(t => play('switch',.19,1.1,t))],[2.3,scan],[2.95,paper],
      [3.3,() => tone(420,.08,.3,0,'sine',1.6)],[3.66,coin],[3.72,done]],
    [[.24,paper],[1.1,scan],[1.5,() => { blip(587); tone(784,.09,.12,.14); }],[2.1,latch],[2.45,power],[3.1,() => blip(988)],
      [3.7,paper],[4.1,() => scan(1.5)],[4.45,done]],
    [[.33,() => play('switch',.34,1.2)],[.48,() => tone(520,.09,.24,0,'sine',2)],[1.2,() => play('thrust',.17,.9)],[1.9,latch],
      [2.25,() => play('lock',.32,1.5)],[2.5,() => { blip(587); tone(880,.09,.16,.12); }],[3.15,power],[3.52,done]],
    [[.5,latch],[.95,() => play('snap',.24,1.3)],[1.12,scan],[1.62,() => play('lock',.32,.95)],[2.1,() => power(1.6)],
      [2.55,() => blip(988)],[3.05,() => scan(.9)],[3.6,paper],[3.7,done]],
    [[.24,() => [0,.12,.27].forEach((t,i) => tone(260+70*i,.11,.14,t,'sine',1.7))],[.85,scan],[1.27,() => play('snap',.24,1.3)],
      [1.42,() => play('glass',.15,1.35)],[1.64,() => scan(.7)],[1.95,() => [0,.1,.2].forEach((t,i) => tone(587+98*i,.09,.12,t))],
      [2.95,power],[3.35,paper],[3.65,done]]
  ];

  let fetched = false;
  const api = window.VMAudio = {
    // Fill the browser's cache so the orchestra is ready by the time the ship launches.
    prefetch() {
      if (fetched) return;
      fetched = true;
      for (const name of ['effects.mp3','cabin.mp3','sun.mp3','flight.m4a']) {
        fetch('assets/audio/'+name+'?v=3').then(response => response.arrayBuffer()).catch(() => {});
      }
    },

    get on() { return enabled && !starting && !!effects && !document.hidden && ac?.state==='running'; },
    get loading() { return starting; },
    get failed() { return failed; },

    async enable() {
      const id = ++request;
      enabled = starting = true;
      failed = false;
      try {
        if (!ac) build();
        // Resume inside the gesture, before awaiting any network work.
        const resume = ac.resume();
        if (!effects && !loading) loading = prepare().finally(()=>{ loading=null; });
        api.onchange?.();
        await Promise.all([resume,loading]);
        if (id!==request) return false;
        starting = false;
        fade(.78);
      } catch {
        if (id!==request) return false;
        failed = true;
        api.disable();
      }
      api.onchange?.();
      return api.on;
    },

    disable() {
      enabled = starting = false;
      request++;
      if (ac) {
        fade(0);
        stopVoices();
        setTimeout(()=>{ if (!enabled) ac.suspend().catch(()=>{}); },80);
      }
      api.onchange?.();
    },

    pause(hidden) {
      if (!ac || !enabled) return;
      if (hidden) {
        stopVoices();
        ac.suspend().catch(()=>{});
      } else {
        ac.resume().catch(()=>api.onchange?.());
      }
      api.onchange?.();
    },

    // adventure is how much of the orchestra to play, 0 to 1.
    flight(speed, slowmo, approach, reading, velocity, adventure, fighting, silent) {
      if (!api.on) return;
      if (silent) {
        const now = ac.currentTime;
        for (const bed of [cabin,solar,wind,score]) bed?.volume.setTargetAtTime(0,now,.04);
        glow(0,now);
        journey.play(0,now);
        battle.play(0,now);
        return;
      }
      const rush = Math.min(1,Math.abs(speed)/6)*(1-slowmo*.65);
      const mix = approach*Math.PI/2;
      const volume = reading ? .21 : .34+.23*rush;
      const time = ac.currentTime;
      cabin.volume.setTargetAtTime(volume*Math.cos(mix),time,.35);
      cabin.source.playbackRate.setTargetAtTime(.98+.36*rush,time,.24);
      solar.volume.setTargetAtTime(.36*Math.sin(mix)*(reading ? .65 : 1),time,.35);
      // Scroll speed excludes idle engine drift. Ease out the air after a flick.
      const air = reading ? 0 : Math.min(1,Math.abs(velocity)/2.2);
      if (wind) {
        const target = .98*Math.sqrt(air);
        wind.volume.setTargetAtTime(target,time,target>wind.volume.value ? .055 : .26);
        wind.source.playbackRate.setTargetAtTime(.77+.55*air,time,.11);
      }
      // Re-arm only after coasting so one long swipe doesn't fire a string of passes.
      if (air<.14) cruising = true;
      if (cruising && air>.47) {
        cruising = false;
        const gap = time-lastPass;
        if (gap>1.05) {
          const weight = Math.min(1,Math.abs(velocity)/3);
          const rate = (velocity<0 ? 1.46 : 1.23)-weight*.24;
          play('pass',(.68+.47*weight)*Math.min(1,gap/1.9),rate+.16*Math.random());
        }
      }
      const piece = fighting && battle.ready ? battle : journey;
      const orchestra = adventure>0 && piece.ready;
      // Carries the project menu, and the cockpit once the score has played out. Its chords clash with the orchestra.
      glow(orchestra ? 0 : reading ? .14 : score ? 0 : .1,time);
      for (const each of [journey,battle]) each.play(each===piece ? adventure*(each===battle ? .75 : 1)*(time<hushUntil ? .1 : time<duckUntil ? .75 : 1) : 0,time,time<hushUntil ? .04 : .25);
      if (score) {
        const duck = time<duckUntil;
        const level = orchestra ? 0 : reading ? .06 : duck ? .38 : .64-.09*air;
        score.volume.setTargetAtTime(level,time,duck ? .09 : .55);
      }
    },
    meter(bars,now) {
      if (now<nextMeter) return;
      nextMeter = now+75;
      analyser.getByteFrequencyData(spectrum);
      const bands = [0,2,6,48];
      bars.forEach((bar,i)=>{
        let peak=0;
        for(let k=bands[i];k<bands[i+1];k++) peak=Math.max(peak,spectrum[k]);
        bar.style.transform='scaleY('+(.18+.82*peak/255).toFixed(2)+')';
      });
    },

    click: () => play('switch',.38),
    radioOpen: () => play('lock',.47,1.25),
    radioClose: () => play('switch',.44,.74),
    odo: () => play('scan',.17,1.25),
    signal: () => play('scan',.26),
    pop: () => play('switch',.26,1.32),
    reload: () => play('lock',.57),
    shutter: () => play('snap',.32,1.28),
    whoosh: (strength=1) => {
      if (api.on && ac.currentTime-lastPass>.65) play('pass',.98*strength,1.16);
    },
    impact: () => play('boom',.82),
    reveal: () => play('charge',.23,1.25),
    boost: () => { play('thrust',.75,.82); play('boom',.3,.7,.06); tone(58,.25,.9,0,'sine',.6); },
    dive: () => { play('charge',.6,.5); play('thrust',.9,.6,.1); play('thrust',.7,.95,.7); tone(38,.5,2.2,0,'sine',1.9); },
    whiteout: () => { play('boom',1,.5); play('boom',.4,.8,.05); tone(31,.5,1.8,0,'sine',.5); },
    roll: () => { play('pass',.6,1.12); play('thrust',.3,1.2); },
    deploy: () => { play('lock',.6,.6); play('charge',.3,1.2,.12); },
    engage: () => { play('lock',.75,.8); play('charge',.4,.8,.08); },
    count: () => { tone(330,.16,.3); tone(660,.05,.2); },
    ignite: () => { play('charge',.5,.52); play('thrust',.5,.62,.25); play('boom',.55,.62,.12); play('boom',.22,.9,.42); tone(46,.4,2,0,'sine',1.9); },
    flyby: () => { play('pass',1.15,.86); play('thrust',.6,1.1); },
    // The orchestra's first big entrance is 22.3 seconds into the recording.
    drop() {
      if (!api.on) return;
      journey.cue(22.24,ac.currentTime);
      play('boom',.8,.7);
      tone(70,.42,1.1,0,'sine',.4);
    },
    fire: () => blaster(.94),
    shot: heavy => heavy ? cannon() : blaster(1.08+.1*Math.random()),
    hit: () => { play('glass',.36,1.2); play('snap',.34,.8); tone(190,.2,.16,0,'sine',.4); },
    explode: () => {
      play('boom',.85,.86);
      play('thrust',.42,.7,.05);
      play('glass',.24,.7,.12);
      tone(120,.3,.6,0,'sine',.3);
    },
    hurt: () => play('boom',.58,1.42),
    attack: boss => attacks[boss]?.(),
    boil, boiler, bounce, brakes, confetti, crackle, crease, crunch, curdle, denied, dim, engulf, express, freeze, fry, grab, gulp, gust, hush, implode, label, leak, nova, peck, plummet, pound, pour, refract, rewind, scatter, scrunch, slurp, spit, splat, sting, swallow, tink, unplug, whistle,
    clink: n => play('glass',.2+.03*n,1.5-.12*n),
    // A jump over several moments plays only the one it lands on. Rewinding just ticks between steps.
    story(mission, from, to) {
      if (to<from) {
        if (Math.floor(to)<Math.floor(from)) play('switch',.16,.9);
        return;
      }
      stories[mission].findLast(([at]) => from<at && at<=to)?.[1]();
    },
    dock: () => play('lock',.63,.7),
    flare: () => play('thrust',.54,1.18),
    plug: () => play('snap',.37,.85),
    chimes: () => play('glass',.28,.72),
    airlock: () => play('thrust',.55,.84)
  };
})();
