/* PocketSynth MK3 · original Web Audio instruments. All times are seconds. */
(() => {
  'use strict';
  const PS = window.PS = window.PS || {};
  const clamp = (x, min, max) => Math.min(max, Math.max(min, Number.isFinite(+x) ? +x : min));
  const hz = n => 440 * 2 ** ((n - 69) / 12);
  const defaults = {
    family:'Fläche', wave:'sawtooth', wave2:'sawtooth', mix2:.34, detune:6, sub:0, noise:0,
    attack:.8, decay:1, sustain:.7, release:2, cutoff:2850, resonance:.78, filterOn:true,
    filterAttack:.64,filterDecay:1.25,filterSustain:.48,filterRelease:.94,filterDepth:.42,
    vibrato:4.5, lfoRate:3.1, lfoTarget:'pitch', vibratoOn:true,
    bassOn:true, bassLevel:.62, tremolo:.68, tremoloOn:true, glide:.46, glideOn:true,
    chorus:.14, delay:0, reverb:.16, flanger:0, drive:.06,
    chorusOn:true, delayOn:true, reverbOn:true, flangerOn:true, driveOn:true,
    volume:.78, width:.57, fm:0, fmRatio:2, fmDecay:.46, pulseWidth:.32,
    mode:'synth', sample:null, sampleStart:0, sampleEnd:1, sampleRoot:60, sampleFade:.012,
    mono:false
  };
  PS.presets = [{...defaults,id:'welle',name:'Welle'}];
  PS.hz = hz;
  const gain = (c,v=1) => {const n=c.createGain(); n.gain.value=v;return n};
  const filter = (c,type,f,q=.7) => {const n=c.createBiquadFilter();n.type=type;n.frequency.value=f;n.Q.value=q;return n};
  function shape(c,fn) {
    const n=c.createWaveShaper(), table=new Float32Array(4097);
    for(let i=0;i<table.length;i++) table[i]=fn(2*i/(table.length-1)-1);
    n.curve=table;return n;
  }
  function random(seed) {
    return () => {seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  }
  PS.seeded = random;
  function smooth(param,v,t,d=.018) {param.setTargetAtTime(v,t,Math.max(d/3,.001))}
  function hold(param,t,value) {
    if(typeof param.cancelAndHoldAtTime==='function') {param.cancelAndHoldAtTime(t);param.setValueAtTime(value,t)}
    else {param.cancelScheduledValues(t);param.setValueAtTime(value,t)}
  }
  function feed(source,destinations) {for(const d of destinations)source.connect(d)}
  const clocks=new WeakMap(),sampleBanks=new WeakMap(),roomImpulses=new WeakMap();
  function pulseClock(c) {
    if(clocks.has(c))return clocks.get(c);
    const bus=gain(c,1),real=new Float32Array([0,1]),imag=new Float32Array(2);
    const wave=c.createPeriodicWave(real,imag);
    const clock={bus,refs:0,osc:null,amp:null,wave,reset(f,t){
      const o=c.createOscillator(),a=gain(c,1);o.setPeriodicWave(wave);o.frequency.setValueAtTime(f,t);o.connect(a);a.connect(bus);o.start(t);
      if(this.osc){const old=this.osc,prev=this.amp;prev.gain.setTargetAtTime(0,t,.002);
        a.gain.setValueAtTime(0,t);a.gain.setTargetAtTime(1,t,.002);old.stop(t+.02);
        old.onended=()=>{old.disconnect();prev.disconnect()};
      }
      this.amp=a;this.osc=o;
    }};
    clock.reset(140/15,0);clocks.set(c,clock);return clock;
  }
  class Engine {
    constructor(ctx,destination=ctx.destination) {
      this.ctx=ctx;this.active=new Map();this.sounding=new Set();this.shots=new Set();
      this.bpm=140;this.noiseSeed=713;this.waveCache=new Map();this.masterLevel=.82;
      if(!sampleBanks.has(ctx))sampleBanks.set(ctx,new Map());
      this.sampleCache=sampleBanks.get(ctx);
      this.mix=gain(ctx,1);this.master=gain(ctx,this.masterLevel);this.analyser=ctx.createAnalyser();
      this.analyser.fftSize=1024;this.limiter=shape(ctx,x=>.94*Math.tanh(1.65*x));this.mix.connect(this.master);
      this.master.connect(this.limiter);this.limiter.connect(this.analyser);this.analyser.connect(destination);
      this.noiseBuf=this.makeNoise(1.54);this.pulse=pulseClock(ctx);this.pulse.refs++;this.tremClock=this.pulse.bus;
      this.fx=this.makeFX();
    }
    makeNoise(seconds) {
      const buf=this.ctx.createBuffer(1,Math.ceil(this.ctx.sampleRate*seconds),this.ctx.sampleRate);
      const data=buf.getChannelData(0),rand=random(this.noiseSeed++);
      for(let i=0;i<data.length;i++)data[i]=rand()*2-1;
      return buf;
    }
    makeFX() {
      const c=this.ctx,returns=gain(c,1);returns.connect(this.mix);
      const delay=c.createDelay(2),fb=gain(c,.31),damp=filter(c,'lowpass',3100);
      delay.delayTime.value=45/this.bpm;delay.connect(damp);damp.connect(fb);fb.connect(delay);damp.connect(returns);
      const rv=c.createConvolver();
      if(!roomImpulses.has(c)){
        const len=Math.ceil(1.85*c.sampleRate),imp=c.createBuffer(2,len,c.sampleRate),rand=random(775);
        for(let ch=0;ch<2;ch++) {
          const d=imp.getChannelData(ch);let last=0;
          for(let i=0;i<len;i++){last=.58*last+.42*(rand()*2-1);d[i]=i<c.sampleRate*.017?0:last*Math.exp(-6.5*i/len)}
        }
        roomImpulses.set(c,imp);
      }
      rv.buffer=roomImpulses.get(c);rv.connect(returns);
      const oscs=[],nodes=[returns,delay,fb,damp,rv];
      const modDelay=(base,depth,rate,feedback) => {
        const input=gain(c,.72);
        nodes.push(input);
        for(let side=0;side<2;side++) {
          const dl=c.createDelay(.1),lfo=c.createOscillator(),amt=gain(c,depth);
          const pan=c.createStereoPanner();pan.pan.value=side?.82:-.82;
          dl.delayTime.value=base*(side?1:.86);lfo.frequency.value=rate*(side?1.13:1);
          lfo.connect(amt);amt.connect(dl.delayTime);input.connect(dl);dl.connect(pan);pan.connect(returns);
          nodes.push(dl,lfo,amt,pan);
          if(feedback){const loop=gain(c,feedback);dl.connect(loop);loop.connect(dl);nodes.push(loop)}
          lfo.start();oscs.push(lfo);
        }
        return input;
      };
      return {delay,rv,chorus:modDelay(.021,.0041,.82,0),flanger:modDelay(.0034,.0025,.21,.53),returns,oscs,nodes};
    }
    setTempo(bpm,t=this.ctx.currentTime) {
      this.bpm=clamp(bpm,30,300);this.pulse.osc.frequency.setValueAtTime(this.bpm/15,t);
      smooth(this.fx.delay.delayTime,45/this.bpm,t,.04);
    }
    syncClock(t=this.ctx.currentTime,bpm=this.bpm) { this.pulse.reset(clamp(bpm,30,300)/15,Math.max(this.ctx.currentTime,t)) }
    masterVolume(v,t=this.ctx.currentTime) {this.masterLevel=clamp(v,0,1);smooth(this.master.gain,this.masterLevel,t)}
    waveform(osc,type,width=.32) {
      if(type==='pulse'||type==='square') {
        const w=Math.round(clamp(type==='square'?.5:width,.08,.92)*100)/100;
        if(!this.waveCache.has(w)) {
          const a=new Float32Array(129),b=new Float32Array(129);
          for(let k=1;k<a.length;k++){a[k]=2*Math.sin(2*Math.PI*k*w)/(Math.PI*k);b[k]=2*(1-Math.cos(2*Math.PI*k*w))/(Math.PI*k)}
          this.waveCache.set(w,this.ctx.createPeriodicWave(a,b));
        }
        osc.setPeriodicWave(this.waveCache.get(w));
      }else osc.type=['sine','triangle','sawtooth'].includes(type)?type:'sawtooth';
    }
    group(p,v,t) {
      const c=this.ctx,g={p:{...defaults,...p},voices:[],bass:null,nodes:[],sources:[],start:t,offAt:Infinity,velocity:v};
      const P=g.p;
      g.input=gain(c,1);g.flt=filter(c,'lowpass',this.filterHz(P),clamp(P.resonance,.12,18));
      g.input.connect(g.flt);g.amp=gain(c,clamp(P.volume,0,1)*v*.42);
      g.trem=gain(c,1);g.tremDepth=gain(c,0);this.tremClock.connect(g.tremDepth);
      g.tremDepth.connect(g.trem.gain);this.setTrem(g,t);
      g.dry=gain(c,1);g.wet=gain(c,0);g.dist=shape(c,x=>Math.tanh(2.4*x)/1.8);
      g.flt.connect(g.dry);g.flt.connect(g.dist);g.dist.connect(g.wet);g.dry.connect(g.trem);
      g.wet.connect(g.trem);g.trem.connect(g.amp);g.amp.connect(this.mix);
      g.send={};for(const [key,input] of [['reverb',this.fx.rv],['delay',this.fx.delay],['chorus',this.fx.chorus],['flanger',this.fx.flanger]]) {
        const send=gain(c,P[key+'On']===false?0:clamp(P[key],0,1));g.send[key]=send;g.amp.connect(send);send.connect(input);
      }
      this.setDrive(g,t);
      g.lfo=c.createOscillator();g.lfo.frequency.value=clamp(P.lfoRate,.05,30);g.vib=gain(c,0);g.lfo.connect(g.vib);g.lfo.start(t);g.sources.push(g.lfo);
      g.filterLfo=gain(c,0);g.lfo.connect(g.filterLfo);g.filterLfo.connect(g.flt.detune);
      g.ampLfo=gain(c,0);g.lfo.connect(g.ampLfo);g.ampLfo.connect(g.trem.gain);this.setLFO(g,t);
      g.nodes.push(g.input,g.flt,g.amp,g.trem,g.dry,g.wet,g.dist,g.tremDepth,g.vib,g.filterLfo,g.ampLfo,...Object.values(g.send));
      this.filterEnv(g,t);
      if(P.mode==='vocoder')this.vocoder(g,t);
      this.sounding.add(g);return g;
    }
    filterHz(p){return p.filterOn===false?this.ctx.sampleRate*.47:clamp(p.cutoff,45,this.ctx.sampleRate*.44)}
    filterEnv(g,t) {
      const p=g.p,k=p.filterOn===false?0:clamp(p.filterDepth,-2,4)*1200, a=clamp(p.filterAttack,.001,8),d=clamp(p.filterDecay,.002,10);
      g.flt.detune.setValueAtTime(0,t);g.flt.detune.linearRampToValueAtTime(k,t+a);
      g.flt.detune.linearRampToValueAtTime(k*clamp(p.filterSustain,0,1),t+a+d);
    }
    setLFO(g,t) {
      const p=g.p,v=clamp((p.vibratoOn?clamp(p.vibrato,0,100):0)+clamp(p.mod||0,0,1)*70,0,140);
      smooth(g.vib.gain,p.lfoTarget==='pitch'?v:0,t);smooth(g.filterLfo.gain,p.lfoTarget==='filter'?v*12:0,t);
      smooth(g.ampLfo.gain,p.lfoTarget==='amp'?v*.004:0,t);
    }
    setTrem(g,t){const d=g.p.tremoloOn===false?0:clamp(g.p.tremolo,0,1);smooth(g.trem.gain,1-d*.47,t);smooth(g.tremDepth.gain,d*.47,t)}
    setDrive(g,t){const d=g.p.driveOn===false?0:clamp(g.p.drive,0,1);smooth(g.dry.gain,1-d,t);smooth(g.wet.gain,d,t)}
    voice(g,note,t,which,bass=false) {
      const c=this.ctx,p=g.p,env=gain(c,0),pan=c.createStereoPanner();
      const v={note,t,env,pan,sources:[],pitch:[],bass,offAt:Infinity,nodes:[env,pan]};
      pan.pan.value=bass?0:([-.66,.42,-.22,.72,0][which%5]*p.width);
      env.connect(pan);
      if(bass) {
        v.bassLP=filter(c,'lowpass',490,.6);pan.connect(v.bassLP);v.bassLP.connect(g.amp);v.nodes.push(v.bassLP);
      }else pan.connect(g.carrier||g.input);
      const addOsc=(wave,level,ratio,cent) => {
        if(level<=0)return null;
        const osc=c.createOscillator(),levelNode=gain(c,level);this.waveform(osc,wave,p.pulseWidth);
        osc.frequency.setValueAtTime(hz(note)*ratio,t);osc.detune.value=cent;
        if(!bass)g.vib.connect(osc.detune);
        osc.connect(levelNode);levelNode.connect(env);osc.start(t);v.sources.push(osc);v.nodes.push(levelNode);
        v.pitch.push({param:osc.frequency,ratio,type:'hz',osc,cent});return osc;
      };
      v.scale=bass?clamp(p.bassLevel,0,1)*.92:.48;
      if(bass){addOsc('sine',.87,1,0);addOsc('sawtooth',.23,1,0)}
      else if(p.mode==='sample' && p.sample) {
        const sample=this.sampleSource(p,note,t,env,false);if(sample){v.sources.push(sample.src);v.nodes.push(sample.fade);v.pitch.push({param:sample.src.playbackRate,ratio:1,type:'sample',root:p.sampleRoot,osc:sample.src,cent:0});g.vib.connect(sample.src.detune)}
      } else {
        const mix=clamp(p.mix2,0,1);const main=addOsc(p.wave,1-mix*.56,1,-p.detune*.48);
        addOsc(p.wave2,mix*.7,1,p.detune*.52);addOsc('sine',p.sub*.66,.5,0);
        if(main && p.fm>.002) {
          const mod=c.createOscillator(),amt=gain(c,0);
          const ratio=clamp(p.fmRatio,.25,12);mod.frequency.setValueAtTime(hz(note)*ratio,t);
          amt.gain.setValueAtTime(hz(note)*p.fm,t);amt.gain.exponentialRampToValueAtTime(Math.max(.01,hz(note)*p.fm*.045),t+clamp(p.fmDecay,.015,8));
          mod.connect(amt);amt.connect(main.frequency);mod.start(t);v.sources.push(mod);v.nodes.push(amt);
          v.pitch.push({param:mod.frequency,ratio,type:'hz',osc:mod,cent:0});
        }
        if(p.noise>.001) {
          const noise=c.createBufferSource(),amt=gain(c,p.noise*.63);noise.buffer=this.noiseBuf;noise.loop=true;
          noise.connect(amt);amt.connect(env);noise.start(t,((note*17+which*13)%101)/101);v.sources.push(noise);v.nodes.push(amt);
        }
      }
      const a=bass?Math.min(.10,p.attack):p.attack,d=bass?.44:p.decay,s=bass?.83:p.sustain;
      const A=clamp(a,.004,12),D=clamp(d,.004,15);
      env.gain.setValueAtTime(0,t);env.gain.linearRampToValueAtTime(v.scale,t+A);env.gain.linearRampToValueAtTime(v.scale*s,t+A+D);
      v.a=A;v.d=D;v.s=s;return v;
    }
    on(id,notes,bass,preset,velocity=.8,t=this.ctx.currentTime,opts={}) {
      t=Math.max(this.ctx.currentTime,t);this.off(id,t);const p={...defaults,...preset};
      if(p.mode==='sample'&&!p.sample?.data)throw Error('Dem Klang „'+(p.name||'Sample')+'“ fehlt die Aufnahme. Im Klanglabor eine WAV-Datei laden oder das vollständige Projekt öffnen.');
      const g=this.group(p,clamp(velocity,0,1),t);
      if(opts.bus){g.amp.disconnect(this.mix);g.amp.connect(opts.bus)}
      const ns=p.mono&&notes.length?[notes[0]]:notes.slice();const gap=clamp(Math.abs(opts.strum||0),0,.3);
      g.voices=ns.map((n,i)=>this.voice(g,n,t+gap*((opts.strum||0)<0?ns.length-i-1:i),i));
      if(bass!=null && p.bassOn)g.bass=this.voice(g,bass,t,0,true);
      g.notes=notes.slice();g.bassNote=bass;this.active.set(id,g);return g;
    }
    voiceLevel(v,t) {
      const dt=t-v.t;return v.scale*(dt<=0?0:dt<v.a?dt/v.a:dt<v.a+v.d?1-(1-v.s)*(dt-v.a)/v.d:v.s);
    }
    releaseVoice(v,t,d) {
      if(!v || v.offAt<=t)return;
      const level=this.voiceLevel(v,t);const end=t+Math.max(.006,d);
      hold(v.env.gain,t,level);v.env.gain.linearRampToValueAtTime(0,end);
      for(const src of v.sources){try{src.stop(Math.max(v.t+.001,end+.008))}catch{}}
      v.offAt=t;return end;
    }
    off(id,t=this.ctx.currentTime) {
      const g=this.active.get(id);if(!g)return;
      t=Math.max(t,this.ctx.currentTime);this.active.delete(id);g.offAt=t;
      const r=clamp(g.p.release,.008,12);
      for(const v of g.voices)this.releaseVoice(v,t,r);this.releaseVoice(g.bass,t,Math.min(.65,r));
      const fa=clamp(g.p.filterAttack,.001,8),fd=clamp(g.p.filterDecay,.002,10),elapsed=t-g.start;
      const level=g.p.filterOn===false?0:clamp(g.p.filterDepth,-2,4)*1200*(elapsed<fa?elapsed/fa:elapsed<fa+fd?1-(1-g.p.filterSustain)*(elapsed-fa)/fd:g.p.filterSustain);
      hold(g.flt.detune,t,level);g.flt.detune.linearRampToValueAtTime(0,t+clamp(g.p.filterRelease,.008,12));
      const end=t+r+.04;for(const src of g.sources){try{src.stop(end)}catch{}}
      g.lfo.onended=()=>this.cleanup(g);
      // A scheduled strum may be released before its delayed oscillator starts.
      for(const v of g.voices){if(v.t>t){v.env.gain.cancelScheduledValues(t);v.env.gain.setValueAtTime(0,t)}}
    }
    cleanup(g) {
      this.sounding.delete(g);try{this.tremClock.disconnect(g.tremDepth)}catch{}
      for(const n of [...g.nodes,...g.sources]){try{n.disconnect()}catch{}}
      for(const v of [...g.voices,g.bass].filter(Boolean))for(const n of [...v.sources,...v.nodes]){try{n.disconnect()}catch{}}
      if(g.external)try{g.external.disconnect(g.modInput)}catch{}
    }
    tune(g,v,n,t) {
      const d=g.p.glideOn?clamp(g.p.glide,0,4):0;
      const start=Math.max(v.t,t);
      const from=v.slide && start<v.slide.end ? v.slide.from+(v.note-v.slide.from)*clamp((start-v.slide.start)/(v.slide.end-v.slide.start),0,1) : v.note;
      v.slide={start,from,end:start+Math.max(.004,d)};
      for(const pc of v.pitch){
        const freq=x=>pc.type==='sample'?2**((x-pc.root)/12):hz(x)*pc.ratio;
        hold(pc.param,start,freq(from));pc.param.exponentialRampToValueAtTime(Math.max(.0001,freq(n)),start+Math.max(.004,d));
      }
      v.note=n;
    }
    update(id,notes,bass,t=this.ctx.currentTime,velocity=null) {
      const g=this.active.get(id);if(!g)return;
      t=Math.max(this.ctx.currentTime,t);const ns=g.p.mono?notes.slice(0,1):notes.slice();
      if(velocity!=null && velocity!==g.velocity){
        g.velocity=clamp(velocity,0,1);smooth(g.amp.gain,clamp(g.p.volume,0,1)*g.velocity*.42,t);
      }
      for(let i=0;i<ns.length;i++){if(g.voices[i])this.tune(g,g.voices[i],ns[i],t);else g.voices.push(this.voice(g,ns[i],t,i))}
      while(g.voices.length>ns.length){const v=g.voices.pop();this.releaseVoice(v,t,.10);g.nodes.push(...v.nodes,...v.sources)}
      if(g.bass && (bass==null||!g.p.bassOn)){this.releaseVoice(g.bass,t,.12);g.nodes.push(...g.bass.nodes,...g.bass.sources);g.bass=null}
      if(bass!=null && g.p.bassOn){if(g.bass)this.tune(g,g.bass,bass,t);else g.bass=this.voice(g,bass,t,0,true)}
      g.notes=notes.slice();g.bassNote=bass;
    }
    param(id,key,value,t=this.ctx.currentTime) {
      const g=this.active.get(id);if(!g)return;t=Math.max(this.ctx.currentTime,t);
      const p=g.p;p[key]=value;
      if(key==='velocity')g.velocity=clamp(value,0,1);
      if(key==='velocity'||key==='volume')smooth(g.amp.gain,clamp(p.volume,0,1)*g.velocity*.42,t);
      if(key==='cutoff'||key==='filterOn')smooth(g.flt.frequency,this.filterHz(p),t);
      if(key==='resonance')smooth(g.flt.Q,clamp(value,.12,18),t);
      if(key==='vibrato'||key==='vibratoOn'||key==='lfoTarget'||key==='mod') {
        this.setLFO(g,t);
      }
      if(key==='lfoRate')smooth(g.lfo.frequency,clamp(value,.05,30),t);
      if(key.startsWith('tremolo'))this.setTrem(g,t);
      if(key.startsWith('drive'))this.setDrive(g,t);
      for(const [k,s] of Object.entries(g.send)){if(key===k||key===k+'On')smooth(s.gain,p[k+'On']===false?0:clamp(p[k],0,1),t)}
      if(key==='bassOn')this.update(id,g.notes,g.bassNote,t);
      if(key==='bend')for(const v of g.voices)for(const pc of v.pitch)if(pc.osc)smooth(pc.osc.detune,pc.cent+100*clamp(value,-24,24),t);
    }
    panic(t=this.ctx.currentTime) {
      t=Math.max(t,this.ctx.currentTime);
      if(this.monitorGain){this.monitorGain.gain.cancelScheduledValues(t);this.monitorGain.gain.setValueAtTime(0,t)}
      for(const g of [...this.sounding]) {
        g.amp.gain.cancelScheduledValues(t);g.amp.gain.setTargetAtTime(0,t,.002);
        for(const v of [...g.voices,g.bass].filter(Boolean))for(const s of v.sources){try{s.stop(t+.014)}catch{}}
        for(const s of g.sources){try{s.stop(t+.016)}catch{}}g.lfo.onended=()=>this.cleanup(g);
      }
      for(const s of this.shots){try{s.stop(t+.008)}catch{}}
      this.active.clear();
      const old=this.fx;old.returns.gain.setTargetAtTime(0,t,.002);
      old.oscs.at(-1).onended=()=>{for(const n of old.nodes)n.disconnect()};
      for(const l of old.oscs)l.stop(t+.02);
      if(!this.disposed)this.fx=this.makeFX();
    }
    dispose() {
      if(this.disposed)return;this.disposed=true;this.panic();
      if(--this.pulse.refs===0){this.pulse.osc.stop();this.pulse.bus.disconnect();clocks.delete(this.ctx)}
      this.mix.disconnect();this.fx.returns.disconnect();this.master.disconnect();this.limiter.disconnect();
      this.analyser.disconnect();this.mic=null;
    }
  }
  PS.Engine=Engine;
  PS.basePreset=defaults;
})();

(() => {
  'use strict';
  const PS=window.PS, E=PS.Engine.prototype, base=PS.basePreset;
  const clip=(x,l,h)=>Math.max(l,Math.min(h,Number(x)||0));
  const unit=(c,val)=>{const a=c.createGain();a.gain.value=val;return a};
  const plain={bassOn:false, glideOn:false, tremolo:0, vibrato:2.4, volume:.86, drive:.025};
  const families=[
    ['Tasten','Filzklavier',{...plain,wave:'sine',wave2:'triangle',mix2:.12,attack:.009,decay:1.75,sustain:.17,release:.58,detune:2,fm:1.65,fmRatio:1,fmDecay:.48,cutoff:6500,chorus:.16,reverb:.14,filterDepth:.25}],
    ['Metall','Glasregen',{...plain,wave:'sine',wave2:'sine',mix2:.12,fm:2.8,fmRatio:3.52,fmDecay:1.18,attack:.004,decay:2.8,sustain:.035,release:1.54,cutoff:9600,detune:3,reverb:.39,delay:.1,chorus:.06}],
    ['Streicher','Seidenbogen',{...plain,wave:'sawtooth',wave2:'sawtooth',mix2:.86,detune:15,attack:.73,decay:.84,sustain:.86,release:1.72,cutoff:2100,filterDepth:1.22,filterAttack:1.55,chorus:.38,reverb:.29,vibrato:7,lfoRate:4.7,width:.94}],
    ['Zupf','Holzfaden',{...plain,wave:'triangle',wave2:'pulse',mix2:.36,pulseWidth:.21,attack:.005,decay:.46,sustain:.035,release:.2,cutoff:1150,filterDepth:2.35,filterAttack:.003,filterDecay:.19,filterSustain:.05,chorus:.06,reverb:.12,detune:2,fm:.27}],
    ['Bass','Bernsteinbass',{...plain,wave:'sawtooth',wave2:'triangle',mix2:.64,sub:.55,mono:true,attack:.012,decay:.26,sustain:.77,release:.15,cutoff:430,resonance:2.1,filterDepth:1.66,filterAttack:.014,filterDecay:.31,filterSustain:.12,glide:.24,glideOn:true,vibrato:0,chorus:0,reverb:.025,drive:.19}],
    ['Lead','Leuchtspur',{...plain,wave:'pulse',wave2:'sawtooth',mix2:.42,pulseWidth:.37,attack:.026,decay:.31,sustain:.74,release:.31,cutoff:3600,resonance:1.6,glide:.09,glideOn:true,detune:5,vibrato:9,lfoRate:5.2,delay:.23,chorus:.1,reverb:.09}],
    ['Fläche','Atemlicht',{...plain,wave:'sine',wave2:'triangle',mix2:.34,noise:.40,attack:1.5,decay:1.6,sustain:.77,release:2.9,cutoff:1350,filterDepth:1.34,filterAttack:2.7,lfoTarget:'filter',vibrato:10,lfoRate:.31,chorus:.31,reverb:.38,detune:9}],
    ['Blech','Kupferwerk',{...plain,wave:'sawtooth',wave2:'pulse',mix2:.56,pulseWidth:.46,attack:.12,decay:.56,sustain:.72,release:.28,cutoff:1050,resonance:1.5,filterDepth:1.95,filterAttack:.14,filterDecay:.65,filterSustain:.45,detune:8,drive:.14,chorus:.12,reverb:.13}],
    ['Orgel','Röhrenwerk',{...plain,wave:'sine',wave2:'pulse',mix2:.54,pulseWidth:.48,sub:.19,attack:.013,decay:.08,sustain:.93,release:.08,cutoff:2750,filterDepth:0,detune:1.3,drive:.23,chorus:.30,reverb:.1,lfoTarget:'amp',vibrato:12,lfoRate:5.5}],
    ['Chor','Vokalnebel',{...plain,wave:'triangle',wave2:'pulse',mix2:.70,pulseWidth:.28,noise:.15,attack:.69,decay:.94,sustain:.71,release:1.95,cutoff:1030,resonance:4.8,filterDepth:1.04,filterAttack:.69,filterSustain:.32,detune:14,chorus:.36,reverb:.36,vibrato:5,lfoRate:4.4}],
    ['Impulse','Neonimpuls',{...plain,wave:'sawtooth',wave2:'pulse',mix2:.37,pulseWidth:.15,attack:.006,decay:.27,sustain:.21,release:.16,cutoff:920,resonance:4.2,filterDepth:2.85,filterAttack:.009,filterDecay:.28,filterSustain:.04,delay:.17,drive:.21,chorus:.065}]
  ];
  const variations=[
    [['Kassettenpiano',{cutoff:1950,fm:.82,detune:8,chorus:.34}],['Morgentau',{fmRatio:2,fm:2.65,fmDecay:.19,release:.93}],['Samtmechanik',{fm:.52,mix2:.43,attack:.025,cutoff:1920}],['Nachtzug',{tremolo:.49,delay:.21,fm:1.12,decay:2.6}]],
    [['Porzellan',{fmRatio:2.71,fm:1.64,decay:1.38,release:.9}],['Sternstaub',{fmRatio:5.43,fm:3.2,delay:.26,release:2.5}],['Bronzerand',{fmRatio:1.43,fm:3.12,cutoff:3950,decay:3.6}],['Spieluhr',{fmRatio:4,fm:1.4,decay:1.1,release:.46,reverb:.17}]],
    [['Quartett',{detune:6.5,chorus:.16,attack:.21,release:.69}],['Schwebewerk',{detune:23,attack:1.7,reverb:.43,lfoRate:2.3}],['Kammerlicht',{wave2:'triangle',mix2:.64,filterDepth:.6,cutoff:1670}],['Eisbogen',{noise:.20,cutoff:3800,vibrato:9,chorus:.43}]],
    [['Nylonfunken',{wave:'sine',fm:.74,mix2:.15,decay:.72,cutoff:2500}],['Drahtseil',{wave:'sawtooth',pulseWidth:.14,filterDepth:3.2,decay:.31}],['Marimbaholz',{wave2:'sine',fm:.85,fmRatio:3,fmDecay:.10,cutoff:3400}],['Kieselwurf',{release:.11,decay:.22,delay:.27,detune:9}]],
    [['Gummiband',{wave:'pulse',pulseWidth:.38,filterDepth:2.5,glide:.36}],['Kellerstrom',{wave:'sine',fm:1.8,fmRatio:2,fmDecay:.29,sub:.75}],['Säurelinie',{cutoff:640,resonance:6.8,filterDepth:2.6,sub:.13}],['Stadtfundament',{wave:'triangle',sub:.78,drive:.4,glide:.07}]],
    [['Leuchtröhre',{wave:'sawtooth',cutoff:5100,detune:12,glide:.16}],['Zinnpfeife',{wave:'sine',wave2:'triangle',fm:.44,vibrato:16,release:.54}],['Infrarot',{wave2:'sine',pulseWidth:.19,cutoff:1700,drive:.42}],['Laserkante',{fm:1.1,fmRatio:2.5,attack:.005,flanger:.33}]],
    [['Dunstkreis',{cutoff:650,noise:.66,attack:2.2,release:3.6}],['Polarlicht',{wave2:'sawtooth',detune:19,delay:.21,cutoff:2800}],['Stillwasser',{noise:.06,sub:.22,lfoRate:.13,chorus:.41}],['Staubarchiv',{wave:'triangle',filterDepth:2.2,resonance:3.1,release:2.2}]],
    [['Messingstoß',{attack:.035,filterAttack:.045,decay:.31,release:.13}],['Alpenhorn',{wave:'triangle',sub:.36,cutoff:760,attack:.27}],['Fanfare',{cutoff:2130,detune:14,drive:.22,chorus:.25}],['Dämpfer',{pulseWidth:.22,resonance:3.7,filterDepth:.72,cutoff:1450}]],
    [['Drehbühne',{chorus:.51,lfoRate:7.3,vibrato:23,drive:.31}],['Kapelle',{attack:.041,release:.64,reverb:.43,wave2:'triangle'}],['Transistor',{wave:'triangle',pulseWidth:.18,cutoff:4100,sub:.04}],['Zugriegel',{mix2:.26,fm:.39,fmRatio:3,sub:.43,cutoff:3300}]],
    [['Fernchor',{cutoff:710,resonance:5.8,attack:1.52,release:3.3}],['Vokalschnitt',{attack:.072,filterAttack:.16,release:.4,cutoff:1350}],['Hauchchor',{noise:.42,wave:'sine',cutoff:1560,resonance:3.3}],['Oberlicht',{wave2:'sawtooth',filterDepth:1.66,chorus:.46,delay:.15}]],
    [['Rasterpunkt',{wave:'pulse',pulseWidth:.11,decay:.14,tremolo:.59}],['Satellit',{flanger:.38,cutoff:1600,detune:15,release:.41}],['Chromblitz',{fm:1.7,fmRatio:3,delay:.33,decay:.19}],['Gegenlicht',{wave:'triangle',resonance:6.2,sustain:.53,filterDepth:3.1}]]
  ];
  const slug=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss');
  for(const [family,name,p] of families)PS.presets.push({...base,...p,id:slug(name),name,family});
  families.forEach(([family,name,p],i)=>{for(const [v,settings] of variations[i])PS.presets.push({...base,...p,...settings,id:slug(v),name:v,family})});
  PS.compareWelle=stage=>{
    const p={...PS.presets[0]};stage=clip(stage,0,3);
    if(stage===3)return p;
    return {...p,id:'welle-vergleich-'+stage,name:['Säge · trocken','Säge + Bass','Säge + Puls'][stage],
      bassOn:stage>0,tremoloOn:stage>1,glideOn:false,vibratoOn:false,chorus:0,reverb:0,drive:0,volume:[1,.72,.81][stage]};
  };
  PS.packSample=(buffer,name)=>{
    const data=new Uint8Array(buffer.length*2),view=new DataView(data.buffer);
    const channels=Array.from({length:buffer.numberOfChannels},(_,ch)=>buffer.getChannelData(ch));
    for(let i=0;i<buffer.length;i++){
      let v=0;for(const channel of channels)v+=channel[i];
      view.setInt16(i*2,Math.round(32767*clip(v/buffer.numberOfChannels,-1,1)),true);
    }
    let bin='';for(let i=0;i<data.length;i+=16384)bin+=String.fromCharCode(...data.subarray(i,i+16384));
    return {name:name||'Sample',rate:buffer.sampleRate,data:btoa(bin)};
  };
  PS.validateSamplePatch=p=>{
    if(!p||typeof p!=='object')return;
    if((p.mode==='sample'||(p.mode==='vocoder'&&p.vocoderSource!=='mic'))&&!p.sample?.data)
      throw Error('Dem Klang „'+(p.name||'Sample')+'“ fehlt die Aufnahme. Bitte das vollständige Projekt öffnen oder die ursprüngliche WAV im Klanglabor laden.');
    const a=p.sample;if(!a)return;
    const valid=typeof a.data==='string' && a.data.length>=8 && a.data.length%4===0
      && a.data.length<=20*1024*1024 && Number.isFinite(a.rate) && a.rate>=3000 && a.rate<=192000;
    const n=valid?Math.floor(a.data.length*3/4)-(a.data.endsWith('==')?2:a.data.endsWith('=')?1:0):0;
    if(!valid || n%2 || /[^A-Za-z0-9+/=]/.test(a.data) || a.data.slice(0,-2).includes('='))
      throw Error('Das Sample „'+(a.name||p.name||'Aufnahme')+'“ ist beschädigt. Bitte die ursprüngliche WAV im Klanglabor laden.');
  };
  E.preload=function(p){if(p?.sample)this.decodeSample(p.sample)};
  E.decodeSample=function(asset) {
    if(!asset||!asset.data||!asset.rate)return null;
    if(this.sampleCache.has(asset.data))return this.sampleCache.get(asset.data);
    let raw;try{raw=atob(asset.data)}catch{throw Error('Das Sample ist beschädigt. Bitte die ursprüngliche WAV im Klanglabor laden.')}
    const len=Math.floor(raw.length/2);
    if(len<2)throw Error('Das Sample enthält keine spielbaren Audiodaten. Bitte die WAV-Datei erneut laden.');
    const buf=this.ctx.createBuffer(1,len,clip(asset.rate,3000,192000)),d=buf.getChannelData(0);
    for(let i=0;i<len;i++){const value=raw.charCodeAt(2*i)|(raw.charCodeAt(2*i+1)<<8);d[i]=(value>=32768?value-65536:value)/32768}
    if(this.sampleCache.size>=24)this.sampleCache.delete(this.sampleCache.keys().next().value);
    this.sampleCache.set(asset.data,buf);return buf;
  };
  E.sampleSource=function(p,n,t,dest,asMod) {
    const b=this.decodeSample(p.sample);if(!b)return null;
    const c=this.ctx,src=c.createBufferSource(),fade=unit(c,0);
    const rate=asMod?1:2**((n-(p.sampleRoot??60))/12),offset=Math.min(b.duration-1/b.sampleRate,clip(p.sampleStart,0,.9999)*b.duration);
    const end=Math.min(b.duration,Math.max(offset+1/b.sampleRate,clip(p.sampleEnd??1,.001,1)*b.duration)),len=(end-offset)/rate;
    const ramp=Math.min(len*.48,Math.max(.001,Number(p.sampleFade)||.006));
    fade.gain.setValueAtTime(0,t);fade.gain.linearRampToValueAtTime(1,t+ramp);
    fade.gain.setValueAtTime(1,t+len-ramp);fade.gain.linearRampToValueAtTime(0,t+len);
    src.buffer=b;src.playbackRate.setValueAtTime(rate,t);src.connect(fade);fade.connect(dest);src.start(t,offset,end-offset);
    return {src,fade,len};
  };
  E.vocoder=function(g,t) {
    const c=this.ctx,p=g.p;g.carrier=unit(c,1);g.modInput=unit(c,2);g.nodes.push(g.carrier,g.modInput);
    if(this.mic&&p.vocoderSource==='mic'){g.external=this.mic;g.external.connect(g.modInput)}
    else if(p.sample){const s=this.sampleSource(p,p.sampleRoot,t,g.modInput,true);if(s){g.sources.push(s.src);g.nodes.push(s.fade)}}
    const curve=new Float32Array(1025);
    for(let i=0;i<curve.length;i++)curve[i]=Math.abs(i*2/(curve.length-1)-1);
    for(const f of [130,205,310,465,690,1000,1450,2080,2980,4200,5800,7700]) {
      const band=()=>{const x=c.createBiquadFilter();x.type='bandpass';x.frequency.value=f;x.Q.value=2.65;return x};
      const mod=band(),car=band(),env=c.createBiquadFilter(),rect=c.createWaveShaper(),follow=unit(c,11),vca=unit(c,0);
      rect.curve=curve;env.type='lowpass';env.frequency.value=38;env.Q.value=.55;
      g.modInput.connect(mod);mod.connect(rect);rect.connect(env);env.connect(follow);follow.connect(vca.gain);
      g.carrier.connect(car);car.connect(vca);vca.connect(g.input);
      g.nodes.push(mod,car,env,rect,follow,vca);
    }
  };
  E.connectTrack=function(dest) {
    this.mix.disconnect();this.mix.connect(dest);
    // Track returns and live notes meet at the parent's common master limiter.
    this.master.disconnect();this.limiter.disconnect();this.analyser.disconnect();
  };
  const kits={
    Electro:[49,.37,160,.18,7800,.18,1.58,1.0],House:[54,.53,188,.20,9000,.31,1.26,.84],
    'Lo-Fi':[45,.32,141,.13,4650,.21,.76,.76],Funk:[65,.24,221,.15,6800,.12,1.85,1.12]
  };
  PS.kits=Object.keys(kits);
  E.drum=function(i,velocity=.8,t=this.ctx.currentTime,kit='Electro',sample=null,opts={}) {
    const c=this.ctx,k=kits[kit]||kits.Electro,dest=opts.bus||this.mix; t=Math.max(c.currentTime,t);
    const level=unit(c,clip(velocity,0,1)*.52);level.connect(dest);let refs=0;
    const remember=(s,nodes=[])=>{refs++;this.shots.add(s);s.onended=()=>{this.shots.delete(s);s.disconnect();for(const n of nodes)n.disconnect();if(--refs===0)level.disconnect()}};
    if(sample) {
      const p=sample.sample?sample:{sample,sampleStart:0,sampleEnd:1,sampleRoot:60};
      const s=this.sampleSource(p,p.sampleRoot,t,level,false);if(s){remember(s.src,[s.fade]);return}
    }
    const tone=(freq,to,dur,amp,kind='sine',when=t)=>{
      const osc=c.createOscillator(),env=unit(c,0);osc.type=kind;
      osc.frequency.setValueAtTime(freq,when);osc.frequency.exponentialRampToValueAtTime(to,when+Math.min(dur*.60,.16));
      env.gain.setValueAtTime(.0001,when);env.gain.exponentialRampToValueAtTime(Math.max(.001,amp),when+.002);
      env.gain.exponentialRampToValueAtTime(.0001,when+dur);osc.connect(env);env.connect(level);osc.start(when);osc.stop(when+dur+.003);remember(osc,[env]);
    };
    const noise=(freq,q,type,dur,amp,when=t)=>{
      const s=c.createBufferSource(),f=c.createBiquadFilter(),env=unit(c,0);s.buffer=this.noiseBuf;s.loop=true;
      f.type=type;f.frequency.value=freq;f.Q.value=q;
      env.gain.setValueAtTime(0,when);env.gain.linearRampToValueAtTime(amp,when+.002);
      env.gain.exponentialRampToValueAtTime(.0001,when+dur);
      s.connect(f);f.connect(env);env.connect(level);s.start(when,((++this.noiseSeed*31)%997)/997);s.stop(when+dur+.004);remember(s,[f,env]);
    };
    switch(Number(i)){
      case 0:tone(k[0]*2.9,k[0],k[1],1.06);noise(1400,.7,'highpass',.017,.14);break;
      case 1:tone(k[2]*1.4,k[2],.15,.42,'triangle');noise(2150*k[7],.78,'bandpass',k[3],.90);break;
      case 2:for(let j=0;j<3;j++)noise(1420*k[7],1.0,'bandpass',j===2?.18:.025,.70,t+j*.013);break;
      case 3:noise(k[4],.73,'highpass',.055*k[7],.58);break;
      case 4:noise(k[4]*.83,.92,'highpass',k[5],.64);break;
      case 5:tone(1350*k[6],890*k[6],.095,.36,'triangle');tone(870*k[6],630*k[6],.086,.16,'sine');break;
      case 6:noise(2300*k[7],1.32,'bandpass',.094,.63);tone(525*k[7],470*k[7],.053,.23,'square');break;
      default:tone(230*k[7],106*k[7],.38,.68);noise(710,.7,'bandpass',.056,.18);
    }
  };
})();


