// Executed in the packaged Chromium audio renderer by run-electron.cjs.
const sr=44100, w=PS.presets[0];
function near(ok,label){if(!ok)throw Error(label)}
async function render(sec,sequence){
  const c=new OfflineAudioContext(2,Math.ceil(sec*sr),sr);
  const e=new PS.Engine(c);e.setTempo(140,0);sequence(e,c);return await c.startRendering();
}
function powers(b,a,z) {
  const x=b.getChannelData(0),y=b.getChannelData(1);let energy=0,peak=0,n=0;
  for(let i=Math.round(a*sr);i<Math.min(x.length,Math.round(z*sr));i++){const l=x[i],r=y[i];near(isFinite(l)&&isFinite(r),'NaN/Inf');energy+=l*l+r*r;n+=2;peak=Math.max(peak,Math.abs(l),Math.abs(r))}
  return {rms:Math.sqrt(energy/n),peak};
}
function wave64(b){
  const n=b.length,data=new Uint8Array(44+4*n),dv=new DataView(data.buffer);
  const s=(p,v)=>[...v].forEach((ch,i)=>dv.setUint8(p+i,ch.charCodeAt(0)));
  s(0,'RIFF');dv.setUint32(4,data.length-8,true);s(8,'WAVE');s(12,'fmt ');dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,2,true);dv.setUint32(24,sr,true);dv.setUint32(28,sr*4,true);dv.setUint16(32,4,true);dv.setUint16(34,16,true);s(36,'data');dv.setUint32(40,n*4,true);
  for(let i=0;i<n;i++)for(let ch=0;ch<2;ch++)dv.setInt16(44+4*i+2*ch,Math.round(32767*Math.max(-1,Math.min(1,b.getChannelData(ch)[i]))),true);
  let str='';for(let i=0;i<data.length;i+=16000)str+=String.fromCharCode(...data.subarray(i,i+16000));return btoa(str);
}
const comp=[];
for(let stage=0;stage<4;stage++){
  const p=PS.compareWelle(stage);
  const b=await render(6.5,e=>{e.on('a',[59,62,66,69,73],35,p,.82,.05);e.update('a',[66,69,73,76],42,2.1);e.off('a',4.15)});
  comp.push({stage,...powers(b,.05,4.15),file:stage===0||stage===3?wave64(b):null});
}
const simple={...w,wave:'sine',mix2:0,volume:.8,noise:0,sub:0,chorus:0,delay:0,flanger:0,reverb:0,drive:0,detune:0,vibrato:0,filterOn:false,
  attack:.005,decay:.01,sustain:1};
const pulse=await render(3.4,e=>{e.on('a',[81],null,simple,.8,0);e.off('a',3.3)});
const amps=[];for(let t=.25;t<3.25;t+=.005)amps.push(powers(pulse,t,t+.009).rms);
const av=amps.reduce((a,b)=>a+b)/amps.length;
let bestHz=0,best=0;
for(let f=7;f<=12;f+=.01){
  let re=0,im=0;amps.forEach((v,i)=>{re+=(v-av)*Math.cos(2*Math.PI*f*i*.005);im+=(v-av)*Math.sin(2*Math.PI*f*i*.005)});
  if(re*re+im*im>best){best=re*re+im*im;bestHz=f}
}
near(Math.abs(bestHz-140/15)<.06,'Tremolo-Frequenz '+bestHz);
const gl=await render(2,e=>{e.on('bass',[],35,{...simple,tremolo:0,glide:.46},.9,.01);e.update('bass',[],42,.7);e.off('bass',1.8)});
function frequency(b,t,dur){
  const x=b.getChannelData(0),cross=[];
  for(let i=Math.floor(t*sr)+1;i<(t+dur)*sr;i++)if(x[i-1]<0&&x[i]>=0)cross.push(i-x[i]/(x[i]-x[i-1]));
  return sr*(cross.length-1)/(cross.at(-1)-cross[0]);
}
const glideHz=[.5,.76,.9,1.05,1.28].map(t=>[t,frequency(gl,t,.1)]);
near(glideHz.every((v,i)=>!i||v[1]>glideHz[i-1][1])&&Math.abs(glideHz[0][1]-61.735)<.5&&Math.abs(glideHz[4][1]-92.499)<.5,'Bass Glide '+glideHz);
const rel=await render(4,e=>{e.on('a',[69],null,{...simple,tremolo:0,release:2},1,.01);e.off('a',1)});
const releaseRMS=[.85,1.4,2,2.65,3.05].map(t=>[t,powers(rel,t,t+.06).rms]);
near(releaseRMS[3][1]>.005&&releaseRMS[4][1]<.000001,'Release '+releaseRMS);
const bank=await render(PS.presets.length*.4+1,e=>{PS.presets.forEach((p,i)=>{e.on('p'+i,[57,60,64],null,{...p,release:.08},.8,i*.4);e.off('p'+i,i*.4+.32)})});
const bankSignal=PS.presets.map((p,i)=>powers(bank,i*.4+.02,i*.4+.30).rms);near(bankSignal.every(v=>v>.0002),'Leeres Preset');
const files={'Welle-A-trocken.wav':comp[0].file,'Welle-B-komplett.wav':comp[3].file};
comp.forEach(v=>delete v.file);
return {sampleRate:sr,stereo:true,comparisons:comp,pulseHz:+bestHz.toFixed(2),glideWindowSeconds:.1,glideHz,releaseRMS,
factoryPatches:PS.presets.length,minBankRMS:Math.min(...bankSignal),files};

