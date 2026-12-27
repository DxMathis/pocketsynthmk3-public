/* Native controls in a local sound library. Imported mono PCM travels inside the patch. */
(() => {
  'use strict';
  const PS=window.PS;
  const copy=p=>structuredClone(p);
  const el=(tag,cls,txt)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(txt!=null)a.textContent=txt;return a};
  const btn=(name,action)=>{const a=el('button','pss-button',name);a.type='button';a.addEventListener('click',action);return a};
  function sel(values,value){
    const s=el('select');for(const opt of values){const [v,n]=Array.isArray(opt)?opt:[opt,opt];s.add(new Option(n,v))}s.value=value;return s;
  }
  function labelled(label,field){const l=el('label','pss-field');l.append(el('span','pss-label',label),field);return l}
  function card(name,open=false){const a=el('details','pss-card');a.open=open;a.append(el('summary',null,name));return a}
  const controls={
    'Oszillatoren':[['wave','Wellenform 1','wave'],['wave2','Wellenform 2','wave'],['mix2','Oszillator 2',0,1,.01,'%'],['pulseWidth','Pulsbreite',.08,.92,.01,'%'],
      ['detune','Verstimmung',0,35,.1,'ct'],['sub','Suboszillator',0,1,.01,'%'],['noise','Rauschen',0,1,.01,'%'],['width','Stereobreite',0,1,.01,'%'],
      ['fm','FM-Index',0,8,.01],['fmRatio','FM-Verhältnis',.25,12,.01],['fmDecay','FM-Decay',.015,5,.005,'s'],['mono','Eine Stimme','bool']],
    'Lautstärkehüllkurve':[['attack','Attack',.004,6,.001,'s'],['decay','Decay',.004,7,.001,'s'],['sustain','Sustain',0,1,.01,'%'],
      ['release','Release',.008,8,.001,'s'],['volume','Presetpegel',0,1,.01,'%']],
    'Filter und Filterhüllkurve':[['filterOn','Filter aktiv','bool'],['cutoff','Grenzfrequenz',50,16000,1,'Hz'],['resonance','Resonanz',.12,18,.01,'Q'],
      ['filterDepth','Hüllkurventiefe',-2,4,.01,'Okt.'],['filterAttack','Filter-Attack',.001,6,.001,'s'],['filterDecay','Filter-Decay',.002,7,.001,'s'],
      ['filterSustain','Filter-Sustain',0,1,.01,'%'],['filterRelease','Filter-Release',.008,8,.001,'s']],
    'Modulation, Bass und Glide':[['bassOn','Root-Bass','bool'],['bassLevel','Basspegel',0,1,.01,'%'],['glideOn','Glide aktiv','bool'],['glide','Glide-Zeit',0,3,.001,'s'],
      ['vibratoOn','LFO aktiv','bool'],['lfoRate','LFO-Rate',.05,16,.01,'Hz'],['lfoTarget','LFO-Ziel','lfo'],['vibrato','LFO-Tiefe',0,80,.1,'ct*'],
      ['tremoloOn','1/16-Tremolo','bool'],['tremolo','Tremolotiefe',0,1,.01,'%']],
    'Effekte':[['chorusOn','Stereo-Chorus','bool'],['chorus','Chorus-Anteil',0,1,.01,'%'],['delayOn','Delay · punktierte Achtel','bool'],['delay','Delay-Anteil',0,1,.01,'%'],
      ['reverbOn','Hall','bool'],['reverb','Hallanteil',0,1,.01,'%'],['flangerOn','Flanger','bool'],['flanger','Flanger-Anteil',0,1,.01,'%'],['driveOn','Sättigung','bool'],['drive','Sättigungsanteil',0,1,.01,'%']]
  };
  const enums={wave:[['sine','Sinus'],['triangle','Dreieck'],['sawtooth','Sägezahn'],['pulse','Puls']],lfo:[['pitch','Tonhöhe'],['filter','Filter'],['amp','Lautstärke']]};
  const sampleSpecs=[['sampleStart','Anfang',0,.999,.001,'%'],['sampleEnd','Ende',.001,1,.001,'%'],['sampleRoot','Grundton (MIDI)',0,127,1],['sampleFade','Rand-Fades',.001,.25,.001,'s']];
  function format(v,unit,step){
    if(unit==='%')return Math.round(v*100)+' %';
    if(unit==='s')return v<1?Math.round(v*1000)+' ms':Number(v.toFixed(2)).toLocaleString('de-DE')+' s';
    return Number(v.toFixed(step<1?2:0)).toLocaleString('de-DE')+(unit?' '+(unit==='ct*'?'ct / Tiefe':unit):'');
  }
  function style(){
    if(document.getElementById('pss-style'))return;
    const s=el('style');s.id='pss-style';s.textContent=`
    .pss{display:grid;grid-template-columns:minmax(230px, .75fr) minmax(0,1.65fr);gap:16px;align-items:start}
    .pss *{box-sizing:border-box}.pss h2,.pss h3{margin:0}.pss h3{font-size:15px}.pss-lib,.pss-edit{display:grid;gap:10px;min-width:0}
    .pss-box,.pss-card{border:1px solid #374344;background:#1a2224;border-radius:12px;padding:15px;color:#e3e9e5}
    .pss-box{display:grid;gap:10px}.pss-card>summary{cursor:pointer;font-weight:650;font-size:15px}.pss-card[open]>summary{margin-bottom:13px}
    .pss-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.pss .pss-button,.pss input:not([type=range]):not([type=checkbox]),.pss select{min-height:32px;border:1px solid #455354;border-radius:6px;padding:5px 8px;color:#e4e9e7;background:#202b2d;font:inherit;font-size:12px}
    .pss button:hover,.pss button:focus-visible{border-color:#a2dcd0}.pss-list{display:grid;gap:2px;max-height:350px;overflow:auto}
    .pss-list>button{display:flex;justify-content:space-between;align-items:center;text-align:left;background:transparent;border:1px solid transparent;border-radius:5px;color:inherit;padding:7px 8px;cursor:pointer}
    .pss-list>button small,.pss-label,.pss-caption{color:#b4c1bd;font-size:12px}.pss-list>button[aria-pressed=true]{background:#2c4741;border-color:#516e63;color:#dcf7cd}
    .pss-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:13px 15px}.pss-field{display:flex;flex-direction:column;gap:5px;min-width:0}
    .pss-field input[type=range]{width:100%;margin:1px 0;accent-color:#b3daad}.pss-field output{font:11px ui-monospace,Consolas,monospace;color:#d0dfce}
    .pss-check{display:flex;align-items:center;gap:7px;font-size:13px;align-self:center}.pss-check input{accent-color:#a4d5a3}
    .pss-info,.pss-note{margin:0;font-size:13px;line-height:1.55;color:#c5cfcd}.pss-status{color:#d8e6ab;font-size:13px;min-height:1em}.pss .pss-name{font-size:23px}
    .pss-list-empty{color:#c4cfc8;font-size:13px;padding:8px}.pss-input{width:100%}.pss .pss-library-search{width:100%}
    @media(max-width:900px){.pss{grid-template-columns:1fr}.pss-list{max-height:190px}}
    `;document.head.append(s);
  }
  function storeLocal(){
    let opening;
    async function db(){
      if(!opening)opening=new Promise((resolve,reject)=>{
        const req=indexedDB.open('pocketsynth-klaenge',1);
        req.onupgradeneeded=()=>req.result.createObjectStore('sounds',{keyPath:'id'});
        req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
      });return opening;
    }
    return {
      async all(){const d=await db();return new Promise((ok,no)=>{const r=d.transaction('sounds').objectStore('sounds').getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})},
      async save(p){const d=await db();return new Promise((ok,no)=>{const tx=d.transaction('sounds','readwrite');tx.objectStore('sounds').put(p);tx.oncomplete=ok;tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error)})}
    };
  }
  function cleanPatch(x){
    if(!x||typeof x!=='object'||typeof x.name!=='string'||!x.name.trim())throw Error('Diese Datei enthält kein benanntes PocketSynth-Preset.');
    const p={...PS.basePreset,name:x.name.slice(0,80),family:'Eigene',id:'user-'+crypto.randomUUID()};
    for(const entry of [...Object.values(controls).flat(),...sampleSpecs]){
      const [k,,type,max]=entry;if(x[k]==null)continue;
      if(type==='bool')p[k]=x[k]===true;else if(enums[type]) {if(enums[type].some(([v])=>v===x[k]))p[k]=x[k]}
      else if(Number.isFinite(x[k]))p[k]=Math.max(type,Math.min(max,x[k]));
    }
    if(['sample','vocoder','synth'].includes(x.mode))p.mode=x.mode;
    if(x.sample){
      const a=x.sample;if(!(typeof a.data==='string' && a.data.length<=20*1024*1024 && Number.isFinite(a.rate)&&a.rate>=3000&&a.rate<=192000))throw Error('Ungültige Sampledaten. Die Aufnahme erneut als WAV laden.');
      let bin;try{bin=atob(a.data)}catch{throw Error('Beschädigte Sampledaten. Bitte die ursprüngliche WAV erneut laden.')}
      if(bin.length<4||bin.length%2)throw Error('Ungültige Samplelänge.');
      p.sample={name:String(a.name||'Sample').slice(0,110),rate:a.rate,data:a.data};
    }else if(p.mode==='sample')throw Error('Dem Preset fehlt sein Sample. Bitte zuerst die WAV-Datei laden.');
    p.vocoderSource=x.vocoderSource==='mic'?'mic':'sample';return p;
  }
  PS.mountSound=function(container,api){
    style();container.replaceChildren();const bank=storeLocal(),custom=[],controlsView=[];
    let fav;try{fav=new Set(JSON.parse(localStorage.getItem('psmk3-favoriten')||'[]'))}catch{fav=new Set()}
    let undo=null,micEngine=null,micStream=null,monitor=null,rec=null,recTimer=null,disposed=false,favOnly=false,busy=false;
    const wrap=el('div','pss'),lib=el('div','pss-lib'),edit=el('div','pss-edit');
    const status=el('div','pss-status');status.setAttribute('role','status');
    const notify=msg=>{status.textContent=msg};
    const safe=fn=>async(...args)=>{try{return await fn(...args)}catch(e){notify(e?.message||String(e))}};
    const browser=el('section','pss-box'),search=el('input','pss-library-search');search.type='search';search.placeholder='Klang suchen';search.setAttribute('aria-label','Presets durchsuchen');
    const family=sel(['Alle Familien',...new Set(PS.presets.map(p=>p.family)),'Eigene'],'Alle Familien');
    const list=el('div','pss-list');const filterFav=btn('☆ Favoriten',()=>{favOnly=!favOnly;filterFav.textContent=favOnly?'★ Favoriten':'☆ Favoriten';filterFav.setAttribute('aria-pressed',String(favOnly));listPatches()});
    const filters=el('div','pss-row');filters.append(family,filterFav);browser.append(el('h3',null,'Klangbibliothek'),search,filters,list);
    const head=el('section','pss-box'),title=el('h2','pss-name'),selected=el('div','pss-caption'),info=el('p','pss-info'),row=el('div','pss-row');
    const favorite=btn('☆ Merken',()=>{const id=api.getPreset().id;if(fav.has(id))fav.delete(id);else fav.add(id);localStorage.setItem('psmk3-favoriten',JSON.stringify([...fav]));refresh()});
    row.append(btn('▷ Klangvorschau',safe(()=>api.preview(copy(api.getPreset())))),favorite);head.append(selected,title,row,info,status);
    lib.append(browser);
    const project=el('section','pss-box'),name=el('input','pss-input');name.placeholder='Name für eigenen Klang';name.maxLength=80;name.setAttribute('aria-label','Presetname');
    const actions=el('div','pss-row'),presetFile=el('input');presetFile.type='file';presetFile.accept='.json,.pspreset';presetFile.hidden=true;
    async function addCustom(p){
      await bank.save(p);const i=custom.findIndex(x=>x.id===p.id);if(i<0)custom.push(p);else custom[i]=p;family.value='Eigene';search.value='';favOnly=false;filterFav.textContent='☆ Favoriten';
      use(p);notify('„'+p.name+'“ ist lokal gespeichert.');
    }
    actions.append(btn('Lokal speichern',safe(async()=>{
      if(!name.value.trim())throw Error('Gib zuerst einen Namen für den Klang ein.');
      const current=api.getPreset(),same=current.family==='Eigene'&&current.name===name.value.trim();await addCustom({...copy(current),name:name.value.trim(),family:'Eigene',id:same?current.id:'user-'+crypto.randomUUID()});
    })),btn('Export',()=>{
      const p=copy(api.getPreset()),a=el('a'),url=URL.createObjectURL(new Blob([JSON.stringify({format:'PocketSynth Preset',version:1,preset:p},null,2)],{type:'application/json'}));
      a.href=url;a.download=p.name.replace(/[\\/:*?"<>|]/g,'-')+'.pspreset.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
    }),btn('Import',()=>presetFile.click()));
    presetFile.onchange=safe(async()=>{const f=presetFile.files[0];if(!f)return;presetFile.value='';if(f.size>22*1024*1024)throw Error('Die Presetdatei ist zu groß.');let data;try{data=JSON.parse(await f.text())}catch{throw Error('Die Datei enthält kein gültiges JSON.')}await addCustom(cleanPatch(data.preset||data))});
    project.append(el('h3',null,'Eigene Klänge'),name,actions,presetFile);lib.append(project);
    const randbox=card('Musikalischer Zufall',true),randMode=sel([['sound','Klang'],['arp','Arpeggio'],['both','Klang und Arpeggio']],'sound');
    const seed=el('input');seed.type='number';seed.min='1';seed.max='2147483647';seed.value='173';
    const randRow=el('div','pss-row'),undoBtn=btn('Undo',()=>{
      if(!undo)return;use(undo.p);api.setArp?.(undo.a);undo=null;undoBtn.disabled=true;notify('Zufallsänderung rückgängig.');
    });undoBtn.disabled=true;
    randRow.append(btn('Würfeln',()=>{
      const n=(Number(seed.value)||173)>>>0,rng=PS.seeded(n);undo={p:copy(api.getPreset()),a:copy(api.getArp?.()||{})};undoBtn.disabled=false;
      if(randMode.value!=='arp'){
        const source=PS.presets[Math.floor(rng()*PS.presets.length)],p={...source,id:'zufall-'+n,name:'Variation '+n};
        p.detune=Math.round(1+rng()*15);p.cutoff=Math.round(Math.max(220,Math.min(11000,p.cutoff*(.68+rng()*.91))));p.chorus=+.03+(rng()*.23);p.release=Math.round(Math.max(.04,p.release*(.70+rng()*.9))*100)/100;use(p);
      }
      if(randMode.value!=='sound')api.setArp?.({...api.getArp?.(),mode:'arp',arpOrder:['up','down','updown','played','random'][Math.floor(rng()*5)],arpOctaves:1+Math.floor(rng()*3),arpGate:.45+Math.round(rng()*43)/100,swing:Math.round(rng()*18)/100,rate:rng()>.3?4:2,seed:n});
      notify('Variation mit Startwert '+n+' geladen.');
    }),undoBtn);randbox.append(labelled('Verändern',randMode),labelled('Startwert',seed),randRow);lib.append(randbox);
    edit.append(head);
    function change(k,value){const p={...api.getPreset(),[k]:value};
      if(k==='sampleStart'&&p.sampleEnd<=value)p.sampleEnd=Math.min(1,value+.001);
      if(k==='sampleEnd'&&p.sampleStart>=value)p.sampleStart=Math.max(0,value-.001);
      if(api.editPreset)api.editPreset(p,k,value);else api.setPreset(p);
      updateControls(p);api.changed?.();
    }
    function field(entry){
      const [k,label,type,max,step,u]=entry;let ctl,out,root;
      if(type==='bool'){
        root=el('label','pss-check');ctl=el('input');ctl.type='checkbox';root.append(ctl,document.createTextNode(label));ctl.onchange=()=>change(k,ctl.checked);
      }else if(enums[type]){
        ctl=sel(enums[type],PS.basePreset[k]);root=labelled(label,ctl);ctl.onchange=()=>change(k,ctl.value);
      }else{
        ctl=el('input');ctl.type='range';ctl.min=type;ctl.max=max;ctl.step=step;out=el('output');root=labelled(label,ctl);root.append(out);ctl.oninput=()=>change(k,Number(ctl.value));
      }
      controlsView.push(p=>{const v=p[k]??PS.basePreset[k];if(type==='bool')ctl.checked=!!v;else ctl.value=v;if(out)out.value=format(Number(v),u,step)});
      return root;
    }
    for(const [section,specs] of Object.entries(controls)){
      const c=card(section,section==='Oszillatoren'),grid=el('div','pss-grid');for(const spec of specs)grid.append(field(spec));c.append(grid);edit.append(c);
    }
    const sm=card('Sampler, Mikrofon und Vocoder'),sgrid=el('div','pss-grid'),srow=el('div','pss-row'),sampleName=el('p','pss-note');
    const wav=el('input');wav.type='file';wav.accept='.wav,audio/wav,audio/x-wav';wav.hidden=true;
    const smMode=sel([['synth','Synthesizer'],['sample','Sample tonal'],['vocoder','Vocoder']],'synth');
    smMode.onchange=()=>{if(smMode.value==='sample'&&!api.getPreset().sample){notify('Lade zuerst eine WAV-Datei oder nimm über das Mikrofon auf.');smMode.value=api.getPreset().mode;return}change('mode',smMode.value)};
    const modSource=sel([['sample','Geladene Aufnahme'],['mic','Aktives Mikrofon']],'sample');modSource.onchange=()=>change('vocoderSource',modSource.value);
    sgrid.append(labelled('Klangerzeugung',smMode),labelled('Vocoder-Modulator',modSource));for(const spec of sampleSpecs)sgrid.append(field(spec));
    const loadBuffer=async(buf,sourceName)=>{if(buf.duration>60)throw Error('Bitte eine Aufnahme von höchstens 60 Sekunden wählen.');
      const p={...api.getPreset(),mode:'sample',sample:PS.packSample(buf,sourceName),sampleStart:0,sampleEnd:1,sampleFade:.008,sampleRoot:60,mono:false,bassOn:false,attack:.006,release:.12,sustain:1};
      use(p);notify('„'+sourceName+'“ geladen. Die Akkordpads spielen das Sample tonal.');
    };
    wav.onchange=safe(async()=>{const file=wav.files[0];if(!file)return;wav.value='';if(file.size>36*1024*1024)throw Error('Die WAV-Datei ist zu groß. Höchstens 60 Sekunden importieren.');
      const eng=await api.getAudio();let decoded;try{decoded=await eng.ctx.decodeAudioData(await file.arrayBuffer())}catch{throw Error('Diese WAV-Datei lässt sich nicht lesen. Als PCM-WAV exportieren und erneut öffnen.')}await loadBuffer(decoded,file.name);
    });
    const target=sel(['Kick','Snare','Clap','Hi-Hat zu','Hi-Hat offen','Perc 1','Perc 2','Tom'],'Kick');target.setAttribute('aria-label','Drum-Pad für das Sample');
    srow.append(btn('WAV laden',()=>wav.click()),wav,btn('▷ One-Shot',safe(async()=>{const p=api.getPreset();if(!p.sample)throw Error('Lade zuerst ein Sample.');const eng=await api.getAudio();eng.drum(target.selectedIndex,.8,eng.ctx.currentTime,'Electro',p)})),
      btn('Aufnahme als Vocoder spielen',()=>{
        const p=api.getPreset();
        if(!p.sample){notify('Lade eine Sprach-WAV oder nimm zuerst eine kurze Phrase auf.');return}
        use({...p,mode:'vocoder',vocoderSource:'sample',wave:'sawtooth',wave2:'sawtooth',bassOn:false,mono:false});
        notify('Vocoder bereit. Halte ein Akkordpad, um die Stimme zu spielen.');
      }));
    if(api.setDrumSample)srow.append(target,btn('Bank B zuweisen',()=>{const p=api.getPreset();if(!p.sample){notify('Lade zuerst ein Sample.');return}api.setDrumSample(target.selectedIndex,copy(p));notify('Sample auf Bank B · Pad '+(target.selectedIndex+1)+'.')}));
    const mrow=el('div','pss-row'),device=sel([['','Windows-Standardeingang']],'');device.setAttribute('aria-label','Mikrofoneingang');
    async function devices(){if(!navigator.mediaDevices)return;const id=device.value,dev=await navigator.mediaDevices.enumerateDevices();device.replaceChildren(new Option('Windows-Standardeingang',''));
      for(const d of dev.filter(d=>d.kind==='audioinput'&&d.deviceId))device.add(new Option(d.label||'Audioeingang '+device.length,d.deviceId));device.value=[...device.options].some(o=>o.value===id)?id:'';
    }
    const mon=btn('Direktmonitor aus',()=>{if(!micStream)return;const active=mon.getAttribute('aria-pressed')!=='true';
      monitor.gain.setTargetAtTime(active?.65:0,micEngine.ctx.currentTime,.01);mon.setAttribute('aria-pressed',String(active));mon.textContent='Direktmonitor '+(active?'an':'aus');
    });mon.disabled=true;mon.setAttribute('aria-pressed','false');
    function muteMonitor(){
      if(monitor){const t=micEngine.ctx.currentTime;monitor.gain.cancelScheduledValues(t);monitor.gain.setValueAtTime(0,t)}
      mon.textContent='Direktmonitor aus';mon.setAttribute('aria-pressed','false');
    }
    function stopMic(){
      if(rec?.state==='recording')rec.stop();micStream?.getTracks().forEach(x=>x.stop());
      if(micEngine?.mic){micEngine.mic.disconnect();micEngine.mic=null;micEngine.monitorGain=null}monitor?.disconnect();monitor=null;micStream=null;mon.disabled=true;
      mon.textContent='Direktmonitor aus';mon.setAttribute('aria-pressed','false');micButton.textContent='Mikrofon aktivieren';record.disabled=true;device.disabled=false;
    }
    const micButton=btn('Mikrofon aktivieren',safe(async()=>{
      if(micStream){stopMic();return}if(busy)return;busy=true;
      try{
        const eng=await api.getAudio();let stream;
        try{stream=await navigator.mediaDevices.getUserMedia({audio:{...(device.value?{deviceId:{exact:device.value}}:{}),echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false})}
        catch{throw Error('Kein Mikrofoneingang verfügbar. Öffne Windows → Datenschutz → Mikrofon, erlaube Desktop-Apps und wähle den angeschlossenen Eingang.')}
        if(disposed){stream.getTracks().forEach(x=>x.stop());return}
        micEngine=eng;micStream=stream;eng.mic=eng.ctx.createMediaStreamSource(stream);monitor=eng.ctx.createGain();eng.monitorGain=monitor;monitor.gain.value=0;eng.mic.connect(monitor);monitor.connect(eng.mix);
        await devices();device.disabled=true;micButton.textContent='Mikrofon beenden';record.disabled=false;mon.disabled=false;notify('Mikrofon aktiv. Direktmonitor ist aus.');
      }finally{busy=false}
    }));
    const record=btn('● Aufnehmen',safe(async()=>{
      if(!micStream)return;if(rec?.state==='recording'){rec.stop();return}
      const eng=micEngine,chunks=[];rec=new MediaRecorder(micStream);const current=rec;
      current.ondataavailable=ev=>{if(ev.data.size)chunks.push(ev.data)};
      current.onstop=safe(async()=>{clearTimeout(recTimer);record.textContent='● Aufnehmen';rec=null;if(disposed)return;const blob=new Blob(chunks,{type:current.mimeType});const buf=await eng.ctx.decodeAudioData(await blob.arrayBuffer());await loadBuffer(buf,'Mikrofon-Take')});
      current.start();record.textContent='■ Aufnahme beenden';notify('Aufnahme läuft · maximal 30 Sekunden.');recTimer=setTimeout(()=>{if(current.state==='recording')current.stop()},30000);
    }));record.disabled=true;devices().catch(()=>{});
    mrow.append(device,btn('Eingänge suchen',safe(devices)),micButton,record,mon);
    sm.append(sampleName,srow,sgrid,el('h3',null,'Mikrofoneingang'),mrow,el('p','pss-info','Für eine Sprachphrase: WAV laden oder aufnehmen, dann „Aufnahme als Vocoder spielen“ wählen. Für Live-Sprache: Mikrofon aktivieren, Klangerzeugung „Vocoder“ und Modulator „Aktives Mikrofon“ wählen. Die Loopaufnahme bettet die Stimme zusammen mit den gespielten Akkorden ins Projekt ein.'));edit.append(sm);
    function use(p){api.setPreset(copy(p));if(p.sample)api.getAudio().then(eng=>eng.preload(p)).catch(e=>notify(e.message));refresh()}
    function listPatches(){
      const q=search.value.toLocaleLowerCase('de-DE').trim(),active=api.getPreset()?.id;
      list.replaceChildren();const sounds=[...PS.presets,...custom].filter(p=>(family.value==='Alle Familien'||p.family===family.value)&&(!favOnly||fav.has(p.id))&&(p.name+' '+p.family).toLocaleLowerCase('de-DE').includes(q));
      for(const p of sounds){const b=btn('',()=>use(p));b.append(el('span',null,(fav.has(p.id)?'★ ':'')+p.name),el('small',null,p.family));b.setAttribute('aria-pressed',String(p.id===active));list.append(b)}
      if(!sounds.length)list.append(el('span','pss-list-empty','Kein passender Klang.'));
    }
    function updateControls(p){for(const update of controlsView)update(p);smMode.value=p.mode||'synth';modSource.value=p.vocoderSource||'sample';
      sampleName.textContent=p.sample?String(p.sample.name)+' · '+(Math.floor(p.sample.data.length*.75/2)/p.sample.rate).toFixed(2).replace('.',',')+' s · '+p.sample.rate+' Hz':'Kein Sample geladen.'}
    function refresh(){
      const p=api.getPreset()||PS.presets[0];selected.textContent=p.family+' / '+(p.family==='Eigene'?'EIGENER KLANG':'WERKSKLANG');title.textContent=p.name;favorite.textContent=fav.has(p.id)?'★ Gemerkt':'☆ Merken';favorite.setAttribute('aria-pressed',String(fav.has(p.id)));
      info.hidden=!p.id.startsWith('welle');info.textContent='Aus der 🌊-Einblendung: Sägezahn, Root-Bass, Low-LFO, 1/16-Tremolo, langer Glide und lange Hüllkurve. 140 BPM sind geschätzt. Für dieses Instrument abgestimmt: 4,5 Cent Vibrato, 68 % Tremolo, 460 ms Glide und 2.850 Hz Filter. Die Regler zeigen den aktuellen Stand.';
      updateControls(p);listPatches();
    }
    search.oninput=listPatches;family.onchange=listPatches;wrap.append(lib,edit);container.append(wrap);refresh();
    bank.all().then(s=>{custom.push(...s);listPatches()}).catch(()=>notify('Lokale Klangbibliothek nicht verfügbar. Verwende den Preset-Export.'));
    return {refresh,panic:muteMonitor,dispose(){disposed=true;clearTimeout(recTimer);stopMic();container.replaceChildren()}};
  };
})();
