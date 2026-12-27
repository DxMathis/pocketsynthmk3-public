// DSP regression checks for all inserts, the portable sampler, vocoder, polyphony and panic.
const sr=44100,p=PS.presets[0];
function must(test,message){if(!test)throw Error(message)}
async function render(sec,sequence){const ctx=new OfflineAudioContext(2,Math.ceil(sec*sr),sr),eng=new PS.Engine(ctx);eng.setTempo(120,0);sequence(eng,ctx);return await ctx.startRendering()}
function stats(b,a=0,z=b.duration){
  const A=b.getChannelData(0),B=b.getChannelData(1);let sum=0,peak=0,n=0,side=0;
  for(let i=Math.round(a*sr);i<Math.min(b.length,Math.round(z*sr));i++){const l=A[i],r=B[i];must(isFinite(l)&&isFinite(r),'NaN oder Inf im Mix');sum+=l*l+r*r;side+=(l-r)*(l-r);peak=Math.max(peak,Math.abs(l),Math.abs(r));n++}
  return {rms:Math.sqrt(sum/(2*n)),side:Math.sqrt(side/n),peak};
}
function diff(a,b){let sum=0;for(let ch=0;ch<2;ch++)for(let i=0;i<a.length;i++){const d=a.getChannelData(ch)[i]-b.getChannelData(ch)[i];sum+=d*d}return Math.sqrt(sum/(2*a.length))}
const bare={...p,bassOn:false,filterOn:false,vibrato:0,detune:2,cutoff:520,filterDepth:0,drive:0,chorus:0,flanger:0,delay:0,reverb:0,tremolo:0,attack:.035,decay:.15,sustain:.73,release:.12};
function chord(eng,patch){eng.on('c',[60,64,67,71],null,patch,.85,.025);eng.off('c',.75)}
const dry=await render(1.7,e=>chord(e,bare)),effects={};
for(const [fx,val] of [['filterOn',true],['drive',.68],['chorus',.53],['flanger',.56],['delay',.58],['reverb',.53],['tremolo',.66]]){
  const y=await render(1.7,e=>chord(e,{...bare,[fx]:val}));const impact=diff(y,dry);must(impact>.0005,fx+' ohne Effekt '+impact);effects[fx]=impact;
}
const sampleContext=new OfflineAudioContext(1,sr,sr),fixture=sampleContext.createBuffer(1,sr,sr),x=fixture.getChannelData(0);
for(let i=0;i<sr;i++){const t=i/sr;x[i]=.6*Math.sin(2*Math.PI*240*t)*Math.sin(Math.PI*t)+.18*Math.sin(2*Math.PI*1650*t)*(.52+.48*Math.cos(2*Math.PI*7*t))}
const asset=PS.packSample(fixture,'Prüfton, selbst erzeugt');
const sampling={...bare,wave:'sine',mix2:0,mode:'sample',sample:asset,sampleStart:.12,sampleEnd:.72,sampleRoot:60,sampleFade:.01,attack:.006,sustain:1};
const round=JSON.parse(JSON.stringify(sampling));
const samplerOut=await render(1.3,e=>{e.on('s',[72],null,round,1,.05);e.off('s',1)});
const tonal=stats(samplerOut,.09,.31);must(tonal.rms>.01&&stats(samplerOut,.36,.95).peak<.000005,'Sampling: Oktave, Trim oder Dauer');
const oneOut=await render(1.3,e=>e.drum(0,.8,.05,'Funk',round)),one=stats(oneOut,.10,.55);must(one.rms>.01&&stats(oneOut,.68,.99).peak<.000005,'Sampler-One-Shot');
const voc={...bare,mode:'vocoder',sample:asset,vocoderSource:'sample'};
const voice=await render(1.6,e=>chord(e,voc)),vocRMS=stats(voice).rms;
const modSilent=await render(1.6,e=>chord(e,{...voc,sample:null}));must(vocRMS>.001 && stats(modSilent).peak<.000001,'Vocoder-Trägersteuerung');
const allKits={};for(const kit of PS.kits){const beat=await render(2.6,e=>{for(let i=0;i<8;i++)e.drum(i,.85,.05+i*.28,kit)});allKits[kit]=Array.from({length:8},(_,i)=>stats(beat,.05+i*.28,.14+i*.28).rms);must(allKits[kit].every(r=>r>.004),'Stumme Trommel: '+kit)}
const panicOut=await render(3,e=>{
  for(let i=0;i<7;i++)e.on('p'+i,[49+i,53+i,56+i,60+i],25+i,{...p,release:2.4},.82,.05+i*.04);
  e.update('p1',[56,59,63,66,70],32,.71);e.update('p1',[49,53,56],25,.87);
  e.param('p2','cutoff',1200,1.10);e.param('p3','bend',2,1.03);e.off('p2',1.25);
  e.on('p2',[74],null,PS.presets[2],.72,1.31);e.drum(0,.82,1.57,'House');
  e.panic(1.80);
});
const poly=stats(panicOut,.2,1.8),panicAfter=stats(panicOut,2.1,2.7).peak;
must(poly.rms>.08 && poly.peak<.951 && panicAfter<.000001,'Panic oder Pegel: '+poly.peak+' '+panicAfter);
const json=JSON.stringify({format:'PocketSynth Preset',version:1,preset:PS.presets[0]},null,2);
const files={'Welle.pspreset.json':btoa(unescape(encodeURIComponent(json)))};
return {sampleRate:sr,stereo:true,effectDifferenceRMS:effects,sampleBase64Chars:asset.data.length,transposedTrimmed:tonal,oneShot:one,
  vocoderRMS:vocRMS,vocoderSilentModulatorPeak:stats(modSilent).peak,kitVoiceRMS:allKits,polyphonicPeak:poly.peak,polyphonicRMS:poly.rms,panicAfter300ms:panicAfter,files};
