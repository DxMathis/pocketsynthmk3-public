/* PocketSynth project, transport, beat editor and PCM export. Times in files are quarter notes. */
(() => {
  'use strict';
  const PS = window.PS = window.PS || {};
  const moduleUrl=typeof document!=='undefined'&&document.currentScript?.src
    ? new URL('studio-mic-worklet.js',document.currentScript.src).href:null;
  const modules=new WeakMap();
  async function prepareCapture(ctx){
    if(!ctx.audioWorklet||!moduleUrl)return false;
    if(!modules.has(ctx))modules.set(ctx,ctx.audioWorklet.addModule(moduleUrl).then(()=>true,()=>false));
    return modules.get(ctx);
  }
  const clone = value => value == null ? value : structuredClone(value);
  const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
  const emptyGrid = () => Array.from({length:8}, () => Array(16).fill(0));
  const drumNames = ['Kick','Snare','Clap','Hi-Hat zu','Hi-Hat offen','Perc 1','Perc 2','Tom'];
  const grooves = {
    Electro: ['x...x.....x.....','....x.......x...','............x...','x.x.x.x.x.x.x.x.','.......x.......x','...x......x.....','.............x..','...............x'],
    House: ['x...x...x...x...','............x...','....x.......x...','...x...x...x...x','..x...x...x...x.','.....x.......x..','..........x.....','................'],
    'Hip-Hop / Lo-Fi': ['x......x..x.....','....x.......x..x','............x...','x.xx..x.x..x..x.','..............x.','..x..........x..','.........x......','................'],
    Funk: ['x..x..x...x..x..','....x..x....x...','............x...','x.xx.xx.x.xx.xx.','.......x.......x','..x.....x..x....','.....x........x.','.............x..']
  };
  function setGroove(d, name) {
    const pattern = grooves[name] || grooves.Electro;
    d.groove = grooves[name] ? name : 'Electro';
    d.kit = name === 'Hip-Hop / Lo-Fi' ? 'Lo-Fi' : d.groove;
    d.pattern = pattern.map((row,i) => Array.from(row,(s,j) => s === '.' ? 0 : (i===0?94:i===1?88:i===2?67:i===3?55:65) + ((j*3+i*5)%17)));
    d.accents = pattern.map(row=>Array.from(row,(s,i)=>s==='x' && i%4===0));
  }
  function newProject() {
    const drums={enabled:false,kit:'Electro',groove:'Electro',pattern:emptyGrid(),accents:emptyGrid(),samples:{},volume:.8};
    setGroove(drums,'Electro');
    return {format:'PocketSynth MK3',version:1,title:'Mein Set',tempo:140,bars:4,
      countIn:1,metronome:false,quantize:0,selected:0,sounds:{},settings:{},profile:null,preset:null,
      tracks:Array.from({length:6},(_,i)=>({name:'Spur '+(i+1),volume:.85,mute:false,solo:false,offset:0,events:[],playing:true})),
      drums,sequencer:{enabled:false,volume:.7,sound:null,keySettings:null,steps:[{degree:1,direction:'C',beats:4,rest:false},{degree:2,direction:'SE',beats:4,rest:false},{degree:6,direction:'E',beats:4,rest:false},{degree:5,direction:'C',beats:4,rest:true}]}};
  }
  PS.makeDemo = function() {
    const p=newProject(), w=clone(PS.presets.find(x=>x.id==='welle') || PS.presets[0]);
    const keys=clone(PS.presets.find(x=>/piano|rhodes|tines/i.test(x.name)) || PS.presets[1] || w);
    p.title='Gezeiten';p.bars=12;p.countIn=0;p.preset=w;p.settings=clone({...PS.harmonyDefaults,key:9,scale:'major',voiceLeading:false,master:.82});
    p.sounds={welle:w,keys};p.tracks[0].name='Welle';p.tracks[1].name='Nachtbeat';p.tracks[2].name='Lichtpunkte';
    p.tracks[0].volume=.91;p.tracks[1].volume=.84;p.tracks[2].volume=.72;
    const chords=p.tracks[0].events, drums=p.tracks[1].events, mel=p.tracks[2].events;
    const B=[59,62,66,69,73], F=[66,69,73,76], D=[62,66,69,73], E=[64,68,71,74];
    function phrase(id,at,notes,bass,changes,end) {
      chords.push({beat:at,type:'on',id,notes,bass,sound:'welle',velocity:.83,opts:{}});
      for (const [beat,n,b] of changes) chords.push({beat,type:'update',id,notes:n,bass:b});
      chords.push({beat:end,type:'off',id});
    }
    phrase('c0',0,B,35,[[4,F,42],[8,B,35],[12,F,42]],15);
    phrase('c1',16,B,35,[[20,D,38],[24,F,42],[28,E,40]],31);
    phrase('c2',32,B,35,[[36,D,38],[40,F,42],[44,B,35]],46);
    for(let bar=4;bar<12;bar++){
      for(let step=0;step<16;step++){
        const beat=bar*4+step/4;
        if (bar===11 && step>=9) continue;
        const add=(index,velocity,late=0)=>drums.push({beat:beat+late,type:'drum',index,velocity,kit:'Electro'});
        if([0,8,...(bar%2?[14]:[])].includes(step)) add(0,step===14?.65:.92);
        if(step===4||step===12) {add(1,.82,.018);if(bar>=7) add(2,.43,.031);}
        if(step%2===0 && (step!==14 || bar%2===0)) add(3, .44+(step%4===0?.14:0),step%4===2?.025:0);
        if(step===14 && bar%2) add(4,.47);
        if(bar>=7 && [3,11].includes(step) && bar%2===1) add(5,.48,.015);
        if(bar===7 && step>=14) add(7,.51+(step-14)*.09);
      }
    }
    const line=[[28,78,.75],[29,76,.45],[29.75,73,1],[32.5,74,.7],[33.5,78,.45],[34.25,81,1.3],
      [36.5,78,.72],[37.5,76,.45],[38.25,73,1.15],[40.5,73,.65],[41.5,76,.45],[42.25,78,1.15],
      [44,81,.62],[44.75,78,.55],[45.5,74,.85],[46.65,73,.8]];
    line.forEach(([beat,n,length],i)=>{const id='m'+i;
      mel.push({beat,type:'on',id,notes:[n],bass:null,sound:'keys',velocity:.67+(i%3)*.07,opts:{}},{beat:beat+length,type:'off',id});
    });
    return p;
  };
  function pcm(buffer) {
    const frames=buffer.length, n=2, rate=buffer.sampleRate;
    const a=new ArrayBuffer(44+frames*n*2), dv=new DataView(a);
    const word=(p,s)=>{for(let i=0;i<s.length;i++)dv.setUint8(p+i,s.charCodeAt(i));};
    word(0,'RIFF');dv.setUint32(4,a.byteLength-8,true);word(8,'WAVE');word(12,'fmt ');
    dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,n,true);dv.setUint32(24,rate,true);
    dv.setUint32(28,rate*n*2,true);dv.setUint16(32,n*2,true);dv.setUint16(34,16,true);word(36,'data');dv.setUint32(40,a.byteLength-44,true);
    const left=buffer.getChannelData(0),right=buffer.getChannelData(Math.min(1,buffer.numberOfChannels-1));
    for(let i=0;i<frames;i++){const l=clamp(left[i],-1,1),r=clamp(right[i],-1,1);
      dv.setInt16(44+i*4,Math.round(l*(l<0?32768:32767)),true);dv.setInt16(46+i*4,Math.round(r*(r<0?32768:32767)),true);}
    return a;
  }
  PS.encodeWav=pcm;
  function saveFile(blob,name) {
    const link=document.createElement('a'),url=URL.createObjectURL(blob);
    link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),120000);
  }
  function circles(events,offset,length,a,b,prefix,out) {
    for(const ev of events) {
      const base=ev.beat+offset;
      for(let c=Math.max(0,Math.ceil((a-base)/length)); base+c*length<b; c++)
        out.push({event:ev,at:base+c*length,group:prefix+c+'/'});
    }
  }
  function timeline(p,a,b,includeClick=false) {
    const out=[], length=p.bars*4;
    p.tracks.forEach((tr,i)=>{
      if(tr.playing!==false) circles(tr.events,tr.offset||0,tr.length||length,a,b,'t'+i+'/',out);
    });
    if (p.drums.enabled) {
      const stepA=Math.max(0,Math.ceil(a*4));
      for(let s=stepA;s/4<b;s++) for(let i=0;i<8;i++){
        const j=s%16,v=p.drums.pattern[i][j]; if(!v) continue;
        const sample=p.drums.samples[i];
        out.push({at:s/4,group:'drums/',event:{type:'drum',index:i,kit:p.drums.kit,sample,velocity:clamp(v/127*(p.drums.accents[i][j]?1.22:1),0,1)}});
      }
    }
    const seq=p.sequencer;
    if(seq.enabled && seq.steps.length && p.sounds[seq.sound]){
      let total=0;const evs=[];
      seq.steps.forEach((s,i)=>{const at=total;total+=s.beats;
        if(s.rest)return;
        const h=PS.harmony(s.degree,s.direction||'C',seq.keySettings||p.settings);
        if(!h?.notes?.length)return;
        evs.push({beat:at,type:'on',id:'s'+i,notes:h.notes,bass:h.bass,velocity:.8,sound:seq.sound,opts:{}},{beat:total-.025,type:'off',id:'s'+i});
      });
      if(total>0)circles(evs,0,total,a,b,'seq/',out);
    }
    if(includeClick)for(let beat=Math.ceil(a);beat<b;beat++)out.push({at:beat,group:'click/',event:{type:'click',accent:beat%4===0}});
    return out.sort((x,y)=>x.at-y.at || (x.event.type==='off'?-1:0)-(y.event.type==='off'?-1:0));
  }
  function validProject(raw) {
    if(!raw||raw.format!=='PocketSynth MK3'||raw.version!==1||!Array.isArray(raw.tracks)||raw.tracks.length!==6)throw Error('Diese Datei ist kein unterstütztes PocketSynth-MK3-Projekt (Version 1).');
    const p=clone(raw), init=newProject();
    const bounded=(x,min,max)=>typeof x==='number' && Number.isFinite(x) && x>=min && x<=max;
    if(!bounded(p.tempo,30,300)||!Number.isInteger(p.bars)||!bounded(p.bars,1,64)||!p.sounds||typeof p.sounds!=='object')throw Error('Tempo, Taktlänge oder Klangbank im Projekt ist ungültig.');
    function checkSample(asset,where){
      if(!asset||!bounded(asset.rate,3000,192000)||typeof asset.data!=='string'||asset.data.length<8)
        throw Error(where+' fehlt ein spielbares Sample. Lade die ursprüngliche WAV im Klanglabor erneut und speichere das vollständige Projekt.');
      PS.validateSamplePatch?.({name:where,mode:'sample',sample:asset});
    }
    for (const patch of [...Object.values(p.sounds),p.preset].filter(Boolean)){
      PS.validateSamplePatch?.(patch);
      if(patch.mode==='sample'||patch.sample)checkSample(patch.sample,'Im Klang „'+String(patch.name||'Sample')+'“');
    }
    p.tracks.forEach((t,i)=>{
      if(!t || (t.length!=null && !bounded(t.length,1,256)) || !Array.isArray(t.events)||t.events.some(e=>!e||!bounded(e.beat,0,t.length||p.bars*4)||!['on','off','param','update','drum'].includes(e.type)))throw Error('Ungültiger Clip auf Spur '+(i+1)+'.');
      for(const e of t.events){
        if (e.type==='on'&&!Object.hasOwn(p.sounds,e.sound))throw Error('Spur '+(i+1)+' benötigt einen fehlenden Klang. Öffne das vollständige Projektpaket erneut.');
        if(e.type==='drum'&&e.sampleSound&&!p.sounds[e.sampleSound]?.sample?.data)throw Error('Ein Drum-Sample auf Spur '+(i+1)+' fehlt. Bitte das vollständige Projekt erneut öffnen.');
        if(e.modulator && (!p.sounds[e.modulator]?.sample?.data||!bounded(e.modOffset,0,1)))throw Error('Die Sprachaufnahme auf Spur '+(i+1)+' fehlt im Projekt.');
        if(e.type==='drum'&&e.sample)checkSample(e.sample.sample||e.sample,'Auf Spur '+(i+1));
        if (['on','update'].includes(e.type) && (!Array.isArray(e.notes)||!e.notes.every(n=>bounded(n,0,127)) || (e.bass!=null&&!bounded(e.bass,0,127))))throw Error('Ungültige Noten auf Spur '+(i+1)+'.');
      }
      p.tracks[i]={...init.tracks[i],...t,volume:clamp(Number(t.volume??.85),0,1),offset:clamp(Number(t.offset||0),0,(t.length||p.bars*4)-1e-6)};
    });
    p.drums={...init.drums,...p.drums};p.sequencer={...init.sequencer,...p.sequencer};
    for(const [i,sample] of Object.entries(p.drums.samples||{}))checkSample(sample.sample||sample,'Auf Drum-Pad '+(Number(i)+1));
    for (const g of [p.drums.pattern,p.drums.accents])if(!Array.isArray(g)||g.length!==8||g.some(r=>!Array.isArray(r)||r.length!==16))throw Error('Der Beat muss acht Reihen mit je 16 Schritten enthalten.');
    if (!Array.isArray(p.sequencer.steps)||p.sequencer.steps.length>64||p.sequencer.steps.some(s=>!bounded(s.beats,.125,64)||!Number.isInteger(s.degree)||!bounded(s.degree,1,7)))throw Error('Ungültiger Akkordsequenzer.');
    return {...init,...p,selected:clamp(Number(p.selected)||0,0,5)};
  }
  PS.projectTimeline=timeline;
  PS.validateProject=validProject;
  function trackLevel(p,key){
    if(key==='drums')return p.drums.volume;
    if(key==='seq')return p.sequencer.volume;
    const t=p.tracks[Number(key.slice(1))];
    return !t || t.mute || (p.tracks.some(x=>x.solo)&&!t.solo) || !t.playing ? 0:t.volume;
  }
  class Mixer {
    constructor(master,p){this.master=master;this.ctx=master.ctx;this.project=p;this.buses=new Map();}
    bus(key) {
      if(this.buses.has(key))return this.buses.get(key);
      const gain=this.ctx.createGain();
      gain.gain.value=trackLevel(this.project,key);
      gain.connect(this.master.mix || this.ctx.destination);
      const engine=new PS.Engine(this.ctx,gain);
      engine.connectTrack?.(gain);
      engine.setTempo(this.project.tempo,this.ctx.currentTime);
      const b={engine,gain};this.buses.set(key,b);return b;
    }
    volume(){const t=this.ctx.currentTime;for(const [key,b] of this.buses)b.gain.gain.setTargetAtTime(trackLevel(this.project,key),t,.01);}
    tempo(bpm,t){for(const b of this.buses.values())b.engine.setTempo(bpm,t);}
    event(item,t){
      const e=item.event;
      if(e.type==='click'){
        const o=this.ctx.createOscillator(),g=this.ctx.createGain();o.type='sine';o.frequency.value=e.accent?1580:1040;
        g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(e.accent?.14:.09,t+.002);g.gain.exponentialRampToValueAtTime(.0001,t+.045);
        o.connect(g);g.connect(this.master.mix||this.ctx.destination);o.start(t);o.stop(t+.05);o.onended=()=>{o.disconnect();g.disconnect();};return;
      }
      const key=item.group.split('/')[0],eng=this.bus(key).engine,id=item.group+e.id;
      if(e.type==='on'){
        let patch=this.project.sounds[e.sound];
        if(e.modulator)patch={...patch,vocoderSource:'sample',sample:this.project.sounds[e.modulator].sample,sampleStart:e.modOffset,sampleEnd:1,sampleFade:.002};
        eng.on(id,e.notes,e.bass,patch,e.velocity,t,e.opts||{});
      }
      else if(e.type==='off')eng.off(id,t);
      else if(e.type==='update')eng.update(id,e.notes,e.bass,t,e.velocity);
      else if(e.type==='param')eng.param(id,e.key,e.value,t);
      else if(e.type==='drum')eng.drum(e.index,e.velocity,t,e.kit||'Electro',e.sampleSound?this.project.sounds[e.sampleSound]:e.sample);
    }
    close(){
      const t=this.ctx.currentTime;
      for(const b of this.buses.values()){b.gain.disconnect();if(b.engine.dispose)b.engine.dispose();else b.engine.panic(t);}
      this.buses.clear();
    }
  }
  function releaseTail(p){
    const used=Object.values(p.sounds);
    return clamp(Math.max(3,...used.map(s=>(Number(s.release)||0)+((s.reverb||s.delay)?2.5:.05))),3,18);
  }
  class Studio {
    constructor(api){
      this.api=api;this.project=newProject();this.tempo=140;this.anchorBeat=0;this.anchorTime=0;
      this.running=false;this.engine=null;this.mixer=null;this.timer=0;this.cursor=0;this.take=null;
      this.histories=Array.from({length:6},()=>[]);this.held=new Map();this.serial=0;this.soundKeys=new Map();this.sampleKeys=new Map();
      this.ui={};this.panel=null;this.tracksEl=null;this.autoEnd=null;this.startToken=0;this.visualQueue=[];this.visualGroups=new Map();
    }
    clockBeat(t){const time=t??this.api.getEngine()?.ctx.currentTime??0;return this.anchorBeat+(time-this.anchorTime)*this.tempo/60;}
    timeAt(beat){return this.anchorTime+(beat-this.anchorBeat)*60/this.tempo;}
    status(){return {running:this.running,recording:this.take?.active||false,queued:!!this.take&&!this.take.active,selected:this.project.selected,beat:this.running?this.clockBeat():0,bars:this.project.bars,tempo:this.tempo};}
    isRecording(){return !!this.take?.active;}
    getSelectedTrack(){return this.project.selected;}
    currentKit(){return this.project.drums.kit;}
    drumSample(i){return this.project.drums.samples[i]||null;}
    setDrumSample(i,p){
      if(!Number.isInteger(i)||i<0||i>7||!p?.sample?.data)return false;
      this.project.drums.samples[i]={sample:clone(p.sample),sampleRoot:p.sampleRoot,sampleStart:p.sampleStart,sampleEnd:p.sampleEnd,sampleFade:p.sampleFade};
      this.change();return true;
    }
    setTrack(i){if(!this.take && i>=0 && i<6){this.project.selected=i;this.refreshTracks();}}
    change(){this.api.changed?.();}
    msg(s){this.api.notify?.(s);}
    setTempo(n) {
      const bpm=clamp(Number(n)||140,30,300), t=this.api.getEngine()?.ctx.currentTime||0;
      const beat=this.clockBeat(t);this.tempo=this.project.tempo=bpm;this.anchorBeat=beat;this.anchorTime=t;
      this.api.getEngine()?.setTempo(bpm,t);this.mixer?.tempo(bpm,t);this.updateReadout();this.change();
    }
    signature(p){
      if(!p?.sample?.data)return JSON.stringify(p);
      const data=p.sample.data;
      if(!this.sampleKeys.has(data))this.sampleKeys.set(data,this.sampleKeys.size+1);
      return JSON.stringify({...p,sample:{...p.sample,data:this.sampleKeys.get(data)}});
    }
    register(p){
      const k=this.signature(p),existing=this.soundKeys.get(k); if(existing)return existing;
      let id=p.id||'sound',s=0;while(Object.hasOwn(this.project.sounds,id))id=(p.id||'sound')+'-'+(++s);
      this.project.sounds[id]=clone(p);this.soundKeys.set(k,id);return id;
    }
    saveProject(){
      const p=clone(this.project);p.tempo=this.tempo;p.settings=clone(this.api.getSettings?.()||p.settings);
      p.profile=clone(this.api.getProfile?.()||p.profile);p.preset=clone(this.api.getPreset?.()||p.preset);
      return p;
    }
    loadProject(obj){
      const p=validProject(obj);this.stop();this.api.stopLive?.();this.held.clear();this.project=p;
      this.histories=Array.from({length:6},()=>[]);this.soundKeys.clear();this.sampleKeys.clear();
      for(const [id,s] of Object.entries(p.sounds))this.soundKeys.set(this.signature(s),id);
      this.tempo=p.tempo;this.anchorBeat=0;this.anchorTime=this.api.getEngine()?.ctx.currentTime||0;
      this.api.getEngine()?.setTempo(this.tempo,this.anchorTime);
      if(p.settings)this.api.applySettings?.(clone(p.settings));
      if(p.profile)this.api.applyProfile?.(clone(p.profile));
      if(p.preset)this.api.setPreset?.(clone(p.preset));
      this.refresh();this.change();
    }
    async play({countIn=0}={}){
      if(this.running)return;
      const token=++this.startToken,engine=await this.api.getAudio();
      if(token!==this.startToken||this.running)return;
      for(const p of Object.values(this.project.sounds))engine.preload?.(p);
      for(const s of Object.values(this.project.drums.samples))engine.preload?.(s.sample?s:{sample:s});
      for(const tr of this.project.tracks)for(const e of tr.events)if(e.sample)engine.preload?.(e.sample.sample?e.sample:{sample:e.sample});
      this.engine=engine;this.mixer=new Mixer(engine,this.project);
      for(let i=0;i<6;i++)if(this.project.tracks[i].events.length)this.mixer.bus('t'+i);
      if(this.project.drums.enabled)this.mixer.bus('drums');
      if(this.project.sequencer.enabled)this.mixer.bus('seq');
      this.anchorBeat=-countIn*4;this.anchorTime=engine.ctx.currentTime+.035;this.cursor=this.anchorBeat;
      this.running=true;engine.setTempo(this.tempo,engine.ctx.currentTime);engine.syncClock?.(this.anchorTime,this.tempo);
      this.tick();this.timer=setInterval(()=>this.tick(),20);
      this.refreshTracks();this.updateReadout();
    }
    stop(){
      this.startToken++;
      if(this.take?.active)this.finishTake(this.clockBeat());
      else if(this.take)this.closeTap(this.take);
      this.take=null;this.autoEnd=null;this.running=false;this.visualQueue=[];this.visualGroups.clear();this.api.eventView?.({type:'clear'});
      clearInterval(this.timer);this.timer=0;this.mixer?.close();this.mixer=null;
      this.anchorBeat=0;this.anchorTime=this.api.getEngine()?.ctx.currentTime||0;
      this.refreshTracks();this.updateReadout();
    }
    panic(){this.stop();this.held.clear();}
    async demo(along=false){
      if(this.take?.active)this.finishTake(this.clockBeat());
      const previous=this.beforeDemo || this.saveProject();this.loadProject(PS.makeDemo());this.beforeDemo=previous;
      await this.play(); if(!along)this.autoEnd=this.project.bars*4;
      this.msg(along?'Gezeiten · Mitspielen. Die zwölf Takte wiederholen sich.':'Gezeiten · Demo läuft.');this.updateReadout();
    }
    free(){if(this.beforeDemo){const p=this.beforeDemo;this.beforeDemo=null;this.loadProject(p);}else this.stop();}
    tick(){
      if(!this.running||!this.mixer)return;
      const now=this.engine.ctx.currentTime, beat=this.clockBeat(now), until=this.clockBeat(now+.085);
      this.showPlayed(now);
      if(this.autoEnd!=null && beat>=this.autoEnd+releaseTail(this.project)*this.tempo/60){this.stop();return;}
      this.advanceTake(beat);
      const a=Math.max(this.cursor,beat-.10),b=Math.min(until,this.autoEnd??Infinity);
      if(b>a) {
        const items=timeline(this.project,a,b,this.project.metronome);
        if(!this.project.metronome&&a<0){for(let j=Math.ceil(a);j<Math.min(0,b);j++)items.push({at:j,group:'click/',event:{type:'click',accent:j%4===0}});}
        for(const item of items) {
          const time=Math.max(now+.001,this.timeAt(item.at));this.mixer.event(item,time);
          if(this.api.eventView && ['on','off','update'].includes(item.event.type))this.visualQueue.push({item,time});
        }
      }
      this.cursor=until;this.updateReadout();
    }
    showPlayed(now){
      while(this.visualQueue.length && this.visualQueue[0].time<=now){
        const {item,time}=this.visualQueue.shift(), e=item.event,key=item.group.split('/')[0],id=item.group+e.id;
        if(trackLevel(this.project,key)<=0)continue;
        if(e.type==='on'&&e.notes?.length>=2)this.visualGroups.set(id,key);
        if(!this.visualGroups.has(id))continue;
        this.api.eventView?.({...e,id,track:key==='seq'?-1:Number(key.slice(1)),time});
        if(e.type==='off')this.visualGroups.delete(id);
      }
    }
    clearView(key){
      this.visualQueue=this.visualQueue.filter(x=>x.item.group.split('/')[0]!==key);
      for(const [id,bus] of this.visualGroups)if(bus===key){this.api.eventView?.({type:'off',id,track:key==='seq'?-1:Number(key.slice(1))});this.visualGroups.delete(id);}
    }
    async recordToggle(){
      if(this.take){if(this.take.active)this.finishTake(this.clockBeat());else{this.closeTap(this.take);this.take=null;this.msg('Aufnahmebereitschaft aufgehoben.');}this.refreshTracks();return;}
      const stopped=!this.running,tr=this.project.tracks[this.project.selected];
      const micMode=this.api.getPreset?.()?.mode==='vocoder' && this.api.getPreset?.()?.vocoderSource==='mic';
      if(micMode){
        const eng=await this.api.getAudio();
        if(!eng.mic){this.msg('Aktiviere im Klanglabor das Mikrofon oder wähle eine geladene Sprachaufnahme als Modulator.');return;}
        this.micWorklet=await prepareCapture(eng.ctx);
      }
      if(stopped)await this.play({countIn:this.project.countIn});
      if(!this.running || this.take)return;
      const now=this.clockBeat(),length=tr.events.length?(tr.length||this.project.bars*4):this.project.bars*4;
      let start=stopped?0:Math.ceil((now+.02)/4)*4;
      if(tr.events.length){const ofs=tr.offset||0;start=Math.max(ofs,ofs+Math.ceil((start-ofs)/length)*length);}
      this.take={index:this.project.selected,start,length,end:start+length,active:false,events:[],ids:new Map(),prefix:'r'+Date.now().toString(36)+'-'+(++this.serial)+'-'};
      if(micMode)this.startTap(this.take);
      this.advanceTake(now);this.refreshTracks();this.updateReadout();
    }
    startTap(take){
      const engine=this.api.getEngine(),src=engine?.mic;if(!src||take.tap)return;
      const ctx=engine.ctx,rate=ctx.sampleRate,start=this.timeAt(take.start);
      const tap={src,ctx,start,rate,blocks:[],node:null,sink:ctx.createGain()};tap.sink.gain.value=0;
      const accept=(frame,block)=>{if((frame+block.length)/rate>=start)tap.blocks.push({frame,block});};
      if(this.micWorklet){
        tap.node=new AudioWorkletNode(ctx,'pocket-modulator-capture',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
        tap.node.port.onmessage=({data})=>accept(data.frame,data.block);
      }else{
        // Also works when a microphone patch is first selected halfway through a take.
        tap.node=ctx.createScriptProcessor(256,1,1);
        tap.node.onaudioprocess=e=>accept(Math.round(ctx.currentTime*rate)-e.inputBuffer.length,e.inputBuffer.getChannelData(0).slice());
      }
      src.connect(tap.node);tap.node.connect(tap.sink);tap.sink.connect(ctx.destination);take.tap=tap;
    }
    closeTap(take){
      const t=take?.tap;if(!t)return;
      try{t.src.disconnect(t.node);}catch{}t.node.disconnect();t.sink.disconnect();
      if(t.node.port){t.node.port.onmessage=null;t.node.port.close();}else t.node.onaudioprocess=null;
      take.tap=null;
    }
    embedModulation(take,at){
      const tap=take.tap,modulated=take.events.filter(e=>e.micTime!=null);
      if(!tap || !modulated.length){this.closeTap(take);return;}
      const duration=Math.max(.01,Math.min(tap.ctx.currentTime,this.timeAt(at))-tap.start);
      // Save speech at up to 24 kHz. The stride also bounds the project asset for very long takes.
      const stride=Math.max(1,Math.ceil(tap.rate/24000),Math.ceil(duration*tap.rate/6800000)),rate=Math.round(tap.rate/stride);
      const n=Math.max(2,Math.ceil(duration*rate)),pcm=new Int16Array(n),first=Math.round(tap.start*tap.rate);
      for(const {frame,block} of tap.blocks){
        const start=Math.max(0,Math.ceil((frame-first)/stride)),end=Math.min(n,Math.floor((frame+block.length-first)/stride));
        for(let i=start;i<end;i++){let sum=0;const offset=first+i*stride-frame;
          for(let k=0;k<stride;k++)sum+=block[offset+k];pcm[i]=Math.round(32767*clamp(sum/stride,-1,1));}
      }
      this.closeTap(take);
      if(!tap.blocks.length){const ids=new Set(modulated.map(e=>e.id));take.events=take.events.filter(e=>!ids.has(e.id));this.msg('Kein Mikrofonsignal erfasst. Prüfe den Eingang im Klanglabor und wiederhole den Take.');return;}
      let bin='';const bytes=new Uint8Array(pcm.buffer);for(let i=0;i<bytes.length;i+=16000)bin+=String.fromCharCode(...bytes.subarray(i,i+16000));
      const asset={name:'Spur '+(take.index+1)+' · Sprachaufnahme',rate,data:btoa(bin)};
      const key=this.register({id:'modulator',mode:'sample',name:asset.name,sample:asset});
      for(const e of modulated){e.modulator=key;e.modOffset=clamp((e.micTime-tap.start)/duration,0,.9999);delete e.micTime;}
    }
    advanceTake(beat){
      const take=this.take;if(!take)return;
      if(!take.active && beat>=take.start){take.active=true;
        for(const e of this.held.values())if(!take.ids.has(e.event.id)&&e.at<=take.start+1e-6)this.capture(e.event,take.start);
        this.refreshTracks();
      }
      if(take.active && beat>=take.end)this.finishTake(take.end);
    }
    recordEvent(event,time){
      const e={...event},seen=this.running?this.clockBeat(time):0;
      if (!['on','off','param','update','drum'].includes(e.type))return;
      const now=this.api.getEngine()?.ctx.currentTime??0;
      if(this.running)this.advanceTake(this.clockBeat(now));
      const take=this.take;
      if(take && seen>=take.start && seen<take.end)this.capture(e,seen);
      if(e.type==='on')this.held.set(e.id,{event:{...e,notes:[...e.notes]},at:seen});
      if(e.type==='off')this.held.delete(e.id);
      if(e.type==='update'&&this.held.has(e.id)){
        const held=this.held.get(e.id).event;held.notes=[...e.notes];held.bass=e.bass;
        if(e.velocity!=null)held.velocity=e.velocity;
      }
      if(e.type==='param'&&this.held.has(e.id)){const h=this.held.get(e.id).event;h.preset={...h.preset,[e.key]:e.value};}
    }
    capture(e,at){
      const take=this.take,length=take.length;
      const beat=clamp(at-take.start,0,length),grid=Number(this.project.quantize)||0;
      const when=grid?clamp(Math.round(beat/grid)*grid,0,length-.001):Math.min(beat,length-.001);
      const rec={...e,beat:when};delete rec.time;delete rec.at;
      if(e.type==='drum') {
        rec.index=e.index??e.i;
        if(e.sample){const patch=e.sample.sample?e.sample:{sample:e.sample};rec.sampleSound=this.register({id:'drum-sample',name:patch.sample.name,mode:'sample',...patch});delete rec.sample;}
        take.events.push(clone(rec));return;
      }
      if(e.type==='on'){
        const patch=e.preset||this.api.getPreset();
        if(patch.mode==='vocoder'&&patch.vocoderSource==='mic'){
          this.startTap(take);
          if(!take.tap){this.msg('Für diesen Vocoder-Take im Klanglabor das Mikrofon aktivieren oder eine Sprachaufnahme wählen.');return;}
          rec.micTime=this.timeAt(at);
        }
        if(take.ids.has(e.id))take.events.push({beat:when,type:'off',id:take.ids.get(e.id).id});
        rec.sound=this.register(patch);delete rec.preset;
        rec.id=take.prefix+(++this.serial);take.ids.set(e.id,{id:rec.id,start:when});
      } else {
        const voice=take.ids.get(e.id);if(!voice)return;
        rec.id=voice.id;rec.beat=Math.max(when,Math.min(length,voice.start+(e.type==='off'?.012:0)));
        if(e.type==='off')take.ids.delete(e.id);
      }
      take.events.push(clone(rec));
    }
    finishTake(at){
      const take=this.take;if(!take)return;
      const tr=this.project.tracks[take.index],length=take.length,end=clamp(at-take.start,.012,length);
      for(const held of take.ids.values())take.events.push({beat:Math.max(end,Math.min(length,held.start+.012)),type:'off',id:held.id});
      this.embedModulation(take,at);
      this.take=null;
      if(take.events.length){
        this.pushUndo(take.index);
        if(!tr.events.length)tr.offset=((take.start%length)+length)%length;
        tr.events=tr.events.concat(take.events).sort((a,b)=>a.beat-b.beat);
        tr.playing=true;tr.length=length;
        // The look-ahead may already have crossed the next lap. Schedule only the new take in that interval.
        if(this.running&&this.cursor>take.end&&this.mixer){
          const missed=[];circles(take.events,tr.offset,length,take.end,this.cursor,'t'+take.index+'/',missed);
          for(const item of missed)this.mixer.event(item,Math.max(this.engine.ctx.currentTime+.001,this.timeAt(item.at)));
        }
        this.change();this.msg('Spur '+(take.index+1)+' · Take gespeichert.');
      }else this.msg('Der Take enthielt keine Spielereignisse.');
      this.refreshTracks();this.updateReadout();
    }
    pushUndo(index){const h=this.histories[index];h.push(clone(this.project.tracks[index]));if(h.length>16)h.shift();}
    undo(i=this.project.selected){
      if(this.take)return;const last=this.histories[i].pop();if(!last)return;
      this.project.tracks[i]=last;this.stopTrackSound(i);this.refreshTracks();this.change();
    }
    clear(i=this.project.selected){
      if(this.take||!this.project.tracks[i].events.length)return;
      this.pushUndo(i);this.project.tracks[i].events=[];this.stopTrackSound(i);this.refreshTracks();this.change();
    }
    stopTrackSound(i){this.killBus('t'+i);}
    killBus(key){this.clearView(key);const b=this.mixer?.buses.get(key);if(!b)return;
      b.gain.disconnect();if(b.engine.dispose)b.engine.dispose();else b.engine.panic(b.engine.ctx.currentTime);this.mixer.buses.delete(key);
    }
    async render(project=this.saveProject(),tail=false){
      const p=validProject(project),rate=48000,seconds=p.bars*4*60/p.tempo,offset=tail?0:seconds;
      // Preroll one lap for a seamless loop including the previous lap's release and effects.
      const extra=tail?releaseTail(p):0,frames=Math.round((seconds+extra)*rate);
      const pre=tail?0:Math.round(offset*rate),ctx=new OfflineAudioContext(2,pre+frames,rate);
      const master=new PS.Engine(ctx),mixer=new Mixer(master,p);
      master.setTempo(p.tempo,0);
      const masterLevel=p.settings?.master??p.settings?.masterVolume;
      if(Number.isFinite(masterLevel))master.masterVolume(masterLevel,0);
      const length=p.bars*4, items=timeline(p,0,length*(tail?1:2),false);
      // Include note releases on the final tick, while suppressing new attacks from the next cycle.
      const last=length*(tail?1:2);
      for(const v of timeline(p,last,last+1e-7,false))if(v.event.type==='off')items.push(v);
      for(const item of items)mixer.event(item,item.at*60/p.tempo);
      if(tail)for(const {engine} of mixer.buses.values())for(const id of [...engine.active.keys()])engine.off(id,seconds);
      const full=await ctx.startRendering();if(!pre)return full;
      const trimmed=new AudioBuffer({numberOfChannels:2,length:frames,sampleRate:rate});
      for(let c=0;c<2;c++)trimmed.copyToChannel(full.getChannelData(c).subarray(pre,pre+frames),c);
      return trimmed;
    }
    async exportWav(tail=false){
      const p=this.saveProject();this.msg('Stereo-WAV wird berechnet …');
      const data=await this.render(p,tail);saveFile(new Blob([pcm(data)],{type:'audio/wav'}),this.fileName()+(tail?' – Ausklang':' – Loop')+'.wav');this.msg('Stereo-WAV mit 48 kHz ist bereit.');
    }
    fileName(){return String(this.project.title||'PocketSynth').replace(/[<>:"/\\|?*\x00-\x1F]/g,'-').slice(0,90)||'PocketSynth';}
    refresh(){if(this.panel)this.mount(this.panel);this.refreshTracks();this.updateReadout();}
  }
  const el=(parent,tag,txt,cls)=>{
    const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;parent?.append(n);return n;
  };
  const button=(parent,txt,fn,cls)=>{const n=el(parent,'button',txt,cls);n.type='button';n.onclick=fn;return n;};
  const label=(parent,txt)=>{const n=el(parent,'label',null,'studio-field');el(n,'span',txt);return n;};
  function select(parent,txt,options,current,change){
    const s=el(label(parent,txt),'select');for(const opt of options){const [v,name]=Array.isArray(opt)?opt:[opt,opt];s.add(new Option(name,v));}
    s.value=String(current);s.onchange=()=>change(s.value);return s;
  }
  function number(parent,txt,val,min,max,step,change){
    const n=el(label(parent,txt),'input');n.type='number';Object.assign(n,{value:val,min,max,step});
    n.onchange=()=>{const v=clamp(Number(n.value)||min,min,max);n.value=v;change(v);};return n;
  }
  function slider(parent,txt,val,min,max,step,change){
    const field=label(parent,txt),n=el(field,'input');n.type='range';Object.assign(n,{value:val,min,max,step});n.oninput=()=>change(Number(n.value));return n;
  }
  function checkbox(parent,txt,on,change){
    const l=el(parent,'label',null,'studio-check'),n=el(l,'input');n.type='checkbox';n.checked=on;l.append(document.createTextNode(txt));n.onchange=()=>change(n.checked);return n;
  }
  function panel(parent,title){const s=el(parent,'section',null,'module studio-module');el(s,'h2',title);return s;}
  function guard(st,fn){return async ()=>{try{await fn();}catch(e){st.msg(e?.message||String(e));}};}
  Studio.prototype.mountTracks=function(host){this.tracksEl=host;this.refreshTracks();};
  Studio.prototype.refreshTracks=function(){
    const p=this.project,it=p.selected,tr=p.tracks[it],take=this.take;
    for (const host of [this.tracksEl,this.ui.tracks]){
      if(!host)continue;host.replaceChildren();host.classList.add('studio-tracks');
      p.tracks.forEach((v,i)=>{
        const n=button(host,'',()=>this.setTrack(i),'studio-track');n.setAttribute('aria-pressed',String(i===it));
        const armed=take?.index===i,playing=this.running&&v.events.length&&v.playing&&!v.mute&&(!p.tracks.some(x=>x.solo)||v.solo);
        const state=armed?(take.active?'● Aufnahme':'◷ Wartet'):v.mute?'× Stumm':v.solo?'S · Solo':playing?'▶ Wiedergabe':v.events.length?'■ Clip bereit':'○ Leer';
        n.classList.toggle('has-clip',!!v.events.length);n.classList.toggle('rec',!!armed);
        n.title='Spur '+(i+1)+' auswählen · '+state;
        const top=el(n,'span',null,'studio-track-top');el(top,'b',String(i+1).padStart(2,'0'));el(top,'i',null,'studio-track-light');
        el(n,'strong',v.name==='Spur '+(i+1)?'Spur '+(i+1):v.name);el(n,'small',state);
      });
    }
    if(this.ui.detail){
      const h=this.ui.detail;h.replaceChildren();
      const l=label(h,'Spurname'),nm=el(l,'input');nm.type='text';nm.value=tr.name;nm.maxLength=35;nm.onchange=()=>{tr.name=nm.value.trim()||'Spur '+(it+1);this.refreshTracks();this.change();};
      const patch=tr.events.find(e=>e.type==='on');
      el(h,'span',tr.events.length?(p.sounds[patch?.sound]?.name||'Schlagzeug')+' · '+((tr.length||p.bars*4)/4)+' Takte':'Bereit für den ersten Take','studio-clip-info');
      button(h,take?.active?'■ Take beenden':take?'◷ Abbrechen':tr.events.length?'● Overdub':'● Aufnehmen',guard(this,()=>this.recordToggle()),'studio-rec');
      const play=button(h,tr.playing?'Clip ein':'Clip aus',()=>{tr.playing=!tr.playing;this.stopTrackSound(it);this.refreshTracks();this.change();});play.setAttribute('aria-pressed',String(tr.playing));
      for (const [k,name] of [['mute','Mute'],['solo','Solo']]){
        const n=button(h,name,()=>{tr[k]=!tr[k];this.mixer?.volume();p.tracks.forEach((v,j)=>{if(trackLevel(p,'t'+j)===0)this.clearView('t'+j);});this.refreshTracks();this.change();});n.setAttribute('aria-pressed',String(tr[k]));
      }
      slider(h,'Spurpegel',tr.volume,0,1,.01,v=>{tr.volume=v;this.mixer?.volume();this.change();});
      const u=button(h,'↶ Undo',()=>this.undo(it));u.disabled=!this.histories[it].length||!!take;
      const clear=button(h,'Spur leeren',()=>this.clear(it));clear.disabled=!tr.events.length||!!take;
    }
    this.updateReadout();
  };
  Studio.prototype.updateReadout=function(){
    const ui=this.ui;if(!ui.readout)return;
    const beat=this.running?this.clockBeat():0, len=this.project.bars*4,rel=((beat%len)+len)%len,bar=Math.floor(rel/4)+1;
    const pos=(beat<0?'Einzähler '+Math.ceil(-beat):'Takt '+bar+' / '+this.project.bars+'  ·  Zählzeit '+(Math.floor(rel%4)+1));
    const name=this.take?(this.take.active?'Aufnahme · noch '+Math.max(1,Math.ceil(this.take.end-beat))+' Schläge':'Wartet auf Aufnahme · '+Math.max(1,Math.ceil(this.take.start-beat))+' Schläge'):this.running?'Wiedergabe':'Bereit';
    const msg=name+'  /  '+pos;
    if(ui.readout.textContent!==msg)ui.readout.textContent=msg;
    if(ui.progress)ui.progress.value=beat<0?0:rel/len;
    if(ui.transport)ui.transport.textContent=this.running?'■ Stopp':'▶ Wiedergabe';
    if(ui.tempo&&document.activeElement!==ui.tempo)ui.tempo.value=this.tempo;
    const step=this.running&&beat>=0?Math.floor(rel*4)%16:-1;
    if(step!==ui.lit){ui.lit=step;ui.drumSteps?.forEach((row)=>row.forEach((cell,j)=>cell.classList.toggle('now',j===step)));}
  };
  Studio.prototype.mount=function(host){
    this.panel=host;host.replaceChildren();this.ui={};const ui=this.ui,p=this.project;host.classList.add('studio-panel');
    const top=panel(host,'Transport');const row=el(top,'div',null,'studio-controls');
    ui.transport=button(row,'▶ Wiedergabe',guard(this,()=>this.running?this.stop():this.play()),'primary');
    ui.tempo=number(row,'Tempo · BPM',this.tempo,30,300,.1,v=>this.setTempo(v));
    select(row,'Loop / Export · Takte',[...new Set([1,2,4,8,12,16,p.bars])].sort((a,b)=>a-b),p.bars,v=>{
      this.stop();p.tracks.forEach(t=>{if(t.events.length&&!t.length)t.length=p.bars*4;});p.bars=Number(v);this.refresh();this.change();});
    select(row,'Einzähler',[[0,'Aus'],[1,'1 Takt'],[2,'2 Takte']],p.countIn,v=>{p.countIn=+v;this.change();});
    select(row,'Quantisierung',[[0,'Frei'],[.25,'1/16'],[.5,'1/8'],[1,'1/4']],p.quantize,v=>{p.quantize=+v;this.change();});
    checkbox(row,'Metronom',p.metronome,v=>{p.metronome=v;this.change();});
    ui.readout=el(top,'div',null,'studio-readout');ui.progress=el(top,'progress');ui.progress.max=1;ui.progress.setAttribute('aria-label','Position im Loop');
    const tracks=panel(host,'Loopspuren');ui.tracks=el(tracks,'div');ui.detail=el(tracks,'div',null,'studio-controls studio-detail');
    el(tracks,'p','Jeder Take speichert gespielte Tonhöhen, Stickwechsel, Anschlagstärke, Regler und seinen Klang. Ein Tonartwechsel gilt für das Livespiel. Vorhandene Clips behalten ihre Taktlänge.','studio-help');
    this.drawDrums(panel(host,'Drumcomputer'));this.drawSequence(panel(host,'Akkordsequenzer'));
    const files=panel(host,'Projekt & Export'),fr=el(files,'div',null,'studio-controls');
    const title=el(label(fr,'Projekttitel'),'input');title.type='text';title.value=p.title;title.maxLength=80;title.onchange=()=>{p.title=title.value.trim()||'Mein Set';this.change();};
    button(fr,'Projekt speichern',()=>{saveFile(new Blob([JSON.stringify(this.saveProject())],{type:'application/json'}),this.fileName()+'.pocketsynth.json');this.msg('Projektpaket mit Klängen und Samples ist bereit.');});
    const file=el(fr,'input');file.type='file';file.accept='.json,.pocketsynth,application/json';file.hidden=true;
    file.onchange=guard(this,async()=>{if(!file.files.length)return;const data=JSON.parse(await file.files[0].text());this.loadProject(data);this.beforeDemo=null;this.msg('Projekt geöffnet · '+this.project.title);});
    button(fr,'Projekt öffnen',()=>file.click());
    button(fr,'WAV · Loop',guard(this,()=>this.exportWav(false)));button(fr,'WAV · mit Ausklang',guard(this,()=>this.exportWav(true)));
    el(files,'p','Stereo-PCM · 48 kHz / 16 Bit. Der Loop enthält eine vorgerenderte Runde für nahtlose Effektübergänge. Mit Ausklang beginnt die Aufnahme in Stille.','studio-help');
    this.refreshTracks();this.updateReadout();
  };
  Studio.prototype.drawDrums=function(sec){
    const d=this.project.drums, top=el(sec,'div',null,'studio-controls'),ui=this.ui;
    checkbox(top,'Beat aktiv',d.enabled,v=>{d.enabled=v;if(!v)this.killBus('drums');this.change();});
    select(top,'Kit',['Electro','House','Lo-Fi','Funk'],d.kit,v=>{d.kit=v;this.change();});
    select(top,'Groove',Object.keys(grooves),d.groove,v=>{setGroove(d,v);this.refresh();this.change();});
    slider(top,'Beatpegel',d.volume,0,1,.01,v=>{d.volume=v;this.mixer?.volume();this.change();});
    const edit=checkbox(top,'Schritte bearbeiten',this.editSteps||false,v=>{this.editSteps=v;});
    const scroll=el(sec,'div',null,'studio-scroll'),grid=el(scroll,'div',null,'studio-drum-grid');ui.drumSteps=[];
    let active=this.drumSelection||[0,0];this.drumSelection=active;
    const vRow=el(sec,'div',null,'studio-controls studio-step-editor');
    const info=el(vRow,'strong');
    let velo,accent;
    function paint(){
      ui.drumSteps.forEach((row,i)=>row.forEach((cell,j)=>{
        const v=d.pattern[i][j],a=d.accents[i][j];cell.classList.toggle('hit',!!v);cell.classList.toggle('accent',!!v&&!!a);cell.classList.toggle('selected',i===active[0]&&j===active[1]);
        cell.setAttribute('aria-pressed',String(!!v));cell.title=drumNames[i]+' · '+(j+1)+' · Velocity '+v+(a?' · Akzent':'');
      }));
      const [i,j]=active;info.textContent=drumNames[i]+' · Schritt '+(j+1);if(velo)velo.value=d.pattern[i][j];if(accent)accent.checked=!!d.accents[i][j];
    }
    el(grid,'span','Bank B','studio-grid-label');for(let j=0;j<16;j++)el(grid,'span',String(j+1),'studio-grid-label');
    drumNames.forEach((name,i)=>{
      button(grid,(i+1)+' '+name,guard(this,async()=>{const eng=await this.api.getAudio(),v=.85;
        eng.drum(i,v,eng.ctx.currentTime,d.kit,d.samples[i]);this.recordEvent({type:'drum',index:i,velocity:v,kit:d.kit,sample:d.samples[i]});}),'studio-sound');
      const row=[];for(let j=0;j<16;j++){
        const cell=button(grid,'',()=>{active=this.drumSelection=[i,j];if(!edit.checked)d.pattern[i][j]=d.pattern[i][j]?0:90;paint();this.change();},'studio-step');
        cell.setAttribute('aria-label',name+' · Schritt '+(j+1));row.push(cell);
      }ui.drumSteps.push(row);
    });
    velo=number(vRow,'Velocity · 0–127',90,0,127,1,v=>{d.pattern[active[0]][active[1]]=Math.round(v);paint();this.change();});
    accent=checkbox(vRow,'Akzent',false,v=>{d.accents[active[0]][active[1]]=v;paint();this.change();});
    button(vRow,'Sample aus Klanglabor zuweisen',()=>{const p=this.api.getPreset();
      if(!p?.sample?.data){this.msg('Lade zuerst im Klanglabor eine WAV-Datei oder nimm ein Sample auf.');return;}
      this.setDrumSample(active[0],p);this.msg('Sample auf '+drumNames[active[0]]+' · '+p.sample.name);});
    button(vRow,'Kitsound verwenden',()=>{delete d.samples[active[0]];this.msg('Kitsound auf '+drumNames[active[0]]);this.change();});paint();
  };
  Studio.prototype.drawSequence=function(sec){
    const seq=this.project.sequencer, row=el(sec,'div',null,'studio-controls');
    const usePatch=()=>{seq.sound=this.register(this.api.getPreset());seq.keySettings=clone(this.api.getSettings());this.killBus('seq');this.change();};
    checkbox(row,'Sequenz aktiv',seq.enabled,v=>{if(!seq.sound)usePatch();seq.enabled=v;if(!v)this.killBus('seq');this.change();});
    button(row,'Liveklang und Tonart übernehmen',()=>{usePatch();this.refresh();});
    slider(row,'Sequenzpegel',seq.volume,0,1,.01,v=>{seq.volume=v;this.mixer?.volume();this.change();});
    const cur=seq.sound&&this.project.sounds[seq.sound];el(row,'span',cur?.name||'Aktueller Liveklang','studio-clip-info');
    const list=el(sec,'div',null,'studio-sequence');seq.steps.forEach((step,i)=>{
      const line=el(list,'div',null,'studio-seq-step');el(line,'b',String(i+1).padStart(2,'0'));
      const changed=()=>{this.killBus('seq');this.change();};
      select(line,'Stufe',[1,2,3,4,5,6,7],step.degree,v=>{step.degree=+v;changed();});
      select(line,'Stickfarbe',[['C','Mitte'],['E','Rechts'],['SE','Rechts unten'],['W','Links'],['SW','Links unten'],['N','Oben'],['NE','Rechts oben'],['NW','Links oben'],['S','Unten']],step.direction||'C',v=>{step.direction=v;changed();});
      number(line,'Schläge',step.beats,.25,32,.25,v=>{step.beats=v;changed();});checkbox(line,'Pause',step.rest,v=>{step.rest=v;changed();});
      const del=button(line,'×',()=>{seq.steps.splice(i,1);changed();this.refresh();});del.title='Sequenzschritt entfernen';
    });
    const add=button(sec,'+ Schritt',()=>{seq.steps.push({degree:1,beats:4,rest:false,direction:'C'});this.killBus('seq');this.refresh();this.change();});add.disabled=seq.steps.length>=64;
  };
  PS.Studio=Studio;
})();
