/* MIDI messages never carry the physical origin of identical note/channel pairs. */
(() => {
  'use strict';
  const PS=window.PS ||= {};
  const storageKey='pocketsynth-mk3.midi.v1';
  const knobs=['Filterhelligkeit','Resonanz','Attack','Release','Tremolotiefe','Glide-Zeit','Hallanteil','Gesamtlautstärke'];
  const compass=['E','SE','S','SW','W','NW','N','NE'];
  const clone=v=>JSON.parse(JSON.stringify(v));
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  // Akai's .mpkmini3 container consists of little-endian parameter records.
  // Each record contains its index and the native value bytes in program order.
  function akaiEditorProgram(){
    const ascii=name=>{const out=new Uint8Array(16);out.set(new TextEncoder().encode(name).slice(0,16));return out;};
    const values=[ascii('PGM:PocketSynth'),9,0,0,4,0,0,4,0,0,0,3,[1,12],0,0,0,0,1,1,1];
    for(let i=0;i<16;i++)values.push(36+i,i,16+i);
    const displayNames=['Filter','Resonanz','Attack','Release','Tremolo','Glide','Hall','Master'];
    displayNames.forEach((name,i)=>values.push(0,70+i,0,127,ascii(name)));
    values.push(12);
    const data=values.map(v=>typeof v==='number'?Uint8Array.of(v):Uint8Array.from(v));
    const bytes=new Uint8Array(12+data.reduce((sum,v)=>sum+24+v.length,0)), view=new DataView(bytes.buffer);
    view.setUint32(0,1,true);
    let pos=12;
    data.forEach((payload,i)=>{
      const length=24+payload.length;
      [length,0,i,length-12,1,14].forEach((v,j)=>view.setUint32(pos+j*4,v,true));
      bytes.set(payload,pos+24);pos+=length;
    });
    return bytes;
  }
  function initial(){
    const map={};
    for(let i=0;i<16;i++)map['pad'+(i<8?'A':'B')+(1+i%8)]={type:'note',ch:10,num:36+i};
    for(let i=0;i<8;i++)map['knob'+i]={type:'cc',ch:1,num:70+i,mode:'absolute'};
    map.x={type:'bend',ch:1};map.y={type:'cc',ch:1,num:1};
    return {version:1,name:'PocketSynth · Akai',inputId:'',inputName:'',outputId:'',outChannel:1,
      keyChannel:1,keyMin:0,keyMax:127,map,knobTargets:[0,1,2,3,4,5,6,7],
      calibration:{x:{low:0,center:8192,high:16383,invert:false},y:{low:0,center:64,high:127,invert:false},dead:.2,hysteresis:.07}};
  }
  function sanitize(profile) {
    const def=initial(),s=profile||{};
    const int=(v,lo,hi,fallback)=>Number.isInteger(Number(v))&&Number(v)>=lo&&Number(v)<=hi?Number(v):fallback;
    for(const k of ['name','inputId','inputName','outputId'])if(typeof s[k]==='string')def[k]=s[k].slice(0,200);
    def.outChannel=int(s.outChannel,1,16,1);def.keyChannel=int(s.keyChannel,1,16,1);
    def.keyMin=int(s.keyMin,0,127,0);def.keyMax=int(s.keyMax,def.keyMin,127,127);
    if(Array.isArray(s.knobTargets)&&s.knobTargets.length===8)def.knobTargets=s.knobTargets.map((v,i)=>int(v,0,7,i));
    if(s.map && typeof s.map==='object'){
      const allowed=new Set([...Object.keys(def.map),...compass.map(x=>'dir'+x)]);
      for(const [k,v] of Object.entries(s.map)){
        if(!allowed.has(k))continue;
        if(v===null){def.map[k]=null;continue;}
        if(!v || !['note','cc','bend'].includes(v.type))continue;
        if(!Number.isInteger(v.ch)||v.ch<1||v.ch>16)continue;
        if(v.type!=='bend' && (!Number.isInteger(v.num)||v.num<0||v.num>127))continue;
        def.map[k]={type:v.type,ch:v.ch};
        if(v.type!=='bend')def.map[k].num=v.num;
        if(k.startsWith('knob'))def.map[k].mode=['twos','offset','sign'].includes(v.mode)?v.mode:'absolute';
      }
    }
    for(const a of ['x','y']){
      const max=def.map[a]?.type==='bend'?16383:127,cal=s.calibration?.[a] || {};
      const low=int(cal.low,0,max-2,0),high=int(cal.high,low+2,max,max);
      def.calibration[a]={low,center:int(cal.center,low+1,high-1,Math.round(max/2)),high,invert:!!cal.invert};
    }
    for(const [k,a,b] of [['dead',.02,.6],['hysteresis',.01,.18]]){
      if(Number.isFinite(s.calibration?.[k]))def.calibration[k]=clamp(s.calibration[k],a,b);
    }
    return def;
  }
  const labelKey=k=>{
    if(k.startsWith('pad'))return 'Bank '+k[3]+' · Pad '+k.slice(4);
    if(k.startsWith('knob'))return 'Regler '+(Number(k.slice(4))+1);
    if(k.startsWith('dir'))return 'Ersatz für '+(PS.directionNames?.[k.slice(3)]||k.slice(3));
    return ({x:'Stick X · rechts/links',y:'Stick Y · oben/unten',keys:'Melodietastatur'})[k]||k;
  };
  const desc=e=>!e?'Frei':('Kanal '+e.ch+' · '+({note:'Note '+e.num,cc:'CC '+e.num,bend:'Pitchbend (14 Bit)'})[e.type]);
  function decode(data) {
    if(!data || data.length<2)return null;
    const kind=data[0]>>4, ch=(data[0]&15)+1, num=data[1]&127,v=data[2]&127;
    if(kind===8||kind===9)return {type:'note',ch,num,v,on:kind===9 && v>0};
    if(kind===11)return {type:'cc',ch,num,v};
    if(kind===14)return {type:'bend',ch,v:num+(v<<7)};
    return null;
  }
  const matches=(a,b)=>a && a.type===b.type && a.ch===b.ch && (a.type==='bend'||a.num===b.num);
  const directionUnit={C:[0,0],E:[1,0],NE:[1,1],N:[0,1],NW:[-1,1],W:[-1,0],SW:[-1,-1],S:[0,-1],SE:[1,-1]};
  class Midi{
    constructor(callbacks={}){
      this.cb=callbacks;this.database={profiles:{},active:''};
      try{const o=JSON.parse(localStorage.getItem(storageKey));if(o&&o.profiles && typeof o.profiles==='object')this.database=o;}catch{}
      this.p=sanitize(this.database.profiles[this.database.active]);
      this.access=null;this.input=null;this.output=null;this.el=null;this.learn=null;this.undoStack=[];
      this.down=new Map();this.buttons=new Set();this.alternate=new Map();this.sent=new Map();this.external=new Map();
      this.axes={x:0,y:0};this.raw={};this.direction='C';this.targetValues=Array(8).fill(.5);
      this.catch=Array(8).fill(false);this.last=Array(8).fill(null);this.pedalDown=false;this.logs=[];this.status='MIDI bereit.';this.refreshTimer=0;
    }
    get knobTargets(){return this.p.knobTargets.slice();}
    say(t){this.status=t;this.cb.message?.(t);if(this.statusEl)this.statusEl.textContent=t;}
    getProfile(){return clone(this.p);}
    setProfile(profile){
      this.releaseInput();this.outputPanic();this.p=sanitize(profile);this.targets(this.targetValues);
      this.learn=null;this.undoStack=[];this.persist();this.selectPorts();this.draw();
    }
    persist(){
      const name=this.p.name.trim()||'Mein MIDI-Profil';this.p.name=name;
      this.database.profiles={...this.database.profiles,[name]:this.getProfile()};
      this.database.active=name;
      try{localStorage.setItem(storageKey,JSON.stringify(this.database));}catch{}
    }
    remember(){this.undoStack.push(this.getProfile());if(this.undoStack.length>24)this.undoStack.shift();}
    undo(){
      if(!this.undoStack.length)return;
      this.releaseInput();this.p=sanitize(this.undoStack.pop());this.persist();this.draw();this.say('Vorherige Zuordnung wiederhergestellt.');
    }
    async connect(){
      if(!navigator.requestMIDIAccess){this.say('Die Anwendung erhält hier keinen MIDI-Zugriff. Öffne die Windows-Startdatei oder spiele mit Maus und Tastatur.');return false;}
      try{
        if(!this.access){
          this.access=await navigator.requestMIDIAccess({sysex:false});
          this.access.onstatechange=()=>{this.selectPorts();this.drawPorts();};
        }
        this.selectPorts();this.drawPorts();
        this.say(this.input?'Verbunden mit '+this.input.name+'.':'USB-Gerät verbinden. Angeschlossene MIDI-Eingänge erscheinen automatisch.');
        return true;
      }catch(err){
        this.say('MIDI-Zugriff fehlgeschlagen. Prüfe die Gerätefreigabe und schließe bei belegtem Port den Akai-Editor. '+(err.message||''));
        return false;
      }
    }
    selectPorts(){
      if(!this.access)return;
      const list=[...this.access.inputs.values()].filter(p=>p.state!=='disconnected');
      const next=list.find(p=>p.id===this.p.inputId) || list.find(p=>this.p.inputName && p.name===this.p.inputName)
        || (!this.p.inputId && (list.find(p=>/mpk.*mini/i.test(p.name)) || list[0]));
      if(this.input!==next || this.input?.state==='disconnected'){
        const old=this.input;
        if(old){old.onmidimessage=null;this.releaseInput(old.id);this.say('MIDI-Verbindung gewechselt. Gehaltene Hardwaretöne sind beendet.');}
        this.input=next||null;this.cb.portChanged?.(this.input?.name||'');
        if(this.input){
          this.p.inputId=next.id;this.p.inputName=next.name;this.persist();
          next.onmidimessage=e=>this.receive(e.data,next.id,next.name);
          this.say('MIDI verbunden · '+next.name);
        }
      }
      const out=this.access.outputs.get(this.p.outputId);
      const connected=out && out.state!=='disconnected'?out:null;
      if(this.output!==connected){this.outputPanic();this.output=connected;}
    }
    releaseInput(port=this.input?.id||''){
      for(const [id,binding] of this.down)this.releaseBinding(id,binding);
      const hadInput=this.down.size || this.pedalDown || this.direction!=='C';
      this.down.clear();this.buttons.clear();this.alternate.clear();this.axes={x:0,y:0};this.raw={};this.direction='C';
      if(this.pedalDown){this.pedalDown=false;this.cb.pedal?.(false);}
      if(hadInput){this.cb.stick?.('C',0,0);this.cb.leadStick?.(0,0);}
      if(this.cb.disconnect)this.cb.disconnect(port);
      else if(hadInput)this.cb.panic?.();
    }
    targets(values){
      if(!Array.isArray(values))return;
      for(let i=0;i<8;i++)if(Number.isFinite(values[i]))this.targetValues[i]=clamp(values[i],0,1);
      this.catch.fill(false);this.last.fill(null);
    }
    learnTarget(key,mode='auto'){this.learn={key,mode,values:[],first:null};this.say('Lernen · '+labelKey(key)+(key.startsWith('knob')?' langsam in beide Richtungen drehen.':' einmal betätigen.'));this.drawMapping();}
    commitLearn(e,mode){
      const k=this.learn.key;
      this.remember();
      if(k==='keys')this.p.keyChannel=e.ch;
      else {
        const entry={type:e.type,ch:e.ch};if(e.type!=='bend')entry.num=e.num;
        if(k.startsWith('knob'))entry.mode=mode||'absolute';
        this.p.map[k]=entry;
        if(k==='x'||k==='y'){const max=e.type==='bend'?16383:127;this.p.calibration[k]={low:0,center:Math.round(max/2),high:max,invert:false};}
      }
      this.learn=null;this.persist();this.draw();this.say(labelKey(k)+' gelernt · '+desc(e)+(mode?' · '+modeLabel[mode]:''));
    }
    learnEvent(e){
      const l=this.learn;
      if(!l)return false;
      const key=l.key,axis=key==='x'||key==='y',rot=key.startsWith('knob');
      if(e.type==='note' && !e.on)return true;
      if((axis || rot) && e.type==='note')return true;
      if(key==='keys' && e.type!=='note')return true;
      if(!axis && !rot && key!=='keys' && e.type==='bend')return true;
      if(!rot||l.mode!=='auto'){this.commitLearn(e,rot?l.mode:null);return true;}
      if(l.first && !matches(l.first,e))return true;
      l.first=e;l.values.push(e.v);
      if(l.values.length<4){this.say('Regler erkannt · '+desc(e)+' · '+l.values.join(', ')+' · weiter in beide Richtungen drehen.');return true;}
      const values=l.values;
      const edge=values.every(v=>v<=4||v>=124),mid=values.every(v=>v>=60 && v<=68);
      if(values.length<12 && (edge||mid) && !(edge ? values.some(v=>v>=124)&&values.some(v=>v<=4) : values.some(v=>v>64)&&values.some(v=>v<64))){
        this.say('Richtung wechseln, um die Kodierung zu erkennen · '+values.slice(-4).join(', '));return true;
      }
      const mode=(e.type==='bend'?'absolute':edge && values.includes(127)&&values.includes(1)?'twos':mid && values.some(v=>v<64)&&values.some(v=>v>64)?'offset':
        values.every(v=>(v>=1&&v<=4)||(v>=65&&v<=68))&&values.includes(1)&&values.includes(65)?'sign':'absolute');
      this.commitLearn(e,mode);return true;
    }
    receive(data,port='test',portName=port){
      if(!data?.length)return;
      const e=decode(data);
      if((data[0]>>4)<15)this.recordMessage(data,e,portName);
      if(!e)return;
      if(this.learn && this.learnEvent(e))return;
      if(e.type==='cc' && [120,123].includes(e.num)){this.releaseInput(port);this.outputPanic();this.cb.panic?.();return;}
      if(e.type==='cc' && e.num===64){const value=e.v>=64;if(value!==this.pedalDown){this.pedalDown=value;this.cb.pedal?.(value);}return;}
      const source='midi:'+port+':'+e.type+':'+e.ch+':'+(e.num??'');
      if(e.type==='note' && !e.on){
        const held=this.down.get(source);if(held){this.releaseBinding(source,held);this.down.delete(source);}
        return;
      }
      const bindings=Object.entries(this.p.map).filter(([,b])=>matches(b,e));
      // One message must generate at most one action. Conflicts are listed in the assistant.
      const key=bindings[0]?.[0];
      if(key==='x'||key==='y'){
        const c=this.p.calibration[key];this.raw[key]=e.v;
        this.axes[key]=clamp((e.v-c.center)/(e.v>=c.center?Math.max(1,c.high-c.center):Math.max(1,c.center-c.low))*(c.invert?-1:1),-1,1);
        this.sendStick();return;
      }
      if(key?.startsWith('knob')){this.turn(Number(key.slice(4)),e);return;}
      if(key?.startsWith('pad')||key?.startsWith('dir')){
        if(e.type==='cc' && e.v===0){
          this.buttons.delete(source);const held=this.down.get(source);if(held){this.releaseBinding(source,held);this.down.delete(source);}return;
        }
        if(e.type==='cc' && this.buttons.has(source))return;
        if(e.type==='cc')this.buttons.add(source);
        const prev=this.down.get(source);if(prev)this.releaseBinding(source,prev);
        this.down.set(source,key);
        if(key.startsWith('dir')){this.alternate.set(source,key.slice(3));this.sendStick();}
        else this.cb.padOn?.(Number(key.slice(4)),key[3],e.v/127,source);
      } else if(e.type==='note' && e.ch===this.p.keyChannel && e.num>=this.p.keyMin && e.num<=this.p.keyMax){
        const prev=this.down.get(source);if(prev)this.releaseBinding(source,prev);
        this.down.set(source,e.num);this.cb.noteOn?.(e.num,e.v/127,source);
      }
    }
    releaseBinding(source,b){
      if(typeof b==='number')this.cb.noteOff?.(b,source);
      else if(b.startsWith('dir')){this.alternate.delete(source);this.sendStick();}
      else this.cb.padOff?.(Number(b.slice(4)),b[3],source);
    }
    sendStick(){
      const alt=[...this.alternate.values()].pop();
      const [x,y]=alt?directionUnit[alt]:[this.axes.x,this.axes.y];
      this.direction=alt||PS.stickDirection(x,y,this.direction,this.p.calibration.dead,this.p.calibration.hysteresis);
      const s=this.cb.getSettings?.()||{};
      if(s.stickMode==='lead'){
        const norm=v=>Math.abs(v)<this.p.calibration.dead?0:v;
        // Keep the physical direction for the display. The performance layer
        // applies each assignment and converts signed Y into modulation depth.
        this.cb.leadStick?.(norm(x),norm(y));
      } else this.cb.stick?.(this.direction,x,y);
    }
    turn(i,e){
      const j=this.p.knobTargets[i],mode=this.p.map['knob'+i].mode,prev=this.targetValues[j];
      let value;
      if(mode==='absolute'||!mode){
        value=e.v/(e.type==='bend'?16383:127);
        const last=this.last[i];this.last[i]=value;
        if(!this.catch[i] && Math.abs(value-prev)>.024 && (last===null || (last-prev)*(value-prev)>0))return;
        this.catch[i]=true;
      } else {
        let delta=0;
        if(mode==='offset')delta=e.v-64;
        else if(mode==='sign')delta=e.v>63?-(e.v&63):e.v;
        else delta=e.v>64?e.v-128:e.v===64?0:e.v;
        value=clamp(prev+delta/127,0,1);
      }
      this.targetValues[j]=value;this.cb.knob?.(j,value,i);
    }
    calibrate(axis,part){
      const raw=this.raw[axis];
      if(!Number.isFinite(raw)){this.say('Bewege zunächst die gelernte Achse, dann die Position übernehmen.');return;}
      const c=this.p.calibration[axis];
      if((part==='low'&&raw>=c.center)||(part==='high'&&raw<=c.center)||(part==='center'&&(raw<=c.low||raw>=c.high))){
        this.say('Die Mitte muss zwischen Minimum und Maximum liegen. Prüfe Richtung und letzten Eingangswert.');return;
      }
      this.remember();c[part]=raw;this.persist();this.draw();this.say('Achse '+axis.toUpperCase()+' · Wert '+raw+' gespeichert.');
    }
    conflicts(){
      const out=[],entries=Object.entries(this.p.map).filter(([,v])=>v);
      for(let i=0;i<entries.length;i++){
        const [k,v]=entries[i];
        if(v.type==='note'&&v.ch===this.p.keyChannel&&v.num>=this.p.keyMin&&v.num<=this.p.keyMax)
          out.push(labelKey(k)+' und Melodietaste senden '+desc(v)+'.');
        if(v.type==='cc'&&[64,120,123].includes(v.num))out.push(labelKey(k)+' teilt '+desc(v)+' mit Sustain oder Alle Töne aus.');
        for(let j=0;j<i;j++)if(matches(entries[j][1],v))out.push(labelKey(k)+' und '+labelKey(entries[j][0])+' senden beide '+desc(v)+'.');
      }
      return out;
    }
    outputOn(owner,notes,velocity=.8){
      if(!this.output)return;
      const next=new Set(notes.filter(n=>Number.isInteger(n)&&n>=0&&n<=127));
      const prev=this.sent.get(owner)||new Set();
      const channel=this.p.outChannel-1;
      for(const note of prev)if(!next.has(note))this.dropNote(channel,note);
      for(const note of next)if(!prev.has(note)){
        const count=this.external.get(note)||0;
        if(!count)this.send([0x90|channel,note,clamp(Math.round(velocity*127),1,127)]);
        this.external.set(note,count+1);
      }
      this.sent.set(owner,next);
    }
    send(bytes){try{this.output?.send(bytes);}catch{}}
    dropNote(channel,note){
      const count=this.external.get(note)||0;
      if(count<=1){this.external.delete(note);this.send([0x80|channel,note,0]);}
      else this.external.set(note,count-1);
    }
    outputOff(owner){
      for(const n of this.sent.get(owner)||[])this.dropNote(this.p.outChannel-1,n);
      this.sent.delete(owner);
    }
    outputPanic(){
      for(const owner of [...this.sent.keys()])this.outputOff(owner);
      if(this.output)this.send([0xb0|(this.p.outChannel-1),123,0]);
    }
    recordMessage(data,e,port){
      const now=new Date(),ms=String(now.getMilliseconds()).padStart(3,'0');
      const hex=[...data].map(n=>n.toString(16).padStart(2,'0').toUpperCase()).join(' ');
      const text=e ? (desc(e)+(e.type==='note'?(e.on?' an':' aus'):'')+' · '+e.v) : 'MIDI';
      this.logs.push(now.toLocaleTimeString('de-DE')+'.'+ms+'  '+port+'  '+hex+'  '+text);
      if(this.logs.length>35)this.logs.shift();
      if(this.monitor && !this.refreshTimer)this.refreshTimer=setTimeout(()=>{this.refreshTimer=0;if(this.monitor){this.monitor.textContent=this.logs.slice(-8).join('\n');this.monitor.scrollTop=this.monitor.scrollHeight;}},90);
    }
    mount(el){this.el=el;this.draw();return this;}
    drawPorts(){
      if(!this.inputSelect)return;
      const fill=(select,ports,first,current)=>{
        select.replaceChildren(new Option(first,''));
        for(const port of ports||[])if(port.state!=='disconnected')select.add(new Option(port.name||port.id,port.id));
        if(current && !Array.from(select.options).some(o=>o.value===current))select.add(new Option('Getrennt · '+(select===this.inputSelect?this.p.inputName:current),current));
        select.value=current||'';
      };
      fill(this.inputSelect,this.access?.inputs.values(),'Automatisch erkennen',this.p.inputId);
      fill(this.outputSelect,this.access?.outputs.values(),'Aus',this.p.outputId);
    }
    drawMapping(){
      if(!this.mappingDisplay)return;
      const k=this.targetSelect.value, current=k==='keys'?('Kanal '+this.p.keyChannel):desc(this.p.map[k]);
      this.mappingDisplay.textContent=labelKey(k)+' · '+current+(this.p.map[k]?.mode?' · '+modeLabel[this.p.map[k].mode]:'');
      this.modeSelect.disabled=!k.startsWith('knob');
      this.targetParam.disabled=!k.startsWith('knob');
      if(k.startsWith('knob'))this.targetParam.value=this.p.knobTargets[Number(k.slice(4))];
      this.learnButton.textContent=this.learn?'Lernen abbrechen':'Eingang lernen';
    }
    draw(){
      const el=this.el;if(!el)return;
      const lastTarget=this.targetSelect?.value||'padA1',lastMode=this.modeSelect?.value||'auto';
      el.replaceChildren();
      const add=(parent,tag,txt,cls='')=>{const x=document.createElement(tag);if(cls)x.className=cls;if(txt)x.textContent=txt;parent.append(x);return x;};
      const button=(p,txt,fn)=>{const b=add(p,'button',txt);b.type='button';b.addEventListener('click',fn);return b;};
      const select=(parent,label,options,selected,fn)=>{
        const l=add(parent,'label','');add(l,'span',label);
        const s=add(l,'select','');s.setAttribute('aria-label',label);
        for(const [v,txt] of options)s.add(new Option(txt,v));s.value=selected;
        s.addEventListener('change',()=>fn(s.value));return s;
      };
      const grid=()=>add(el,'div','','field-grid'),nums=(lo,hi)=>Array.from({length:hi-lo+1},(_,i)=>[lo+i,String(lo+i)]);
      const int=(parent,label,prop,min,max)=>{
        const l=add(parent,'label','');add(l,'span',label);const n=add(l,'input','');Object.assign(n,{type:'number',min,max,value:this.p[prop]});
        n.addEventListener('change',()=>{this.remember();this.releaseInput();if(prop==='outChannel')this.outputPanic();this.p[prop]=clamp(Math.round(Number(n.value)||min),min,max);this.persist();this.draw();});return n;
      };
      add(el,'h3','Anschlüsse');
      button(el,this.access?'Ports aktualisieren':'MIDI-Gerät verbinden',()=>this.connect());
      const a=grid();
      this.inputSelect=select(a,'MIDI-Eingang',[],'',v=>{this.p.inputId=v;this.p.inputName=this.access?.inputs.get(v)?.name||'';this.persist();this.selectPorts();this.drawPorts();});
      this.outputSelect=select(a,'Zusätzlicher MIDI-Ausgang',[],'',v=>{this.outputPanic();this.p.outputId=v;this.persist();this.selectPorts();this.drawPorts();});
      int(a,'Ausgangskanal','outChannel',1,16);
      this.drawPorts();
      this.statusEl=add(el,'p',this.status);this.statusEl.setAttribute('role','status');
      add(el,'h3','Lernassistent');
      add(el,'p','Ziel wählen, „Eingang lernen“ drücken, dann genau ein Bedienelement betätigen. Für die X-Achse nach rechts und für Y nach oben bewegen. Regler langsam in beide Richtungen drehen. Die App merkt sich Port, Datentyp und Kanal.');
      const b=grid(), options=[...Object.keys(initial().map),'keys',...compass.map(d=>'dir'+d)].map(k=>[k,labelKey(k)]);
      this.targetSelect=select(b,'Ziel am Instrument',options,lastTarget,()=>{this.learn=null;this.drawMapping();});
      this.modeSelect=select(b,'Reglerkodierung',Object.entries(modeLabel),lastMode,()=>{});
      this.targetParam=select(b,'Klangparameter des Reglers',knobs.map((n,i)=>[i,n]),0,v=>{
        this.remember();this.p.knobTargets[Number(this.targetSelect.value.slice(4))]=Number(v);
        this.targets(this.targetValues);this.persist();this.drawMapping();
      });
      this.mappingDisplay=add(el,'p','');
      this.learnButton=button(el,'Eingang lernen',()=>{
        if(this.learn){this.learn=null;this.say('Lernen beendet.');this.drawMapping();}
        else this.learnTarget(this.targetSelect.value,this.modeSelect.value);
      });
      button(el,'Ziel freigeben',()=>{
        const key=this.targetSelect.value;if(key==='keys'){this.say('Für die Melodietastatur Kanal und Notenbereich einstellen.');return;}
        this.remember();this.releaseInput();this.learn=null;this.p.map[key]=null;this.persist();this.draw();this.say(labelKey(key)+' hat jetzt keinen eigenen MIDI-Eingang.');
      });
      button(el,'Zuordnung zurücknehmen',()=>this.undo()).disabled=!this.undoStack.length;
      this.drawMapping();
      const k=grid();
      int(k,'Tastenkanal','keyChannel',1,16);int(k,'Tastenbereich ab Note','keyMin',0,this.p.keyMax);int(k,'Tastenbereich bis Note','keyMax',this.p.keyMin,127);
      const conflicts=this.conflicts();
      if(conflicts.length){
        add(el,'h4','MIDI-Konflikt');const ul=add(el,'ul','');for(const issue of conflicts)add(ul,'li',issue);
        add(el,'p','Identische Daten haben dieselbe Wirkung. Sichere dein Programm im Akai-Editor mit File › Save Program. In deiner Kopie „Keybed & Controls“ auf 1 und „Pad“ auf 10 setzen, dann File › Send Program › RAM für den Test nutzen. Hier die neuen Pads lernen. Alternativ einen getrennten Tastenbereich wählen. Für gleiche Stickdaten je Achse eine eigene CC wählen oder „Ersatz für …“ lernen. Pfeiltasten funktionieren ebenfalls.');
      }
      add(el,'h3','Stick kalibrieren');
      add(el,'p','Bewege jede Achse erst zum kleinen MIDI-Wert, dann zur Mitte und zum großen Wert. Übernimm jede Position einzeln. Bei vertauschter Richtung „Umkehren“ aktivieren.');
      for(const axis of ['x','y']){
        const c=this.p.calibration[axis],row=add(el,'div','','midi-axis');add(row,'strong','Achse '+axis.toUpperCase()+' ');
        for(const [part,title] of [['low','Minimum'],['center','Mitte'],['high','Maximum']])button(row,title+' '+c[part],()=>this.calibrate(axis,part));
        const l=add(row,'label',''),box=add(l,'input','');box.type='checkbox';box.checked=c.invert;l.append(' Umkehren');
        box.addEventListener('change',()=>{this.remember();c.invert=box.checked;this.persist();this.draw();});
      }
      const deadGrid=grid();
      for(const [field,title,min,max] of [['dead','Totzone (%)',2,60],['hysteresis','Hysterese (%)',1,18]]){
        const options=nums(min,max);select(deadGrid,title,options,Math.round(100*this.p.calibration[field]),v=>{this.p.calibration[field]=Number(v)/100;this.persist();});
      }
      add(el,'h3','Lokale MIDI-Profile');const pr=grid();
      const profiles=Object.keys(this.database.profiles);if(!profiles.includes(this.p.name))profiles.push(this.p.name);
      select(pr,'Profil öffnen',profiles.map(x=>[x,x]),this.p.name,name=>this.setProfile(this.database.profiles[name]));
      const label=add(pr,'label','');add(label,'span','Kopie benennen');const name=add(label,'input','');name.maxLength=80;name.placeholder='Mein MPK Mini';
      button(pr,'Als Profil speichern',()=>{const v=name.value.trim();if(!v){this.say('Gib der Profilkopie einen Namen.');return;}this.p.name=v;this.persist();this.draw();this.say('Profil „'+v+'“ gespeichert.');});
      add(el,'p','Die Werkseinstellung dieser App erwartet Pads auf Kanal 10 mit Noten 36–43 (A) und 44–51 (B), Tasten auf Kanal 1, Regler auf CC 70–77, Pitchbend auf X und CC 1 auf Y. Akai-Programme können abweichen. Bei aktivem Hardware-ARP oder Note Repeat treffen bereits wiederholte Noten ein. Nutze dafür den einfachen Akkordmodus oder schalte den Hardware-ARP aus.');
      button(el,'Akai-Editor-Profil herunterladen',()=>{
        const url=URL.createObjectURL(new Blob([akaiEditorProgram()],{type:'application/octet-stream'}));
        const a=document.createElement('a');a.href=url;a.download='PocketSynth.mpkmini3';a.click();setTimeout(()=>URL.revokeObjectURL(url),120000);
      });
      add(el,'p','Die Datei PocketSynth.mpkmini3 im MPK mini III Program Editor öffnen. Für einen Test das aktuelle Programm zuerst als Datei sichern und die Kopie über File › Send Program › RAM laden. Die acht gespeicherten Programmplätze bleiben dabei erhalten.');
      add(el,'h3','Eingangsmonitor');
      this.monitor=add(el,'pre',this.logs.slice(-8).join('\n')||'Warte auf MIDI-Nachrichten …','midi-monitor');
    }
  }
  const modeLabel={auto:'Automatisch erkennen',absolute:'Absolut',twos:'Relativ · Zweierkomplement',offset:'Relativ · Mitte 64',sign:'Relativ · Vorzeichenbit'};
  Object.assign(PS,{Midi,midiDecode:decode,midiDefaultProfile:initial,akaiEditorProgram});
})();
