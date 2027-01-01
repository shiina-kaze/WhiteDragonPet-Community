import fs from 'node:fs';
// Replay the native motion capture clock. Sample the actual painted alpha edge,
// then interpolate the deformed triangle containing each sample, just like WebGL.
import assert from 'node:assert/strict';
import path from 'node:path';
import {PNG} from 'pngjs';
import {Player} from 'runner/motion.mjs';
import {measureHems} from 'runner/trousers.mjs';
const [traceFile,model,id,profile,output]=process.argv.slice(2);
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const trace=read(traceFile),rig=read(path.join(model,'rig.json'));
const p=new Player(read(path.join(model,'skeleton.json')),profile,id==='claude'&&rig.version==='1.0.1',id==='claude'&&rig.version.startsWith('2.'));
const {meshCols:w,meshRows:h,bounds:b,src}=rig.parts.find(x=>x.id==='shorts');
const img=PNG.sync.read(fs.readFileSync(path.join(model,src)));
const fit=measureHems(img,b);
assert.ok(fit,'实拍与源纹理的裤口分割不一致');
p.splitShorts=true;
function measure(hem){
  const {side,col,r}=hem,id='shorts_'+side;
  const leg=rig.parts.find(x=>x.id==='leg_'+side+'_upper').bounds;
  hem.center=leg.x+leg.w/2;
  p.bindings[id]=p.bindings.shorts;
  const pos=[];
  for(let j=0;j<=h;j++)for(let i=0;i<=w;i++)pos.push(b.x+i*b.w/w,b.y+j*b.h/h);
  const dst=new Float32Array(pos.length);
  const part={meta:{id,hem},basePositions:new Float32Array(pos),deformedPositions:dst};
  function point(x){
    const col=x-b.x;
    let row=b.h-1;
    while(row>=0&&img.data[(row*img.width+col)*4+3]<130)row--;
    assert.ok(row>0);
    const u=(col+.5)*w/b.w,v=(row+.5)*h/b.h;
    const i=Math.floor(u),j=Math.floor(v),a=u-i,d=v-j;
    return [0,1].map(k=>{
      const tl=(j*(w+1)+i)*2+k,bl=tl+2*(w+1);
      return a+d<1?dst[tl]*(1-a-d)+dst[tl+2]*a+dst[bl]*d:
        dst[bl+2]*(a+d-1)+dst[bl]*(1-a)+dst[tl+2]*(1-d)
    })
  }
  return (frame)=>{
    p.skin(part);
    assert.ok(part.liveOpacity);
    const [x0,y0]=point(b.x+col-r),[x1,y1]=point(b.x+col+r);
    const [hx,hy]=frame.points['thigh'+side],[kx,ky]=frame.points['knee'+side];
    assert.ok(Math.hypot(hx-p.points['thigh'+side][0],hy-p.points['thigh'+side][1])<.01,'capture and replay differ');
    const dx=x1-x0,dy=y1-y0;
    return Math.asin(Math.abs(dx*(kx-hx)+dy*(ky-hy))/(Math.hypot(dx,dy)*Math.hypot(kx-hx,ky-hy)))*180/Math.PI
  }
}
const probes=fit.panels.map(measure),report={walk:{},run:{}};
p.choose('idle');
for(const [i,step] of trace.entries()){
  if(i)for(let j=0;j<3;j++)p.step(1/90);
  if(!i||step.mode!==trace[i-1].mode||step.right!==trace[i-1].right){
    p.nextRight=step.right;p.choose(step.mode)
  }
  if(p.move<.76)continue;
  const group=report[p.run>.5?'run':'walk'];
  for(const [n,probe] of probes.entries()){
    const error=probe(step.states.at(-1)),side=fit.panels[n].side;
    assert.ok(Number.isFinite(error),'invalid hem projection');
    const result=group[side]??={samples:0,peakDegrees:0,worstFrame:i};
    result.samples++;
    if(error>result.peakDegrees){result.peakDegrees=error;result.worstFrame=i}
  }
}
fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
