import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {read,model,out,json} from './paths.mjs';
const frames=read(process.argv[2]);
const rig=read(path.join(model,'rig.json'));
const {bones,bindings}=read(path.join(model,'skeleton.json'));
assert.equal(frames.length,735);
for(const p of rig.parts){
  assert.ok(bones[bindings[p.id].bone],p.id);
  for(const [b] of bindings[p.id].blend?.joints||[])assert.ok(bones[b],b);
  assert.ok(fs.existsSync(path.join(model,p.src)),p.src);
}
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const span=(k,at)=>Math.max(...frames.map(f=>f.points[k][at]))-Math.min(...frames.map(f=>f.points[k][at]));
const metrics={};
// The app follows the walking character. During mid-stance, compare the sole to the
// floor by subtracting camera travel. Heel roll and toe-off rotate about another point.
function flatContact(f,side){
  const {phase,walk,run,stance}=f.gait;
  const local=(phase+(side==='R'?.5:0))%1;
  if(f.mode==='walk'||f.mode==='run'){
    return walk>.999 && Math.abs(Number(f.mode==='run')-run)<.001 && local>.082 && local<stance*.73;
  }
  return walk<.001 && Math.abs(f.points['shoe'+side][1]-1204)<.00001;
}
function sole(f,side){
  const [x,y]=f.points['toe'+side];
  return [x-f.gait.travel,y];
}
let previous=null;
for(const [i,f] of frames.entries()){
  const p=f.points;
  if(f.mode==='fly' && f.gait.walk>.05)assert.ok(p.shoeR[0]+90<p.shoeL[0],'Crossed ankles during takeoff at '+i);
  assert.ok(Math.abs(f.time-i/30)<.00001);
  assert.equal(f.layers,rig.parts.length);
  assert.equal(f.bones,Object.keys(bones).length);
  for(const [name,xy] of Object.entries(p))assert.ok(xy.every(Number.isFinite),name+' at '+i);
  const metric=metrics[f.mode]??={frames:0,maxEyeDistanceError:0,maxArmLengthError:0,plantedPairs:0,maxShoeDrift:0};
  metric.frames++;
  const lengthError=(a,b)=>Math.abs(distance(p[a],p[b])-distance(bones[a].slice(1),bones[b].slice(1)));
  metric.maxEyeDistanceError=Math.max(metric.maxEyeDistanceError,lengthError('eyeL','eyeR'));
  for(const side of ['L','R']){
    metric.maxArmLengthError=Math.max(metric.maxArmLengthError,lengthError('shoulder'+side,'elbow'+side),lengthError('elbow'+side,'wrist'+side));
    if(previous && f.mode===previous.mode && flatContact(f,side) && flatContact(previous,side)){
      metric.plantedPairs++;
      metric.maxShoeDrift=Math.max(metric.maxShoeDrift,distance(sole(f,side),sole(previous,side)));
    }
  }
  previous=f;
}
for(const mode of ['idle','wave','pat','walk','run','fly']){
  const m=metrics[mode];
  assert.ok(m.frames>30 && m.maxEyeDistanceError<.001 && m.maxArmLengthError<.001);
  if(mode==='walk'||mode==='run')assert.ok(m.plantedPairs>20);
  assert.ok(m.maxShoeDrift<.25,'Flat contact moved in '+mode+' by '+m.maxShoeDrift);
}
assert.ok(frames.some(f=>f.blink>.98));
assert.ok(span('tailTip',0)>100 && span('wristR',1)>200 && span('wingTipL',1)>300);
const result={frameCount:frames.length,unit:'rig pixels, 1122 x 1402',metrics,tailRangeX:span('tailTip',0),wristRangeY:span('wristR',1),wingRangeY:span('wingTipL',1)};
console.log(JSON.stringify(result,null,2));
json(path.join(out,'动作检查.json'),result);
