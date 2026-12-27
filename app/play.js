/* Browser entry point. Keyboard, touch and MIDI share the same performance state. */
(() => {
  'use strict';
  const P=window.PS, $=id=>document.getElementById(id);
  const clone=structuredClone, clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
  const settings={...clone(P.harmonyDefaults),master:.82};
  let preset=clone(P.presets[0]), engine=null, audioPromise=null, studio, midi, harmonyUI, soundUI;
  let page='play',bank='A',direction='C',position=[0,0],latch=false,pedal=false,lastVoicing=null;
  let phrase=null, sounding=null, playback=null, releaseView=null, currentMode='free',seq=0;
  const pads=new Map(), melody=new Map(), depressed=new Set(), drumTimers=new Map();
  const drumNames=['Kick','Snare','Clap','Hi-Hat zu','Hi-Hat offen','Perc 1','Perc 2','Tom'];
  const nextId=prefix=>prefix+'-'+(++seq);
  const buttons=new Map(),keys=new Map();
  const directions={NW:[-1,1],N:[0,1],NE:[1,1],W:[-1,0],C:[0,0],E:[1,0],SW:[-1,-1],S:[0,-1],SE:[1,-1]};
  let toastTimer;
  function notify(s){ $('toast').textContent=s;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3200); }
  function guard(f){return (...args)=>Promise.resolve().then(()=>f(...args)).catch(e=>notify(e.message||String(e)))}
  function showPage(id){
    page=id;for(const p of document.querySelectorAll('.page'))p.hidden=p.id!=='page-'+id;
    for(const n of document.querySelectorAll('.nav')){n.classList.toggle('current',n.dataset.page===id);if(n.dataset.page===id){$('page-title').textContent=n.textContent.slice(1).trim();$('crumb').textContent=$('page-title').textContent}}
    if(id==='harmony')harmonyUI?.refresh();if(id==='sound')soundUI?.refresh?.();
    window.scrollTo(0,0);
  }
  for(const n of document.querySelectorAll('.nav'))n.onclick=()=>showPage(n.dataset.page);
  function audioLabel(){
    const active=engine?.ctx.state==='running';$('audio').lastElementChild.textContent=active?'Audio aktiv':'Audio starten';
    $('audio-detail').textContent=active?'Audio aktiv · '+engine.ctx.sampleRate.toLocaleString('de-DE')+' Hz · Stereo. Die Ausgänge können während des Spielens gewechselt werden.':'Die erste Spielgeste aktiviert die Windows-Standardausgabe.';
  }
  async function getAudio(){
    if(audioPromise)return audioPromise;
    if(engine?.ctx.state==='running')return engine;
    audioPromise=(async()=>{
      if(!engine){const ctx=new AudioContext({latencyHint:'interactive'});engine=new P.Engine(ctx);engine.preload(preset);ctx.onstatechange=audioLabel;}
      await engine.ctx.resume();if(engine.ctx.state!=='running')throw Error('Audioausgabe pausiert. In MIDI & Audio die Windows-Standardausgabe wählen und Audio aktivieren.');
      engine.setTempo(studio?.tempo||140);engine.masterVolume(settings.master);audioLabel();return engine;
    })();
    try{return await audioPromise}catch(e){notify('Audio konnte nicht starten. Windows-Ausgabegerät prüfen. '+e.message);throw e}finally{audioPromise=null}
  }
  async function speakers(){await getAudio();const devices=await navigator.mediaDevices.enumerateDevices(),s=$('speaker');s.replaceChildren(new Option('Windows-Standardausgabe',''));for(const d of devices.filter(d=>d.kind==='audiooutput'&&d.deviceId&&d.deviceId!=='default'))s.add(new Option(d.label||'Audioausgang '+s.length,d.deviceId));if(!devices.some(d=>d.kind==='audiooutput'))notify('Kein Audioausgang gemeldet. Lautsprecher oder Kopfhörer in Windows aktivieren und erneut suchen.');else if(!engine.ctx.setSinkId)notify('Ausgang in den Windows-Soundeinstellungen wählen.');}
  $('audio').onclick=$('audio-settings').onclick=guard(getAudio);$('speakers').onclick=guard(speakers);
  $('speaker').onchange=guard(async()=>{await getAudio();if(!engine.ctx.setSinkId)throw Error('Bitte die Standardausgabe in Windows ändern.');await engine.ctx.setSinkId($('speaker').value);notify('Audioausgabe gewechselt.');});
  const knobDefs=[
    ['cutoff','Helligkeit',80,16000,'Hz',true],['resonance','Resonanz',.15,12,'Q',true],
    ['attack','Attack',.003,4,'s',true],['release','Release',.015,8,'s',true],
    ['tremolo','Tremolo',0,1,'%'],['glide','Glide',0,2,'s'],['reverb','Hall',0,1,'%'],['master','Pegel',0,1,'%']
  ];
  const knobUI=[];let knobTimer;
  function knobValue(i){return i===7?settings.master:preset[knobDefs[i][0]];}
  function scaled(i,n){const [,,lo,hi,,log]=knobDefs[i];return log?lo*(hi/lo)**n:lo+(hi-lo)*n;}
  function normalized(i){const [,,lo,hi,,log]=knobDefs[i],v=clamp(Number(knobValue(i)??lo),lo,hi);return log?Math.log(v/lo)/Math.log(hi/lo):(v-lo)/(hi-lo);}
  function pretty(v,unit){if(unit==='%')return Math.round(v*100)+' %';if(unit==='Hz')return v>=1000?(v/1000).toFixed(2)+' kHz':Math.round(v)+' Hz';if(unit==='s')return v>=1?v.toFixed(2)+' s':Math.round(v*1000)+' ms';return v.toFixed(2)+' Q'}
  function drawKnobs(){knobUI.forEach(({dial,range,out},i)=>{const n=normalized(i);dial.style.setProperty('--fill',n*280+'deg');dial.style.setProperty('--turn',(-140+280*n)+'deg');range.value=Math.round(n*1000);out.textContent=pretty(knobValue(i),knobDefs[i][4]);})}
  function applyKnob(index,n,physical){
    if(!knobDefs[index])return;const [k,name,,,unit]=knobDefs[index],v=scaled(index,clamp(n));
    if(k==='master'){settings.master=v;engine?.masterVolume(v)}else{
      preset={...preset,[k]:v};scheduleProfile();if(phrase?.id)emit({type:'param',id:phrase.id,key:k,value:v});
      if(!settings.melodyPreset)for(const m of melody.values())if(m.started)emit({type:'param',id:m.id,key:k,value:v});
    }
    drawKnobs();$('macro-scope').textContent=(physical!=null?'K'+(physical+1)+' · ':'')+name+' '+pretty(v,unit)+' · '+(k==='master'?'Master':'Live');
    clearTimeout(knobTimer);knobTimer=setTimeout(()=>{$('macro-scope').textContent='K1 — K8'},2200);
    if(page==='sound')soundUI?.refresh?.();
  }
  function buildKnobs(){knobDefs.forEach(([key,name],i)=>{
    const box=document.createElement('label');box.className='knob';const dial=document.createElement('i');dial.className='dial';
    const label=document.createElement('span');label.textContent=name;const out=document.createElement('output'),range=document.createElement('input');range.type='range';range.min=0;range.max=1000;range.setAttribute('aria-label','K'+(i+1)+' '+name);range.oninput=()=>applyKnob(i,+range.value/1000);
    box.append(dial,label,out,range);$('knobs').append(box);knobUI.push({dial,range,out});
  });drawKnobs();}
  function emit(e,time=engine?.ctx.currentTime){
    if(!engine)return;const t=time??engine.ctx.currentTime;
    if(e.type==='on'){engine.on(e.id,e.notes,e.bass,e.preset,e.velocity,t,e.opts);external(e.id,e.notes,e.preset.bassOn?e.bass:null,e.velocity,t)}
    if(e.type==='update'){engine.update(e.id,e.notes,e.bass,t,e.velocity);external(e.id,e.notes,preset.bassOn?e.bass:null,e.velocity||.8,t)}
    if(e.type==='off'){engine.off(e.id,t);external(e.id,[],null,0,t)}
    if(e.type==='param')engine.param(e.id,e.key,e.value,t);
    if(e.type==='drum')engine.drum(e.index,e.velocity,t,e.kit,e.sample);
    studio?.recordEvent(e,t);
  }
  const outboundTimers=new Set();
  function external(id,notes,bass,vel,t){const run=()=>{if(notes.length)midi?.outputOn(id,bass==null?notes:[...notes,bass],vel);else midi?.outputOff(id)};const ms=(t-engine.ctx.currentTime)*1000;if(ms>5){const timer=setTimeout(()=>{outboundTimers.delete(timer);run()},ms);outboundTimers.add(timer)}else run();}
  function effective(entry){const h=entry.fixed||P.harmony(entry.n,direction,{...settings,previous:lastVoicing});return h}
  function releasePhrase(){if(phrase?.id){emit({type:'off',id:phrase.id});if(sounding)releaseView={...sounding,until:engine.ctx.currentTime+preset.release}}phrase=null;sounding=null;}
  function syncChord(force=false){
    const entry=[...pads.values()].at(-1);
    if(!entry||!engine||engine.ctx.state!=='running'){if(!entry)releasePhrase();drawPlay();return}
    const h=effective(entry);if(!h.active&&!entry.fixed){releasePhrase();drawPlay();return}
    const mode=settings.mode,pulsed=mode==='arp'||mode==='repeat';
    const ns=mode==='lead'?[h.root??h.notes[0]]:h.notes,bass=preset.bassOn&&mode!=='lead'?h.bass:null;
    sounding={...h,name:mode==='lead'?P.contextName(ns[0],settings):h.name,notes:preset.mono?ns.slice(0,1):ns,bass,pad:entry.n};
    const changed=!phrase||phrase.mode!==mode||force;
    if(changed){
      if(phrase?.id)emit({type:'off',id:phrase.id});
      phrase={mode,id:pulsed?null:nextId('chord'),step:0,rand:(+settings.seed||173)>>>0,
        next:Math.ceil((studio.clockBeat()-0.012)*settings.rate),played:ns.slice(),lastNotes:null};
      if(!pulsed){
        const strum=(mode==='strumUp'?1:mode==='strumDown'?-1:0)*settings.strumMs/1000;
        emit({type:'on',id:phrase.id,notes:ns,bass,preset,velocity:entry.vel,opts:{strum}});
        if(mode==='lead'&&settings.stickMode==='lead')leadStick(...position);
      }
    }else if(phrase.id && (JSON.stringify(phrase.lastNotes)!==JSON.stringify(ns)||phrase.bass!==bass||entry.vel!==phrase.vel)){
      emit({type:'update',id:phrase.id,notes:ns,bass,velocity:entry.vel});
    }
    phrase.played=[...phrase.played.filter(n=>ns.includes(n)),...ns.filter(n=>!phrase.played.includes(n))];
    phrase.lastNotes=ns.slice();phrase.bass=bass;phrase.vel=entry.vel;lastVoicing=ns.slice();drawPlay();
  }
  function pulseClock(){
    if(!engine||!phrase||!['arp','repeat'].includes(phrase.mode)||!sounding)return;
    const now=engine.ctx.currentTime,rate=Number(settings.rate),k=phrase;
    const current=studio.clockBeat(now)*rate;
    if(k.next<current-1||k.next>current+rate*2)k.next=Math.ceil(current);
    for(let i=0;i<4;i++){const beat=(k.next+(k.next%2?Number(settings.swing):0))/rate;
      const start=studio.timeAt(beat);if(start>now+.035)break;
      const t=Math.max(now,start),id=nextId('pulse');let notes=sounding.notes,bass=sounding.bass;
      if(k.mode==='arp'){
        const base=settings.arpOrder==='played'?k.played:notes.slice().sort((a,b)=>a-b);
        let line=Array.from({length:settings.arpOctaves},(_,o)=>base.map(n=>n+12*o)).flat();
        if(settings.arpOrder==='down')line.reverse();if(settings.arpOrder==='updown'&&line.length>2)line.push(...line.slice(1,-1).reverse());
        k.rand=(Math.imul(k.rand,1664525)+1013904223)>>>0;
        notes=[line[settings.arpOrder==='random'?Math.floor(k.rand/4294967296*line.length):k.step%line.length]];bass=null;
      }
      const duration=60/studio.tempo/rate*settings.arpGate;
      const patch={...preset,attack:Math.min(preset.attack,duration*.18),release:Math.min(preset.release,duration*.42)};
      emit({type:'on',id,notes,bass,preset:patch,velocity:k.vel,opts:{}},t);
      emit({type:'off',id},t+duration);k.pulseNotes=notes;k.step++;k.next++;drawReadout();
    }
  }
  setInterval(pulseClock,14);
  function padOn(n,b,v=.8,src='pad-'+n){
    if(b==='B'){flashPad(n);getAudio().then(()=>emit({type:'drum',index:n-1,velocity:v,kit:studio.currentKit(),sample:studio.drumSample(n-1)})).catch(()=>{});return}
    if(n===8){guard(()=>studio.recordToggle())();return}
    if(!P.harmony(n,direction,settings).active)return;
    const prior=pads.get(src);if(prior?.held)return;
    if((latch||settings.mode==='drone')&&prior){pads.delete(src);syncChord();return}
    if(latch||settings.mode==='drone')for(const [id,p] of pads)if(!p.held)pads.delete(id);
    pads.delete(src);pads.set(src,{n,vel:v,held:true});drawPlay();
    if(engine?.ctx.state==='running')syncChord();else getAudio().then(()=>{if(pads.has(src))syncChord()}).catch(()=>{pads.delete(src);drawPlay()});
  }
  function padOff(n,b,src='pad-'+n){if(b!=='A'||n===8)return;const p=pads.get(src);if(!p)return;p.held=false;if(!pedal&&!latch&&settings.mode!=='drone')pads.delete(src);syncChord();}
  function melodyOn(note,v=.8,src='note-'+note){
    if(melody.get(src)?.held)return;if(melody.has(src))releaseMelody(src);
    const pitch=P.melodyNote(note,settings),m={id:nextId('lead'),note,pitch,held:true,started:false};melody.set(src,m);drawPlay();
    const start=()=>{if(melody.get(src)!==m)return;const patch=P.presets.find(p=>p.id===settings.melodyPreset)||preset;
      m.started=true;emit({type:'on',id:m.id,notes:[pitch],bass:null,preset:patch,velocity:v,opts:{}});
      if(settings.stickMode==='lead')leadStick(...position);};
    if(engine?.ctx.state==='running')start();else getAudio().then(start).catch(()=>releaseMelody(src));
  }
  function releaseMelody(src){const m=melody.get(src);if(m?.started)emit({type:'off',id:m.id});melody.delete(src);drawPlay();}
  function melodyOff(note,src='note-'+note){const m=melody.get(src);if(!m)return;m.held=false;if(!pedal)releaseMelody(src);}
  function sustain(on){pedal=on;if(!on){for(const [id,m] of melody)if(!m.held)releaseMelody(id);if(!latch&&settings.mode!=='drone')for(const [id,p] of pads)if(!p.held)pads.delete(id);syncChord();}}
  function leadStick(x,y){
    const ids=[...melody.values()].filter(m=>m.started).map(m=>m.id);
    if(phrase?.mode==='lead'&&phrase.id)ids.push(phrase.id);
    for(const id of ids){emit({type:'param',id,key:'bend',value:settings.leadBend?x*2:0});emit({type:'param',id,key:'mod',value:settings.leadMod?Math.abs(y):0})}
  }
  function stick(dir,x,y){const pos=directions[dir]||directions.C;position=[x??pos[0],y??pos[1]];
    if(settings.stickMode==='lead'){direction='C';leadStick(...position)}else{direction=dir;if(pads.size)syncChord();}
    drawStick();drawPlay();
  }
  function stopLive(){
    for(const id of outboundTimers)clearTimeout(id);outboundTimers.clear();
    releasePhrase();releaseView=null;for(const id of melody.keys())releaseMelody(id);pads.clear();depressed.clear();pedal=false;lastVoicing=null;direction='C';position=[0,0];playback=null;midi?.outputPanic();drawStick();drawPlay();
  }
  function panic(){stopLive();studio.panic();soundUI?.panic?.();engine?.panic();setMode('free');notify('Alle Töne aus.');}
  function disconnect(port){if(!port)return;for(const id of pads.keys())if(id.includes(port))pads.delete(id);for(const id of melody.keys())if(id.includes(port))releaseMelody(id);sustain(false);stick('C');}
  function flashPad(n){if(bank!=='B')return;const b=buttons.get(n);b.classList.add('down');clearTimeout(drumTimers.get(n));drumTimers.set(n,setTimeout(()=>{drumTimers.delete(n);drawPlay()},140))}
  function drawStick(){const [x,y]=position;$('stick-cap').style.left=(50+x*34)+'%';$('stick-cap').style.top=(50-y*33)+'%';
    for(const node of $('stick-labels').children){const d=node.dataset.dir;node.classList.toggle('lit',d===direction);node.textContent=settings.stickMode==='lead'?(directions[d][0]===0?'Mod':directions[d][1]===0?'Bend':'·'):P.directionLabel(d,settings);}
    $('stick-mode').textContent=settings.stickMode==='lead'?'LEAD':'AKKORD';$('stick-value').textContent=settings.stickMode==='lead'?'Bend '+(settings.leadBend?2*x:0).toFixed(1)+' HT · Mod '+Math.round(settings.leadMod?100*Math.abs(y):0)+' %':P.directionLabel(direction,settings);}
  function buildStick(){
    for(const [d,[x,y]] of Object.entries(directions)){if(d==='C')continue;const s=document.createElement('span');s.className='dir-label';s.dataset.dir=d;s.style.left=(50+x*35)+'%';s.style.top=(50-y*36)+'%';$('stick-labels').append(s)}
    const st=$('stick');let pid=null;const move=e=>{const r=st.getBoundingClientRect(),x=clamp((e.clientX-r.left-r.width/2)/(r.width*.34),-1,1),y=clamp((r.top+r.height/2-e.clientY)/(r.height*.33),-1,1);stick(P.stickDirection(x,y,direction),x,y)};
    st.onpointerdown=e=>{pid=e.pointerId;st.setPointerCapture(pid);move(e)};st.onpointermove=e=>{if(pid===e.pointerId)move(e)};st.onpointerup=st.onpointercancel=st.onlostpointercapture=e=>{if(pid===e.pointerId){pid=null;stick('C')}};
    drawStick();
  }
  let transportState='';
  function drawReadout(){
    const entry=[...pads.values()].at(-1),tail=releaseView&&engine&&engine.ctx.currentTime<releaseView.until?releaseView:null;
    const h=sounding||playback||tail||effective(entry||{n:2});
    const active=!!(sounding||playback||tail);let displayNotes=phrase?.pulseNotes&&sounding?phrase.pulseNotes:h.notes;
    const mnotes=Array.from(melody.values(),m=>m.pitch);
    if(!active&&mnotes.length)displayNotes=[];
    const ns=[...new Set([...(displayNotes||[]),...mnotes])];
    const nameNote=n=>P.contextName(n,settings,true);
    $('chord-state').textContent=sounding?'LIVE · PAD '+sounding.pad:playback?'LOOP · WIEDERGABE':tail?'RELEASE · AUSKLANG':mnotes.length?'LIVE · MELODIE':'VORSCHAU · PAD 2';
    $('chord-name').textContent=!active&&mnotes.length?P.noteName(mnotes.at(-1),settings.international):h.name;
    $('chord-notes').textContent=ns.map(nameNote).join(' · ')+(active&&h.bass!=null?' / '+nameNote(h.bass):'');
  }
  function drawPlay(){
    drawReadout();
    for(const [n,b] of buttons){const drum=bank==='B',rec=n===8&&!drum;const ch=!drum&&!rec?P.harmony(n,direction,{...settings,voiceLeading:false}):null;
      b.disabled=!!ch&&!ch.active;b.classList.toggle('rec-pad',rec);b.classList.toggle('prompt',!drum&&n===2);
      const isOn=drum?drumTimers.has(n):rec?transportState==='rec':Array.from(pads.values()).some(p=>p.n===n);b.classList.toggle('down',isOn);
      b.firstChild.firstChild.textContent='PAD '+String(n).padStart(2,'0');b.firstChild.lastChild.textContent=rec?'SPACE':drum?String(n):ch.active?ch.degreeLabel:'–';
      b.lastChild.textContent=drum?drumNames[n-1]:rec?(transportState==='rec'?'● Aufnahme':transportState==='wait'?'◷ Wartet':'● Rec'):ch.active?ch.name:'Frei';}
    for(const [n,b] of keys)b.classList.toggle('down',[...melody.values()].some(m=>m.note===n));
    $('bank-a').classList.toggle('active',bank==='A');$('bank-b').classList.toggle('active',bank==='B');
    $('hint').textContent=bank==='A'?'Halte Pad 2 und bewege den Stick nach rechts':'Bank B · Drums mit 1–8 spielen. Leertaste nimmt den Take auf.';
    $('key-display').textContent=P.noteName(settings.key,settings.international)+'-'+P.scaleName(settings.scale).split(' · ')[0];
    $('tempo-jump').textContent=(studio?.tempo||140)+' BPM';$('preset-title').textContent=preset.name;
    const ix=P.presets.findIndex(p=>p.id===preset.id);$('preset-index').textContent=ix<0?'EIGEN':String(ix+1).padStart(2,'0')+' / '+P.presets.length;
  }
  function buildPads(){for(const n of [5,6,7,8,1,2,3,4]){
    const b=document.createElement('button');b.className='pad';b.innerHTML='<span class="pad-top"><span></span><em></em></span><strong></strong>';b.dataset.pad=n;
    let activeBank;const src='screen-pad-'+n;
    b.onpointerdown=e=>{activeBank=bank;b.setPointerCapture(e.pointerId);padOn(n,activeBank,e.pressure>.05&&e.pointerType==='pen'?e.pressure:.85,src)};
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>{if(activeBank){padOff(n,activeBank,src);activeBank=null}};
    b.onclick=e=>{if(e.detail===0&&!activeBank){padOn(n,bank,.85,src);setTimeout(()=>padOff(n,bank,src),500)}};
    buttons.set(n,b);$('pads').append(b);
  }}
  const computerNotes={KeyY:48,KeyS:49,KeyX:50,KeyD:51,KeyC:52,KeyV:53,KeyG:54,KeyB:55,KeyH:56,KeyN:57,KeyJ:58,KeyM:59,
    KeyQ:60,KeyA:61,KeyW:62,KeyF:63,KeyE:64,KeyR:65,KeyK:66,KeyT:67,KeyL:68,KeyZ:69,Semicolon:70,KeyU:71,KeyI:72};
  const printed={KeyY:'Z',KeyZ:'Y',Semicolon:'Ö'};
  function buildKeyboard(){let white=0;for(let n=48;n<=72;n++){const black=[1,3,6,8,10].includes(n%12),b=document.createElement('button');b.className='key'+(black?' black':'');
    b.style.left=((white-(black?.31:0))/15*100)+'%';b.style.width=((black?.62:1)/15*100)+'%';
    const code=Object.keys(computerNotes).find(k=>computerNotes[k]===n);b.textContent=code?(printed[code]||code.slice(3)):'';b.title=P.noteName(n,false,true)+(b.textContent?' · '+b.textContent:'');
    const src='screen-key-'+n;b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);melodyOn(n,.84,src)};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>melodyOff(n,src);b.onclick=e=>{if(e.detail===0){melodyOn(n,.8,src);setTimeout(()=>melodyOff(n,src),350)}};
    keys.set(n,b);$('keyboard').append(b);if(!black)white++;
  }}
  const pressedBank=new Map();
  function arrowDirection(){const x=Number(depressed.has('ArrowRight'))-Number(depressed.has('ArrowLeft')),y=Number(depressed.has('ArrowUp'))-Number(depressed.has('ArrowDown'));stick(P.stickDirection(x,y,direction),x,y);}
  window.addEventListener('keydown',e=>{
    if(e.code==='Escape'){if($('guide').open){$('guide').close();return}panic();return}
    if(e.ctrlKey||e.altKey||e.metaKey||e.target.closest('input,textarea,select,[contenteditable=true]')||$('guide').open)return;
    const k=e.code,num=/^Digit([1-8])$/.exec(k);
    if(!(num||computerNotes[k]!=null||k.startsWith('Arrow')||k==='Space'))return;
    e.preventDefault();if(e.repeat||depressed.has(k))return;depressed.add(k);
    if(num){pressedBank.set(k,bank);padOn(+num[1],bank,.85,'kbd-'+k)}
    else if(k==='Space')guard(()=>studio.recordToggle())();
    else if(k.startsWith('Arrow'))arrowDirection();else melodyOn(computerNotes[k],.84,'kbd-'+k);
  });
  window.addEventListener('keyup',e=>{const k=e.code;if(!depressed.delete(k))return;
    if(pressedBank.has(k)){padOff(+k.at(-1),pressedBank.get(k),'kbd-'+k);pressedBank.delete(k)}
    else if(k.startsWith('Arrow'))arrowDirection();else if(computerNotes[k]!=null)melodyOff(computerNotes[k],'kbd-'+k);
  });
  window.addEventListener('blur',()=>{stopLive();pressedBank.clear()});
  function selectBank(b){bank=b;drawPlay()}
  $('bank-a').onclick=()=>selectBank('A');$('bank-b').onclick=()=>selectBank('B');
  $('latch').onclick=()=>{latch=!latch;$('latch').setAttribute('aria-pressed',String(latch));if(!latch)sustain(pedal);};
  function setPreset(p,live=false){
    if(!p)return;const old=preset;preset=clone(p);engine?.preload(preset);scheduleProfile();
    if(live&&phrase?.id){for(const [key,val] of Object.entries(preset))if(typeof val!=='object'&&val!==old[key])emit({type:'param',id:phrase.id,key,value:val});}
    else if(pads.size)syncChord(true);
    midi?.targets(knobDefs.map((_,i)=>normalized(i)));drawKnobs();drawPlay();
  }
  async function preview(p){await getAudio();const t=engine.ctx.currentTime;const id=nextId('preview');engine.on(id,[59,62,66,69,73],35,p,.80,t);engine.update(id,[66,69,73,76],42,t+.84);engine.off(id,t+1.65);}
  function applySettings(s){Object.assign(settings,clone(P.harmonyDefaults),{master:.82},s||{});engine?.masterVolume(settings.master);harmonyUI?.refresh();drawKnobs();drawStick();drawPlay();}
  function onSettings(key){if(key==='mode'){for(const [id,p] of pads)if(!p.held&&!pedal&&!latch)pads.delete(id);}
    if(key==='stickMode'){direction='C';position=[0,0];leadStick(0,0)}if(key==='leadBend'||key==='leadMod')leadStick(...position);syncChord(key==='mode'||key==='rate');drawStick();}
  function eventView(e){
    if(!e||e.type==='clear'){playback=null;drawPlay();return}
    if(e.type==='off'&&playback?.id===e.id){playback=null;drawPlay();return}
    if(!Array.isArray(e.notes)||e.notes.length<2)return;
    const sorted=e.notes.map(n=>n%12).sort((a,b)=>a-b).join(',');
    let found=null;for(let n=1;n<=7&&!found;n++)for(const d of ['C','SE','E','SW','W','N','S','NW','NE']){
      const h=P.harmony(n,d,{...settings,voiceLeading:false});if(h.active&&h.notes.map(a=>a%12).sort((a,b)=>a-b).join(',')===sorted){found=h;break}}
    playback={id:e.id,name:found?.name||P.noteName(e.notes[0],settings.international),notes:e.notes,bass:e.bass??null};drawPlay();
  }
  studio=new P.Studio({getAudio,getEngine:()=>engine,getPreset:()=>preset,getSettings:()=>settings,applySettings,getProfile:()=>midi?.getProfile(),applyProfile:p=>{if(p)midi?.setProfile(p)},setPreset,notify,changed:()=>drawPlay(),eventView,stopLive});
  midi=new P.Midi({padOn:(n,b,v,s)=>{selectBank(b);padOn(n,b,v,s)},padOff,noteOn:melodyOn,noteOff:melodyOff,stick,leadStick:(x,y)=>{position=[x,y];leadStick(x,y);drawStick()},knob:applyKnob,pedal:sustain,panic,disconnect,message:s=>{if(!/^(Verbunden mit|MIDI verbunden)/i.test(s))notify(s)},getSettings:()=>settings,
    portChanged:name=>{$('midi-status').lastElementChild.textContent=name||'MIDI einrichten';$('midi-status').firstElementChild.classList.toggle('on',!!name)}});
  const soundApi={getPreset:()=>preset,setPreset:p=>setPreset(p),editPreset:(p,key)=>setPreset(p,!['wave','wave2','sample','mode','mix2','detune','noise','sub','fm','fmRatio','mono','pulseWidth'].includes(key)),setDrumSample:(i,p)=>studio.setDrumSample(i,p),preview,getAudio,changed:drawPlay,
    getArp:()=>Object.fromEntries(['mode','arpOrder','arpOctaves','arpGate','swing','rate','seed'].map(k=>[k,settings[k]])),
    setArp:a=>{Object.assign(settings,a);harmonyUI?.refresh();onSettings('mode')}};
  function setMode(id){currentMode=id;for(const a of ['free','demo','along'])$(a).classList.toggle('selected',a===id);}
  for(const id of ['free','demo','along'])$(id).onclick=guard(async()=>{if(id==='free'){studio.free();playback=null}else await studio.demo(id==='along');setMode(id);drawPlay()});
  $('panic').onclick=panic;$('to-studio').onclick=$('tempo-jump').onclick=()=>showPage('studio');$('preset-title').onclick=()=>showPage('sound');$('midi-status').onclick=()=>showPage('midi');
  function ab(which){getAudio().then(()=>{const n=which===0?2:6,h=P.harmony(n,which===0?'SE':'E',{...P.harmonyDefaults,international:settings.international});pads.set('ab',{n,vel:.86,held:true,fixed:h});syncChord()}).catch(()=>{});}
  $('ab-a').onclick=()=>ab(0);$('ab-b').onclick=()=>ab(1);$('ab-off').onclick=()=>{pads.delete('ab');syncChord()};
  for(const [i,name] of ['Trocken','+ Bass','+ Tremolo','Welle / Glide'].entries()){
    const b=document.createElement('button');b.textContent=name;b.classList.toggle('active',i===3);
    b.onclick=()=>{const p=P.compareWelle(i);setPreset(p,preset.id.startsWith('welle')&&preset.mode==='synth'&&preset.wave===p.wave);for(const [ix,item] of Array.from($('stages').children).entries())item.classList.toggle('active',ix===i);syncChord();};$('stages').append(b);
  }
  const tour=[['Akkord halten','Drücke 2 oder halte Pad 2 mit der Maus. Für einen eingerasteten Akkord aktiviere vorher „Halten“.'],
    ['Stick bewegen','Halte 2 und drücke → und ↓ zusammen. Hm wird zu Hm9. Beim Loslassen der Pfeile kehrt der Akkord zur Grundform zurück.'],
    ['Vier Takte aufnehmen','Wähle eine Loopspur und drücke die Leertaste. Die Aufnahme beginnt auf dem angezeigten Takt und wechselt am Loopende zur Wiedergabe.'],
    ['Beat ergänzen','Im Loopstudio kannst du einen Groove wählen und das Schlagzeug einschalten. Mit Bank B spielst du die acht Sounds selbst.'],
    ['Melodie spielen','Spiele die Reihe Z X C V B N M oder klicke auf die Klaviatur. In „Spielweise“ wählst du ihren eigenen Klang und ihr Register.']];
  let tourStep=0;function tourDraw(){$('tour-title').textContent=tour[tourStep][0];$('tour-text').textContent=tour[tourStep][1];$('tour-next').textContent=tourStep===4?'Spielen':'Weiter →'}
  $('tour').onclick=()=>{tourStep=0;tourDraw();$('guide').showModal()};$('tour-next').onclick=()=>{if(tourStep===4)$('guide').close();else{tourStep++;tourDraw()}};$('tour-close').onclick=()=>$('guide').close();
  let peak=0,lastPaint=0;const samples=new Float32Array(1024),canvas=$('scope'),ctx=canvas.getContext('2d');
  let profileTimer, profileGeneration=0, profileShape=null;
  function scheduleProfile(){
    const version=++profileGeneration;clearTimeout(profileTimer);
    profileTimer=setTimeout(async()=>{
      const patch=preset,rate=22050,n=320;
      if(patch.mode==='vocoder'&&patch.vocoderSource==='mic'){profileShape=null;return}
      const offline=new OfflineAudioContext(2,Math.round(rate*1.65),rate);
      let synth;
      try{
        synth=new P.Engine(offline);synth.setTempo(studio?.tempo||140,0);
        synth.on('profile',[59,62,66],35,patch,.85,0);synth.off('profile',1.18);
        const rendered=await offline.startRendering();if(version!==profileGeneration)return;
        const source=rendered.getChannelData(0),upper=new Float32Array(n),lower=new Float32Array(n);
        let amplitude=.001;for(let i=0;i<source.length;i++){const j=Math.min(n-1,Math.floor(i*n/source.length)),v=source[i];upper[j]=Math.max(upper[j],v);lower[j]=Math.min(lower[j],v);amplitude=Math.max(amplitude,Math.abs(v))}
        profileShape={upper,lower,amplitude};
      }catch{if(version===profileGeneration)profileShape=null}finally{synth?.dispose()}
    },220);
  }
  for(let i=0;i<12;i++)$('meter-leds').append(document.createElement('i'));
  function meter(ts){requestAnimationFrame(meter);if(ts-lastPaint<35||page!=='play')return;lastPaint=ts;
    let a=0;if(engine){engine.analyser.getFloatTimeDomainData(samples);for(const x of samples)a=Math.max(a,Math.abs(x))}
    peak=Math.max(a,peak*.86);const live=peak>.0009;const bars=live?clamp(Math.round((20*Math.log10(peak)+60)/5),0,12):0;
    let bi=0;for(const l of $('meter-leds').children)l.classList.toggle('lit',bi++<bars);
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    const dpr=window.devicePixelRatio||1;if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);ctx.lineJoin='round';
    const mid=h*.47;ctx.strokeStyle='#688e7c60';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,mid);ctx.lineTo(w,mid);ctx.stroke();
    if(live){ctx.strokeStyle='#b1e9b5';ctx.lineWidth=1.6;ctx.beginPath();for(let x=0;x<w;x++){let val=samples[Math.floor(x/w*samples.length)];const y=mid-val*h*.85;x?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.stroke();}
    else if(profileShape){const {upper,lower,amplitude}=profileShape,n=upper.length,scale=h*.4/amplitude;
      ctx.beginPath();for(let i=0;i<n;i++){const x=i*w/(n-1),y=mid-upper[i]*scale;i?ctx.lineTo(x,y):ctx.moveTo(x,y)}
      for(let i=n-1;i>=0;i--)ctx.lineTo(i*w/(n-1),mid-lower[i]*scale);
      ctx.closePath();ctx.fillStyle='#9acb9950';ctx.fill();ctx.strokeStyle='#acd4a4';ctx.lineWidth=.9;ctx.stroke();}
    $('scope-label').textContent=live?'AUSGANG · LIVE':'KLANGPROFIL';
    if(releaseView&&engine.ctx.currentTime>=releaseView.until){releaseView=null;drawReadout()}
  }
  buildKnobs();buildPads();buildKeyboard();buildStick();studio.mount($('studio-panel'));studio.mountTracks($('tracks'));
  harmonyUI=P.mountHarmony($('harmony-panel'),settings,onSettings);soundUI=P.mountSound($('sound-panel'),soundApi);
  midi.mount($('midi-panel'));midi.targets(knobDefs.map((_,i)=>normalized(i)));drawPlay();scheduleProfile();requestAnimationFrame(meter);
  Promise.resolve(midi.connect()).catch(()=>{});
  setInterval(()=>{const s=studio.status();const state=s.recording?'rec':s.queued?'wait':'';if(state!==transportState){transportState=state;drawPlay()}if(currentMode!=='free'&&!s.running){setMode('free');playback=null;drawPlay()}
    if(studio.tempo!==parseFloat($('tempo-jump').textContent))drawPlay();},120);
  P.instrument={studio,midi,getAudio,getEngine:()=>engine,getSettings:()=>settings,getPreset:()=>preset,setPreset,padOn,padOff,melodyOn,melodyOff,stick,sustain,panic,showPage,selectBank};
})();
