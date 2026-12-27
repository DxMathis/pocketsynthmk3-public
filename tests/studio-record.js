// Deterministic transport input + actual stereo offline rendering of the resulting six-track project.
const context={currentTime:0},clock={ctx:context,setTempo(){}};
let preset=PS.presets[0],settings={...PS.harmonyDefaults,master:.72},profile={name:'Testgerät',pads:[{channel:10,note:45}]};
const api={getEngine:()=>clock,getAudio:async()=>clock,getPreset:()=>preset,getSettings:()=>settings,getProfile:()=>profile,
  applyProfile:v=>{profile=v;},setPreset:v=>{preset=v;},applySettings:v=>{settings=v;}};
const st=new PS.Studio(api),check=(ok,why)=>{if(!ok)throw Error(why);};
st.project.countIn=0;st.setTempo(120);
const at=beat=>{context.currentTime=st.timeAt(beat);};
await st.recordToggle();
const trigger=(beat,event)=>{at(beat);st.recordEvent(event,context.currentTime);};
const B=PS.harmony(2,'SE',settings),F=PS.harmony(6,'E',settings);
trigger(.01,{type:'on',id:'pad',notes:B.notes,bass:B.bass,preset,velocity:.8,opts:{}});
trigger(3.9,{type:'update',id:'pad',notes:F.notes,bass:F.bass});
trigger(7,{type:'param',id:'pad',key:'cutoff',value:4100});
trigger(11.9,{type:'off',id:'pad'});
at(16.01);st.advanceTake(st.clockBeat());
check(st.project.tracks[0].events.length===4,'Erster Take');
const fixed=JSON.stringify(st.project.tracks[0].events);
const soundId=st.project.tracks[0].events[0].sound;
preset=PS.presets[5]; // Independent second track should keep the already recorded Welle patch.
check(st.project.sounds[soundId].id==='welle','Presetwechsel verändert vorhandene Spur');
await st.recordToggle();const overdub=st.take.start;
trigger(overdub+.1,{type:'on',id:'dub',notes:[50],bass:null,preset,velocity:.6});
trigger(overdub+.8,{type:'off',id:'dub'});at(overdub+16.01);st.advanceTake(st.clockBeat());
check(st.project.tracks[0].events.length===6,'Overdub nicht eingemischt');st.undo(0);
check(JSON.stringify(st.project.tracks[0].events)===fixed,'Undo stellt ersten Take nicht wieder her');
st.setTrack(1);await st.recordToggle();const second=st.take.start;
trigger(second+.25,{type:'on',id:'bass',notes:[42],bass:null,preset,velocity:.65});
trigger(second+1.25,{type:'off',id:'bass'});at(second+16.01);st.advanceTake(st.clockBeat());st.stop();
check(st.project.tracks[1].events.length===2,'Zweiter Take');
const arr=st.saveProject();arr.drums.enabled=true;
arr.settings.key=0; // Recorded note snapshots remain in their original key.
check(arr.tracks[0].events[0].notes.join(',')==='59,62,66,69,73','Aufgenommene Noten nach Tonartwechsel');
const assetFrames=2400,a=new Int16Array(assetFrames);for(let i=0;i<a.length;i++)a[i]=Math.round(14000*Math.sin(i/48000*2*Math.PI*180)*Math.exp(-5*i/a.length));
let bin='';for(const v of new Uint8Array(a.buffer))bin+=String.fromCharCode(v);
const asset={name:'Eigener Impuls.wav',rate:48000,data:btoa(bin)};
arr.drums.samples[0]={sample:asset,sampleRoot:60,sampleStart:.04,sampleEnd:.85,sampleFade:.002};
arr.title='Umzugsprobe';st.loadProject(arr);
const s=st.saveProject(), timeline=PS.projectTimeline(s,0,64);
const starts=timeline.filter(x=>x.event.type==='on'&&x.group.startsWith('t0/')).map(x=>x.at);
check(starts.length===4&&starts.every((v,i)=>Math.abs(v-(i*16+.01))<.00001),'Taktgrenzen nach vier Durchläufen');
const buffer=await st.render(s,false);
check(buffer.numberOfChannels===2&&buffer.length===384000&&buffer.sampleRate===48000,'WAV-Länge 120 BPM');
function checksum(b){let h=2166136261,peak=0;const pcm=new Uint8Array(PS.encodeWav(b));
  for(const v of pcm)h=Math.imul(h^v,16777619)>>>0;
  for(let i=0;i<b.length;i++){const v=b.getChannelData(0)[i];check(Number.isFinite(v),'NaN');peak=Math.max(peak,Math.abs(v));}
  return {hash:h.toString(16),peak};
}
const result=checksum(buffer);
check(result.peak>.03&&result.peak<1,'Pegel');
const bytes=new TextEncoder().encode(JSON.stringify(s));let bytestr='';for(const v of bytes)bytestr+=String.fromCharCode(v);
const audioBytes=new Uint8Array(PS.encodeWav(buffer));let wave='';for(let i=0;i<audioBytes.length;i+=16000)wave+=String.fromCharCode(...audioBytes.subarray(i,i+16000));
return {takes:2,overdubUndo:true,barsChecked:16,clipStarts:starts,rate:48000,frames:buffer.length,projectProfile:s.profile.name,
  sample:asset.name,...result,files:{'Umzugsprobe.pocketsynth.json':btoa(bytestr),'Referenz.wav':btoa(wave)}};
