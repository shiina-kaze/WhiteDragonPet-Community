import fs from 'node:fs';
// Replay the native motion capture clock. Sample the actual painted alpha edge,
// then interpolate the deformed triangle containing each sample, just like WebGL.
import assert from 'node:assert/strict';
import path from 'node:path';
import {studioRequire,studio,here,read} from './paths.mjs';
import {hemProbe} from './hem-probe.mjs';
const {PNG}=studioRequire('pngjs');
const {outputFiles}=await studioRequire('esbuild').build({entryPoints:[path.join(here,'motion.mjs')],bundle:true,
  platform:'node',format:'esm',alias:{studio},write:false});
const {Player}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const [traceFile,model]=process.argv.slice(2);
const trace=read(traceFile);
const rig=read(path.join(model,'rig.json'));
const p=new Player(read(path.join(model,'skeleton.json')),rig.modelName,false,path.basename(model)==='claude'&&rig.version.startsWith('2.'));
const {src}=rig.parts.find(x=>x.id==='shorts');
const img=PNG.sync.read(fs.readFileSync(path.join(model,src)));
const probes=hemProbe(p,rig,img),report={walk:[],run:[]};
p.choose('idle');
for(let i=0;i<99;i++){
  if(i===15)p.choose('walk');
  if(i===64)p.choose('run');
  if(i)for(let j=0;j<3;j++)p.step(1/90);
  if(p.move<.76)continue;
  for(const probe of probes)report[i<64?'walk':'run'].push(probe(trace[i]));
}
for(const [mode,errors] of Object.entries(report)){
  assert.ok(errors.length>=50);
  const degrees=Math.max(...errors.map(r=>r.degrees));
  const travel=Math.max(...errors.map(r=>r.excursion??0));
  console.log(mode,errors.length,p.looseShorts?'hip-relative hem tilt / outer travel':'thigh-normal error',
    degrees.toFixed(2)+'°',p.looseShorts?(100*travel).toFixed(2)+'%':'');
  if(p.looseShorts){
    assert.ok(degrees<10 && travel<.08,mode+' loose shorts pulled by the leg')
  }else assert.ok(degrees<3,mode+' hem is no longer aligned with the thigh')
}
