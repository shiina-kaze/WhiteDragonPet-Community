import fs from 'node:fs';
// Replay the native motion capture clock. Sample the actual painted alpha edge,
// then interpolate the deformed triangle containing each sample, just like WebGL.
import assert from 'node:assert/strict';
import path from 'node:path';
import {PNG} from 'pngjs';
import {Player} from 'runner/motion.mjs';
import {hemProbe} from 'runner/hem-probe.mjs';
const [traceFile,model,id,profile,output]=process.argv.slice(2);
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const trace=read(traceFile),rig=read(path.join(model,'rig.json'));
const p=new Player(read(path.join(model,'skeleton.json')),profile,id==='claude'&&rig.version==='1.0.1',id==='claude'&&rig.version.startsWith('2.'));
const {src}=rig.parts.find(x=>x.id==='shorts');
const img=PNG.sync.read(fs.readFileSync(path.join(model,src)));
const probes=hemProbe(p,rig,img),report={walk:{},run:{}};
p.choose('idle');
for(const [i,step] of trace.entries()){
  if(i)for(let j=0;j<3;j++)p.step(1/90);
  if(!i||step.mode!==trace[i-1].mode||step.right!==trace[i-1].right){
    p.nextRight=step.right;p.choose(step.mode)
  }
  if(p.move<.76)continue;
  const group=report[p.run>.5?'run':'walk'];
  for(const probe of probes){
    const {degrees:error,excursion,side}=probe(step.states.at(-1));
    assert.ok(Number.isFinite(error),'invalid hem projection');
    const result=group[side]??={samples:0,peakDegrees:0,worstFrame:i};
    result.samples++;
    if(p.looseShorts){
      result.reference='pelvis';
      result.peakTravelRatio=Math.max(result.peakTravelRatio??0,excursion);
      assert.ok(error<10 && excursion<.08,side+' · 第 '+i+' 帧，宽松短裤随大腿摆动过大，需复查外侧与中缝')
    }
    if(error>result.peakDegrees){result.peakDegrees=error;result.worstFrame=i}
  }
}
fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
