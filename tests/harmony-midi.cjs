'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {test} = require('node:test');
global.window = global;
const store=new Map();
global.localStorage = {getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
require(path.resolve(__dirname,'../app/harmony.js'));
require(path.resolve(__dirname,'../app/midi.js'));
const {harmony, noteName, melodyNote, stickDirection, Midi, midiDefaultProfile,midiDecode}=PS;
function setup() {
  store.clear();
  const calls=[];
  const cb={};
  for(const name of ['padOn','padOff','noteOn','noteOff','stick','knob','pedal','panic','leadStick','message','disconnect'])
    cb[name]=(...args)=>calls.push([name,...args]);
  const midi=new Midi(cb);
  return {midi,calls,events:name=>calls.filter(c=>c[0]===name)};
}
test('Referenzakkorde, Geste und Rückkehr zur Mitte',()=>{
  assert.deepEqual(harmony(2,'SE').notes,[59,62,66,69,73]);
  assert.equal(harmony(2,'SE').bass,35);assert.equal(harmony(2,'SE').name,'Hm9');
  assert.deepEqual(harmony(6,'E').notes,[66,69,73,76]);
  assert.equal(harmony(6,'E').bass,42);assert.equal(harmony(6,'E').name,'Fis-Moll7');
  assert.equal(harmony(2,'C').name,'Hm');
  assert.equal(harmony(7,'C').name,'Gisdim');
  assert.equal(PS.contextName(68,{key:9},true),'Gis4');
  assert.equal(PS.contextName(70,{key:5},true),'B4');
  assert.equal(PS.contextName(60,{key:1,international:true},true),'B#3');
  assert.equal(PS.contextName(65,{key:0}),'F');
  assert.equal(harmony(2,'SE',{international:true}).name,'Bm9');
  assert.equal(harmony(6,'E',{international:true}).name,'F#m7');
  assert.deepEqual(harmony(1,'SE',{key:0}).notes,[48,52,55,59,62]);
  assert.equal(harmony(1,'SE',{key:0}).name,'Cmaj9');
  assert.deepEqual(harmony(1,'SW').notes,[57,59,64]);assert.equal(harmony(1,'SW').name,'Asus2');
  assert.equal(noteName(60,false,true),'C4');
});
test('Jede Stufe in jeder Tonart, Skalen und Qualitätsintervalle',()=>{
  for(const key of Array.from({length:12},(_,i)=>i)){
    for (const [scale,[,offsets]] of Object.entries(PS.scales)){
      for(let d=1;d<=7;d++){
        const c=harmony(d,'C',{key,scale});
        assert.equal(c.active,d<=offsets.length);
        if(!c.active){assert.deepEqual(c.notes,[]);continue;}
        assert.equal(c.root,48+key+offsets[d-1]);
        assert.equal(c.root-c.bass,24);assert.equal(c.notes.length,3);
        const n=harmony(d,'SE',{key,scale});
        assert.equal(n.notes.length,5);assert.ok(n.notes.every((v,i,a)=>i===0||v>a[i-1]));
      }
    }
    for(const [chordType,[,,intervals]] of Object.entries(PS.chords))
      assert.deepEqual(harmony(1,'C',{key,chordType}).notes,intervals.map(i=>48+key+i));
  }
  assert.equal(harmony(7,'C',{key:0}).name,'Hdim');
  assert.equal(harmony(7,'E',{key:0}).name,'Hm7♭5');
  assert.equal(harmony(3,'C',{key:0,scale:'harmonicMinor'}).name,'Esaug');
  assert.equal(harmony(1,'N',{key:0}).name,'Cadd9');
  assert.equal(harmony(5,'E',{key:0}).name,'G7');
  assert.equal(harmony(1,'E',{key:0,scale:'harmonicMinor'}).name,'Cmmaj7');
  assert.equal(harmony(1,'C',{key:0,slashBass:4}).name,'C/E');
  assert.equal(harmony(1,'C',{key:0,slashBass:4}).bass%12,4);
  assert.deepEqual(harmony(1,'C',{key:0,inversion:1}).notes,[52,55,60]);
  assert.deepEqual(harmony(1,'C',{key:0,open:true}).notes,[48,55,64]);
  assert.equal(melodyNote(61,{key:0,melodySnap:true,melodyOctave:-1}),48);
  assert.equal(melodyNote(61,{key:0,melodySnap:false,melodyOctave:1}),73);
});
test('Voice Leading erhält Tonklassen und verhindert Basssprünge in die Oberstimmen',()=>{
  const first=harmony(2,'SE');
  const fixed=harmony(6,'E');
  const short=harmony(6,'E',{voiceLeading:true,previous:first.notes});
  assert.deepEqual(short.notes.map(n=>n%12).sort(),fixed.notes.map(n=>n%12).sort());
  assert.equal(short.bass,42);assert.ok(Math.min(...short.notes)<66);
});
test('Pfeil/Sticksektionen, Totzone, Winkelhysterese',()=>{
  for(const [x,y,dir] of [[0,0,'C'],[1,0,'E'],[1,1,'NE'],[0,1,'N'],[-1,1,'NW'],[-1,0,'W'],[-1,-1,'SW'],[0,-1,'S'],[1,-1,'SE']])
    assert.equal(stickDirection(x,y),dir);
  assert.equal(stickDirection(.21,0,'C',.2,.06),'C');assert.equal(stickDirection(.19,0,'E',.2,.06),'E');
  assert.equal(stickDirection(.1,0,'E',.2,.06),'C');assert.equal(stickDirection(1,.44,'E'),'E');
});
test('Überlappende Pads, Melodie, Note-off und Note-on mit Velocity 0',()=>{
  const {midi,events}=setup();
  midi.receive([0x99,37,96]);midi.receive([0x90,66,82]);midi.receive([0x99,38,78]);
  midi.receive([0xe0,127,127]);midi.receive([0xb0,1,0]);
  assert.equal(events('stick').at(-1)[1],'SE');
  midi.receive([0xb0,1,64]);midi.receive([0xe0,0,64]);
  assert.equal(events('stick').at(-1)[1],'C');
  midi.receive([0x89,37,65]);assert.equal(events('padOff')[0][1],2);
  assert.equal(events('noteOff').length,0);assert.equal(midi.down.size,2);
  midi.receive([0x99,38,0]);midi.receive([0x90,66,0]);
  assert.equal(events('noteOff')[0][1],66);assert.equal(events('padOff')[1][1],3);assert.equal(midi.down.size,0);
  midi.receive([0x99,51,127]);assert.deepEqual(events('padOn').at(-1).slice(1,3),[8,'B']);
  assert.deepEqual(midiDecode([0xe2,0,64]),{type:'bend',ch:3,v:8192});
});
test('Pedal, Portverlust und Panic',()=>{
  const {midi,events}=setup();
  midi.receive([0xb0,64,127],'Akai');midi.receive([0x90,70,100],'Akai');midi.receive([0x99,37,100],'Akai');
  midi.releaseInput('Akai');
  assert.equal(events('disconnect').at(-1)[1],'Akai');assert.equal(midi.down.size,0);
  assert.deepEqual(events('pedal').map(e=>e[1]),[true,false]);
  assert.equal(events('noteOff').length,1);assert.equal(events('padOff').length,1);
  midi.receive([0x90,90,120]);midi.receive([0xb0,123,0]);assert.equal(events('panic').length,1);assert.equal(midi.down.size,0);
});
test('Lernen, Kollision, CC-Ziel, Undo, relative und absolute Regler',()=>{
  const {midi,events}=setup();
  midi.learnTarget('padA2');midi.receive([0x90,60,92]);
  assert.deepEqual(midi.p.map.padA2,{type:'note',ch:1,num:60});
  assert.ok(midi.conflicts()[0].includes('Kanal 1 · Note 60'));
  midi.undo();assert.equal(midi.p.map.padA2.ch,10);
  midi.learnTarget('knob0');for(const v of [1,1,127,127])midi.receive([0xb0,21,v]);
  assert.equal(midi.p.map.knob0.mode,'twos');
  midi.targets([.5,.4,.4,.4,.4,.4,.4,.4]);midi.receive([0xb0,21,1]);midi.receive([0xb0,21,127]);
  assert.equal(events('knob').at(-1)[2],.5);
  for(const [vs,mode] of [[[65,65,63,63],'offset'],[[1,1,65,65],'sign'],[[40,41,42,43],'absolute']]){
    midi.learnTarget('knob0');vs.forEach(v=>midi.receive([0xb0,21,v]));assert.equal(midi.p.map.knob0.mode,mode);
  }
  midi.targets([.8,.4,.4,.4,.4,.4,.4,.4]);const before=events('knob').length;
  for(const value of [0,5,50,80])midi.receive([0xb0,21,value]);
  assert.equal(events('knob').length,before);midi.receive([0xb0,21,110]);assert.equal(events('knob').length,before+1);
  midi.p.knobTargets[0]=6;midi.targets(Array(8).fill(.25));midi.receive([0xb0,21,32]);assert.equal(events('knob').at(-1)[1],6);
  midi.learnTarget('x');midi.receive([0xe3,0,62]);assert.equal(midi.p.map.x.type,'bend');assert.equal(midi.p.map.x.ch,4);
  midi.receive([0xe3,0,62]);midi.calibrate('x','center');assert.equal(midi.p.calibration.x.center,7936);
});
test('Alternative Richtung und Lead-X/Y, Portname bei Wiederanmeldung',()=>{
  const {midi,events}=setup();
  midi.learnTarget('dirSE');midi.receive([0x94,50,120]);midi.receive([0x94,50,0]);
  midi.receive([0x94,50,120]);assert.equal(events('stick').at(-1)[1],'SE');midi.receive([0x84,50,0]);assert.equal(events('stick').at(-1)[1],'C');
  midi.cb.getSettings=()=>({stickMode:'lead',leadBend:true,leadMod:false});
  midi.receive([0xe0,127,127]);assert.deepEqual(events('leadStick').at(-1).slice(1),[1,0]);
  midi.receive([0xb0,1,0]);assert.deepEqual(events('leadStick').at(-1).slice(1),[1,-1]);
  midi.p.inputId='old';midi.p.inputName='MPK mini 3';
  const restored={id:'new',name:'MPK mini 3',state:'connected'};
  midi.access={inputs:new Map([['new',restored]]),outputs:new Map()};midi.selectPorts();
  assert.equal(midi.input.id,'new');assert.equal(midi.p.inputId,'new');
  restored.onmidimessage({data:[0x90,66,85]});assert.ok(events('noteOn').at(-1)[3].includes('new'));
  restored.state='disconnected';midi.selectPorts();assert.equal(midi.input,null);assert.equal(midi.down.size,0);
});
test('MIDI-Ausgang hält gemeinsam verwendete Töne und baut alle Referenzen ab',()=>{
  const {midi}=setup(),sent=[];
  midi.output={send:v=>sent.push(v)};
  midi.outputOn('a',[60,64,67]);midi.outputOn('b',[64,69]);midi.outputOff('a');
  assert.deepEqual(sent.filter(v=>v[0]===128).map(v=>v[1]),[60,67]);
  midi.outputOn('b',[64,71]);midi.outputPanic();assert.equal(midi.external.size,0);
  assert.deepEqual(sent.filter(v=>v[0]===144).map(v=>v[1]),[60,64,67,69,71]);
});
test('Lokales Profil und Projektprofil einschließlich deaktivierter Belegung',()=>{
  const {midi}=setup(),saved=midiDefaultProfile();
  saved.name='Eigene Session';saved.knobTargets.reverse();saved.map.padA1=null;
  midi.setProfile(saved);const restored=new Midi();
  assert.deepEqual(restored.getProfile(),saved);assert.deepEqual(midi.getProfile(),saved);
});
test('Akai-Editor-Profil, vollständige Parameterstruktur, Joystick und Banknoten',()=>{
  const b=Buffer.from(PS.akaiEditorProgram()),size=b.length,records=[];
  assert.equal(size,2873);assert.equal(b.readUInt32LE(0),1);
  for(let offset=12;offset<size;){
    const length=b.readUInt32LE(offset),index=b.readUInt32LE(offset+8);
    assert.equal(index,records.length);assert.equal(b.readUInt32LE(offset+12),length-12);
    assert.equal(b.readUInt32LE(offset+16),1);assert.equal(b.readUInt32LE(offset+20),14);
    records.push(b.subarray(offset+24,offset+length));offset+=length;
  }
  assert.equal(records.length,109);assert.equal(records[0].toString().replace(/\0+$/,''),'PGM:PocketSynth');
  assert.equal(records[1][0],9);assert.equal(records[3][0],0);
  assert.equal(records[14][0],0);assert.equal(records[17][0],1);assert.equal(records[18][0],1);assert.equal(records[19][0],1);
  for(let i=0;i<16;i++)assert.equal(records[20+i*3][0],36+i);
  for(let i=0;i<8;i++){assert.equal(records[68+i*5][0],0);assert.equal(records[69+i*5][0],70+i);}
  // Compare the generated controller map without bundling the binary fixture.
  assert.equal(require('node:crypto').createHash('sha256').update(b).digest('hex'),'5edb261e02e3e6ca863530f1b9bd525e6ec5a7e0cbfe6a1fa0a67a398b6ef36d');
});
