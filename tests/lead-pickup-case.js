// Renderer's normal UI, computer bindings, MIDI decoder and active Web Audio graph.
const I=PS.instrument,m=I.midi,engine=await I.getAudio(),field=(label)=>document.querySelector('[aria-label="'+label+'"]');
const assert=(v,msg)=>{if(!v)throw Error(msg);};
const tick=ms=>new Promise(r=>setTimeout(r,ms));
function edit(label,value){const f=field(label);if(f.type==='checkbox')f.checked=value;else f.value=value;f.dispatchEvent(new Event('change',{bubbles:true}));}
function key(evt,code){document.body.dispatchEvent(new KeyboardEvent(evt,{bubbles:true,cancelable:true,code}));}
function msg(bytes){m.receive(bytes,'local-test','Simulation');}
function groups(prefix){return [...engine.active].filter(([id])=>id.startsWith(prefix)).map(([,g])=>g);}
function snapshot(){const g=groups('lead').at(-1);return {bend:g.p.bend,mod:g.p.mod,cap:document.getElementById('stick-cap').style.top};}
const report={};
// Assign an explicit alternate direction in the real harmony editor.
edit('Rechts unten ↘','power');
key('keydown','Digit2');key('keydown','ArrowRight');key('keydown','ArrowDown');
const viaKeys=document.getElementById('chord-name').textContent;
key('keyup','Digit2');key('keyup','ArrowDown');key('keyup','ArrowRight');
msg([0x99,37,110]);msg([0xe0,127,127]);msg([0xb0,1,0]);
const viaMidi=document.getElementById('chord-name').textContent;
assert(viaKeys==='H5'&&viaMidi===viaKeys,'Alternative Richtung unterscheidet sich');
msg([0x99,37,0]);msg([0xb0,1,64]);msg([0xe0,0,64]);report.customDirection=viaKeys;
edit('Joystick-Modus','lead');
// Play toward the lower-right before striking a melody note.
key('keydown','ArrowRight');key('keydown','ArrowDown');key('keydown','KeyQ');
report.keyboardLead=snapshot();
key('keyup','KeyQ');key('keyup','ArrowDown');key('keyup','ArrowRight');
msg([0xe0,127,127]);msg([0xb0,1,0]);msg([0x90,60,106]);report.midiLead=snapshot();
assert(JSON.stringify(report.keyboardLead)===JSON.stringify(report.midiLead),'PC- und MIDI-Lead unterscheiden sich');
assert(report.midiLead.bend===2&&report.midiLead.mod===1&&report.midiLead.cap==='83%','Vorher gehaltener Stick rechts unten wird falsch auf Melodie übertragen: '+JSON.stringify(report.midiLead));
edit('Lead-Pitchbend über X',false);edit('Lead-Modulation über Y',false);
assert(snapshot().bend===0&&snapshot().mod===0,'Das Abwählen der Zuweisung ließ die Melodie verstimmt');
edit('Lead-Pitchbend über X',true);edit('Lead-Modulation über Y',true);
assert(snapshot().bend===2&&snapshot().mod===1,'Zuweisung hat gehaltene Achsen verloren');
msg([0xe0,0,64]);msg([0xb0,1,64]);
const original=groups('lead')[0];report.recentered={...snapshot(),vibrato:original.p.vibrato};
msg([0x99,37,100]);const before=groups('chord')[0];const newPatch=PS.presets.find(p=>p.id!==before.p.id);
I.setPreset(newPatch);const after=groups('chord')[0];
assert(after!==before&&after.p.id===newPatch.id&&Number.isFinite(before.offAt),'Presetwechsel mit gehaltenem Akkord fehlgeschlagen');
assert(engine.active.size===2&&groups('lead')[0]===original,'Presetwechsel hat gehaltene Melodie ungewollt umgeschaltet');
const initial=I.getPreset().cutoff, normalized=Math.log(initial/80)/Math.log(16000/80);
const first=normalized>.5?0:127,second=normalized>.5?6:120,last=127-first;
msg([0xb0,70,first]);msg([0xb0,70,second]);assert(I.getPreset().cutoff===initial,'Physischer Regler sprang nach Presetwechsel');
msg([0xb0,70,last]);const captured=I.getPreset().cutoff;assert(captured!==initial,'Regler verfehlte den Durchgang durch das gespeicherte Ziel');
report.pickup={before:initial,after:captured};
edit('Ziel am Instrument','knob1');edit('Klangparameter des Reglers','6');
const oldReverb=I.getPreset().reverb,oldQ=I.getPreset().resonance;
msg([0xb0,71,Math.round(oldReverb*127)]);msg([0xb0,71,90]);
assert(Math.abs(I.getPreset().reverb-90/127)<1e-8 && I.getPreset().resonance===oldQ,'Die alternative physische Reglerbelegung erreichte das falsche Ziel');
report.remappedK2={reverb:I.getPreset().reverb,message:document.getElementById('macro-scope').textContent};
msg([0x99,37,0]);msg([0x90,60,0]);assert(engine.active.size===0,'Gehaltene Eingaben blieben nach Loslassen aktiv');
edit('Modus','lead');msg([0xe0,0,0]);msg([0xb0,1,127]);msg([0x99,37,90]);
const padLead=groups('chord')[0];assert(padLead.voices.length===1 && padLead.p.bend===-2 && padLead.p.mod===1,'Pad-Einzelton folgt nicht den gehaltenen Lead-Achsen');
report.padLead={voices:padLead.voices.length,bend:padLead.p.bend,mod:padLead.p.mod};
msg([0x99,37,0]);
I.panic();await tick(60);
return report;
