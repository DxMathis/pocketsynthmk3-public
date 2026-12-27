/* PocketSynth MK3 · Musical pitch is stored in MIDI semitones, C4 = 60. */
(() => {
  'use strict';
  const PS = window.PS ||= {};
  const scales = {
    major: ['Dur', [0,2,4,5,7,9,11]],
    minor: ['Natürliches Moll', [0,2,3,5,7,8,10]],
    harmonicMinor: ['Harmonisches Moll', [0,2,3,5,7,8,11]],
    dorian: ['Dorisch', [0,2,3,5,7,9,10]],
    mixolydian: ['Mixolydisch', [0,2,4,5,7,9,10]],
    pentatonic: ['Dur-Pentatonik · 5 Pads', [0,2,4,7,9]],
    minorPentatonic: ['Moll-Pentatonik · 5 Pads', [0,3,5,7,10]]
  };
  const chords = {
    major:['Dur','',[0,4,7]], minor:['Moll','m',[0,3,7]], dim:['Vermindert','dim',[0,3,6]],
    aug:['Übermäßig','aug',[0,4,8]], power:['Powerchord','5',[0,7]],
    sus2:['Sus2','sus2',[0,2,7]], sus4:['Sus4','sus4',[0,5,7]],
    six:['Dur mit Sexte','6',[0,4,7,9]], m6:['Moll mit Sexte','m6',[0,3,7,9]],
    maj7:['Große Septime','maj7',[0,4,7,11]], m7:['Mollseptakkord','m7',[0,3,7,10]],
    dom7:['Dominantseptakkord','7',[0,4,7,10]], halfdim:['Halbvermindert','m7♭5',[0,3,6,10]],
    add9:['Dur mit None','add9',[0,4,7,14]], madd9:['Moll mit None','m(add9)',[0,3,7,14]],
    maj9:['Große Septime und None','maj9',[0,4,7,11,14]], m9:['Moll mit None und Septime','m9',[0,3,7,10,14]],
    dom9:['Dominantnone','9',[0,4,7,10,14]]
  };
  const variants = {triad:'Stufenakkord', seventh:'Stufenseptime', ninth:'Stufennone', added:'None ohne Septime', sixth:'Diatonische Sexte'};
  const directions = {C:'Mitte', E:'Rechts →', SE:'Rechts unten ↘', S:'Unten ↓', SW:'Links unten ↙', W:'Links ←', NW:'Links oben ↖', N:'Oben ↑', NE:'Rechts oben ↗'};
  const defaultMap = {C:'triad',E:'seventh',SE:'ninth',S:'power',SW:'sus2',W:'sus4',NW:'sixth',N:'added',NE:'maj7'};
  const defaults = {
    key:9,scale:'major',international:false,voiceLeading:false,inversion:0,open:false,slashBass:-1,
    chordType:'auto', directionMap:{...defaultMap}, mode:'chord', strumMs:31,
    arpOrder:'up',arpOctaves:1,arpGate:.72,swing:0,rate:4,seed:173,melodyOctave:0,
    melodyPreset:'',melodySnap:false,stickMode:'chord',leadBend:true,leadMod:true
  };
  const mod = (value,b) => ((value % b) + b) % b;
  const midiNote = n => Math.max(0, Math.min(127, Math.round(n)));
  const german = ['C','Cis','D','Es','E','F','Fis','G','As','A','B','H'];
  const english = ['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
  const roman = ['I','II','III','IV','V','VI','VII'];
  function noteName(note, international=false, octave=false) {
    if (!Number.isFinite(Number(note))) return '–';
    const n = Math.round(note);
    return (international ? english : german)[mod(n,12)] + (octave ? Math.floor(n / 12) - 1 : '');
  }
  // Choose the accidental by scale degree, e.g. G-sharp is the seventh of A.
  function scaleSpelling(tonic,degree,note,international){
    const naturalPitch=[0,2,4,5,7,9,11],letters='CDEFGAB';
    const tonicLetter=english[mod(tonic,12)][0],i=(letters.indexOf(tonicLetter)+degree)%7;
    const shift=mod(note-naturalPitch[i]+6,12)-6;
    if(Math.abs(shift)>2)return noteName(note,international);
    if(international)return letters[i]+(shift>0?'#'.repeat(shift):'b'.repeat(-shift));
    const de='CDEFGAH'[i];
    if(shift>=0)return de+'is'.repeat(shift);
    const flat=['Ces','Des','Es','Fes','Ges','As','B'][i];
    return shift===-1?flat:({Es:'Eses',As:'Asas',B:'Heses'})[flat]||flat+'es';
  }
  function contextName(note,settings={},octave=false){
    if(!Number.isFinite(note))return '–';
    const key=Number(settings.key??defaults.key),scale=settings.scale||defaults.scale;
    const parent=scale==='pentatonic'?scales.major:scale==='minorPentatonic'?scales.minor:(scales[scale]||scales.major);
    const degree=parent[1].indexOf(mod(note-key,12)),intl=!!settings.international;
    if(degree<0)return noteName(note,intl,octave);
    const name=scaleSpelling(key,degree,note,intl);
    if(!octave)return name;
    // At enharmonic octave boundaries, H-is belongs to the lower octave.
    const spelled=scaleSpelling(key,degree,note,true);
    const accidental=(spelled.match(/#/g)||[]).length-(spelled.match(/b/g)||[]).length;
    return name+(Math.floor((note-accidental)/12)-1);
  }
  function chordSuffix(intervals) {
    const key = intervals.join(',');
    for (const [,suffix,ints] of Object.values(chords)) if (ints.join(',') === key) return suffix;
    const triad = intervals.slice(0,3).join(',');
    const base = {'0,3,6':'dim','0,3,7':'m','0,4,7':'','0,4,8':'aug'}[triad] ?? '';
    const extension = intervals[3];
    if (extension === undefined) return base;
    let name = base;
    if (extension === 9) name += base==='dim' ? '7' : '6';
    else if (extension === 8) name += '(♭6)';
    else if (extension === 10) name = base === 'dim' ? 'm7♭5' : base+'7';
    else if (extension === 11) name += 'maj7';
    else if (extension === 13) name += '(add♭9)';
    else if (extension === 14) name += '(add9)';
    else if (extension === 15) name += '(add♯9)';
    if (intervals.length > 4) {
      if (intervals[4] === 14 && !name.includes('♭5')) name = name.replace(/7$/, '9');
      else name += ({13:'(♭9)',14:'(9)',15:'(♯9)'})[intervals[4]] || '';
    }
    return name;
  }
  // Match voices in pitch order. Penalize wide gaps as well as total travel.
  function leadVoices(notes, previous) {
    if (!Array.isArray(previous) || !previous.length) return notes;
    const old = previous.filter(Number.isFinite).slice().sort((a,b)=>a-b);
    if (!old.length) return notes;
    const pool = notes.flatMap(n=>[-24,-12,0,12,24].map(offset=>n+offset))
      .filter(n=>n>=36&&n<=96).sort((a,b)=>a-b);
    const pcs = notes.map(n=>mod(n,12));
    const target = notes.map((_,i)=>old[Math.round(i*(old.length-1)/Math.max(1,notes.length-1))]);
    let best = notes;
    let bestCost = Infinity;
    function search(voices,used,start,cost) {
      if (voices.length===notes.length) {if (cost < bestCost) {bestCost=cost; best=voices.slice();} return;}
      const i=voices.length;
      for (let j=start;j<pool.length;j++) {
        const n=pool[j], bit=1<<pcs.indexOf(mod(n,12));
        if (used&bit) continue;
        const spread=i===0?0:Math.max(0,n-voices[i-1]-12);
        const delta=Math.abs(target[i]-n)+.10*Math.abs(notes[i]-n)+spread;
        if (cost+delta >= bestCost) continue;
        voices.push(n); search(voices,used|bit,j+1,cost+delta); voices.pop();
      }
    }
    search([],0,0,0);
    return best;
  }
  function harmony(degree, direction='C', configuration={}) {
    const s = {...defaults,...configuration};
    const offsets = (scales[s.scale] || scales.major)[1], index = Number(degree)-1;
    if (!Number.isInteger(index) || index<0 || index>=offsets.length)
      return {name:'–',notes:[],bass:null,root:null,degreeLabel:'–',active:false,direction};
    const tonic = 48 + mod(Number(s.key)||0,12), root = tonic + offsets[index];
    const parentScale = offsets.length===5 ? (s.scale==='minorPentatonic'?scales.minor:scales.major)[1] : offsets;
    const diatonicIndex = parentScale.indexOf(offsets[index]);
    const step = interval => {
      const i=diatonicIndex+interval;
      return parentScale[i%7]+12*Math.floor(i/7)-offsets[index];
    };
    const triad=[0,step(2),step(4)];
    let variant=(s.directionMap || defaultMap)[direction] || defaultMap[direction] || 'triad';
    if (direction==='C' && s.chordType!=='auto') variant=s.chordType;
    let intervals;
    if (chords[variant]) intervals=chords[variant][2].slice();
    else switch(variant) {
      case 'seventh': intervals=[...triad,step(6)]; break;
      case 'ninth': intervals=[...triad,step(6),step(8)]; break;
      case 'added': intervals=[...triad,step(8)]; break;
      case 'sixth': intervals=[...triad,step(5)]; break;
      default: intervals=triad;
    }
    let notes=intervals.map(i=>root+i);
    for (let i=0;i<Math.min(Number(s.inversion)||0,notes.length-1);i++) {
      let n=notes.shift();
      while (n<=notes[notes.length-1]) n+=12;
      notes.push(n);
    }
    if (s.open) notes=notes.map((n,i)=>n+(i%2?12:0)).sort((a,b)=>a-b);
    if (s.voiceLeading) notes=leadVoices(notes,s.previous);
    const hasSlash=Number(s.slashBass)>=0 && Number(s.slashBass)<12;
    const bass=hasSlash? root-24-mod(root-Number(s.slashBass),12) : root-24;
    const suffix=chordSuffix(intervals), name=scaleSpelling(tonic,diatonicIndex,root,s.international)+(!s.international && suffix==='m7' ? '-Moll7' : suffix)
      +(hasSlash && mod(bass,12)!==mod(root,12) ? '/'+contextName(bass,s) : '');
    const numeral=roman[index], degreeLabel=(triad[1]===3 ? numeral.toLowerCase() : numeral)+(triad[2]===6?'°':triad[2]===8?'+':'');
    return {name,notes,bass,root,degreeLabel,active:true,direction,intervals};
  }
  function melodyNote(input,configuration={}) {
    const s={...defaults,...configuration}, base=midiNote(input+12*(Number(s.melodyOctave)||0));
    if (!s.melodySnap) return base;
    const allowed=(scales[s.scale]||scales.major)[1];
    for (let d=0;d<12;d++) for (const n of [base-d,base+d]) {
      if(n>=0 && n<=127 && allowed.includes(mod(n-s.key,12))) return n;
    }
    return base;
  }
  const compass=['E','NE','N','NW','W','SW','S','SE'];
  function stickDirection(x,y,previous='C',dead=.19,hysteresis=.07) {
    if (Math.hypot(x,y) < Math.max(.02,dead+(previous==='C'?hysteresis:-hysteresis))) return 'C';
    const angle=Math.atan2(y,x);
    if(compass.includes(previous)){
      const previousAngle=compass.indexOf(previous)*Math.PI/4;
      const delta=Math.atan2(Math.sin(angle-previousAngle),Math.cos(angle-previousAngle));
      if(Math.abs(delta)<Math.PI/8+hysteresis) return previous;
    }
    return compass[mod(Math.round(angle/(Math.PI/4)),8)];
  }
  function mountHarmony(el,settings,changed=()=>{}) {
    const inputs=[], fresh=JSON.parse(JSON.stringify(defaults));
    for(const k of Object.keys(defaults)) if(settings[k]==null) settings[k]=fresh[k];
    const title=(parent,tag,txt)=>{const h=document.createElement(tag);h.textContent=txt;parent.append(h);return h;};
    function section(name,description){
      title(el,'h3',name); if(description) title(el,'p',description);
      const grid=document.createElement('div'); grid.className='field-grid';el.append(grid);return grid;
    }
    function field(parent,key,label,options,unit=''){
      const wrap=document.createElement('label'), caption=document.createElement('span');caption.textContent=label;wrap.append(caption);
      let input,show=()=>{};
      const nested=key.startsWith('map.'), read=()=>nested?(settings.directionMap||defaultMap)[key.slice(4)]:settings[key];
      if(Array.isArray(options)){
        input=document.createElement('select');
        for(const [v,txt] of options){const o=document.createElement('option');o.value=v;o.textContent=txt;input.append(o);}
      }else if(options===true){input=document.createElement('input');input.type='checkbox';}
      else{
        input=document.createElement('input');Object.assign(input,{type:'range',...options});
        const val=document.createElement('output');wrap.append(val);show=()=>{val.textContent=read()+unit;};
      }
      input.setAttribute('aria-label',label);
      input.addEventListener(input.type==='range'?'input':'change',()=>{
        let value=input.type==='checkbox'?input.checked:input.value;
        if(!nested && typeof defaults[key]==='number') value=Number(value);
        if(nested) settings.directionMap={...defaultMap,...settings.directionMap,[key.slice(4)]:value};
        else settings[key]=value;
        show(); changed(nested?'directionMap':key,nested?settings.directionMap:value);
      });
      wrap.append(input);parent.append(wrap);
      inputs.push(()=>{if(input.type==='checkbox')input.checked=!!read();else input.value=read()??'';show();});
      return input;
    }
    el.replaceChildren();
    const g=section('Tonart und Akkorde','Die Pads folgen der Tonleiter. Dur- und Moll-Pentatonik verwenden fünf Pads. Die Erweiterungen stammen aus der zugehörigen Dur- oder Molltonleiter. Bereits aufgenommene Töne behalten ihre Tonhöhe.');
    const keys=Array.from({length:12},(_,n)=>[n,noteName(n,settings.international)]);
    const keySelect=field(g,'key','Grundton',keys);
    field(g,'scale','Tonleiter',Object.entries(scales).map(([v,[label]])=>[v,label]));
    field(g,'chordType','Grundform in der Mitte',[['auto','Aus der Tonleiter'],...Object.entries(chords).map(([v,[label]])=>[v,label])]);
    field(g,'inversion','Umkehrung',[[0,'Grundstellung'],[1,'Erste'],[2,'Zweite'],[3,'Dritte']]);
    const slashSelect=field(g,'slashBass','Slash-Bass',[[-1,'Grundton'],...keys]);
    field(g,'voiceLeading','Kurze Stimmwege',true);
    field(g,'open','Offene Lage',true);field(g,'international','Internationale Notennamen',true);
    const p=section('Spielweise');
    field(p,'mode','Modus',[['chord','Akkord'],['strumUp','Strum aufwärts'],['strumDown','Strum abwärts'],['lead','Einzelton'],['drone','Drone halten'],['repeat','Rhythmisches Repeat'],['arp','Arpeggiator']]);
    field(p,'strumMs','Strum-Abstand',{min:4,max:120,step:1},' ms');
    field(p,'rate','Repeat- und Arp-Raster',[[1,'1/4'],[2,'1/8'],[3,'1/8 Triolen'],[4,'1/16'],[6,'1/16 Triolen'],[8,'1/32']]);
    field(p,'arpOrder','Arp-Richtung',[['up','Aufwärts'],['down','Abwärts'],['updown','Auf und ab'],['played','Spielreihenfolge'],['random','Zufall mit Startwert']]);
    field(p,'arpOctaves','Arp-Oktaven',[[1,'Eine'],[2,'Zwei'],[3,'Drei']]);
    field(p,'arpGate','Gate-Anteil',{min:.1,max:.98,step:.01});
    field(p,'swing','Swing-Verzögerung',{min:0,max:.45,step:.01});
    field(p,'seed','Arp-Startwert',{min:1,max:999,step:1});
    const m=section('Melodietastatur');
    const presetSelect=field(m,'melodyPreset','Melodieklang',[['','Wie Akkordklang'],...(PS.presets||[]).map(x=>[x.id,x.name])]);
    field(m,'melodyOctave','Register',[-2,-1,0,1,2].map(n=>[n,(n>0?'+':'')+n+' Okt.']));
    field(m,'melodySnap','Melodie zur Tonleiter führen',true);
    const j=section('Joystick');
    field(j,'stickMode','Joystick-Modus',[['chord','Akkord färben'],['lead','Melodie steuern']]);
    field(j,'leadBend','Lead-Pitchbend über X',true);
    field(j,'leadMod','Lead-Modulation über Y',true);
    const options=[...Object.entries(variants),...Object.entries(chords).map(([key,[label]])=>[key,label])];
    for(const [pos,label] of Object.entries(directions)) field(j,'map.'+pos,label,options);
    const refresh=()=>{
      if(presetSelect.options.length===1 && PS.presets?.length) for(const p of PS.presets)presetSelect.add(new Option(p.name,p.id));
      for(let n=0;n<12;n++){const txt=noteName(n,settings.international);keySelect.options[n].textContent=txt;slashSelect.options[n+1].textContent=txt;}
      for(const draw of inputs)draw();
    };
    refresh();
    return {refresh};
  }
  const variantNames={...variants,...Object.fromEntries(Object.entries(chords).map(([k,v])=>[k,v[0]]))};
  function directionLabel(direction,settings={}) {
    const type=direction==='C' && settings.chordType && settings.chordType!=='auto' ? settings.chordType : (settings.directionMap||defaultMap)[direction]||defaultMap[direction];
    return ({triad:'Grundform',seventh:'Septime',ninth:'None',sixth:'Sexte',added:'add9',power:'Power',sus2:'sus2',sus4:'sus4',maj7:'maj7'})[type] || chords[type]?.[1] || variantNames[type] || 'Grundform';
  }
  Object.assign(PS,{harmonyDefaults:defaults,scales,chords,directionNames:directions,directionVariants:variantNames,directionLabel,scaleName:id=>(scales[id]||scales.major)[0],harmony,noteName,contextName,melodyNote,stickDirection,mountHarmony});
})();
