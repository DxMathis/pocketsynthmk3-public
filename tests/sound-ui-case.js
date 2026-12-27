// Exercise the actual sound library, importers, microphone controls (generated test stream), and editor.
const assert=(v,m)=>{if(!v)throw Error(m)};
const until=async(fn,ms=4000)=>{const end=performance.now()+ms;while(performance.now()<end){if(fn())return;await new Promise(r=>setTimeout(r,25))}throw Error('Zeitüberschreitung: '+fn.toString())};
const host=document.createElement('main');document.body.append(host);
const ctx=new AudioContext(),e=new PS.Engine(ctx);await ctx.resume();
let patch={...PS.presets[0]},arp={mode:'chord'},previews=0,drum=null,edits=0;
const panel=PS.mountSound(host,{
  getPreset:()=>patch,setPreset:p=>{patch=p},editPreset:(p,k,v)=>{patch=p;edits++},getArp:()=>arp,setArp:v=>{arp=v},
  getAudio:async()=>e,preview:()=>previews++,setDrumSample:(i,p)=>drum={i,p}
});
const button=(txt,root=host)=>[...root.querySelectorAll('button')].find(x=>x.textContent.trim()===txt);
const range=(txt)=>[...host.querySelectorAll('label')].find(x=>x.firstElementChild?.textContent===txt)?.querySelector('input,select');
const click=(txt)=>{const b=button(txt);assert(b,'Button fehlt: '+txt);b.click()};
const fire=(ctl,event)=>ctl.dispatchEvent(new Event(event,{bubbles:true}));
const search=host.querySelector('[type=search]'),lib=host.querySelector('.pss-list');
assert(lib.children.length===56,'Werkbankgröße');search.value='glas';fire(search,'input');assert(lib.children.length===1,'Suche');lib.firstElementChild.click();assert(patch.name==='Glasregen','Auswahl');
click('▷ Klangvorschau');assert(previews===1,'Preview');click('☆ Merken');assert(button('★ Gemerkt'),'Favorit');
search.value='';fire(search,'input');click('☆ Favoriten');assert(lib.children.length===1,'Favoritenfilter');
const cutoff=range('Grenzfrequenz');cutoff.value=2020;fire(cutoff,'input');assert(patch.cutoff===2020&&edits===1,'Editor');
const seed=range('Startwert');seed.value=123;range('Verändern').value='both';click('Würfeln');const result=JSON.stringify([patch,arp]);click('Undo');assert(patch.name==='Glasregen'&&arp.mode==='chord','Undo');
click('Würfeln');assert(result===JSON.stringify([patch,arp]),'Seed');click('Undo');
const save=host.querySelector('[aria-label=Presetname]');save.value='Lokaler Testklang';click('Lokal speichern');await until(()=>patch.name==='Lokaler Testklang');
const dbList=await new Promise((ok,no)=>{const r=indexedDB.open('pocketsynth-klaenge',1);r.onsuccess=()=>{const req=r.result.transaction('sounds').objectStore('sounds').getAll();req.onsuccess=()=>ok(req.result);req.onerror=no};r.onerror=no});
assert(dbList.some(s=>s.cutoff===2020&&s.name==='Lokaler Testklang'),'Persistenz');
const rates=24000,len=rates/3,bytes=new Uint8Array(44+len*2),dv=new DataView(bytes.buffer);
function str(o,s){for(let i=0;i<s.length;i++)dv.setUint8(o+i,s.charCodeAt(i))}
str(0,'RIFF');dv.setUint32(4,bytes.length-8,true);str(8,'WAVE');str(12,'fmt ');dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,1,true);dv.setUint32(24,rates,true);dv.setUint32(28,rates*2,true);dv.setUint16(32,2,true);dv.setUint16(34,16,true);str(36,'data');dv.setUint32(40,len*2,true);for(let i=0;i<len;i++)dv.setInt16(44+2*i,Math.round(22000*Math.sin(i*2*Math.PI*320/rates)),true);
const dt=new DataTransfer();dt.items.add(new File([bytes],'Import-Test.wav',{type:'audio/wav'}));
const input=host.querySelector('input[accept^=".wav"]');input.files=dt.files;fire(input,'change');await until(()=>patch.sample?.name==='Import-Test.wav');assert(patch.mode==='sample','Tonalmodus');
click('Bank B zuweisen');assert(drum.i===0&&drum.p.sample.data===patch.sample.data,'Pad-Zuweisung');
const presetInput=host.querySelector('input[accept^=".json"]'),json=new DataTransfer();json.items.add(new File([JSON.stringify({preset:{...patch,name:'Importpreset'}})],'import.json'));presetInput.files=json.files;fire(presetInput,'change');await until(()=>patch.name==='Importpreset');assert(patch.sample.name==='Import-Test.wav','Presetimport mit eingebettetem WAV');
// Substitute a generated test signal at the capture boundary. No physical input is opened.
const media=ctx.createMediaStreamDestination(),tone=ctx.createOscillator(),quiet=ctx.createGain();tone.frequency.value=244;quiet.gain.value=.14;tone.connect(quiet);quiet.connect(media);tone.start();
const originalGet=navigator.mediaDevices.getUserMedia;
Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>media.stream,configurable:true});
click('Mikrofon aktivieren');await until(()=>button('Mikrofon beenden'));assert(button('Direktmonitor aus').getAttribute('aria-pressed')==='false','Monitoring standardmäßig aus');
click('Direktmonitor aus');assert(button('Direktmonitor an').getAttribute('aria-pressed')==='true','Monitoring ein');click('Direktmonitor an');
click('● Aufnehmen');await until(()=>button('■ Aufnahme beenden'));await new Promise(r=>setTimeout(r,850));click('■ Aufnahme beenden');
await until(()=>patch.sample?.name==='Mikrofon-Take',8000);assert(patch.sample.data.length>10000,'Aufnahmedaten');
click('Mikrofon beenden');assert(e.mic===null,'Mikrofon beendet');
const sampleSeconds=patch.sample.data.length*.75/2/patch.sample.rate;
Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:originalGet,configurable:true});panel.dispose();tone.stop();await ctx.close();
return {presetBrowser:56,favorites:true,preview:true,editor:true,seed:123,undo:true,indexedDB:true,embeddedSampleImport:true,
  sampleAssignedToBankB:true,microphoneSource:'synthetischer MediaStream',microphoneTakeSeconds:sampleSeconds,monitoringExplicit:true};
