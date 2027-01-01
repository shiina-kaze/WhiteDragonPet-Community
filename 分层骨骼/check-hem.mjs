import fs from 'node:fs';
// Replay the native motion capture clock. Sample the actual painted alpha edge,
// then interpolate the deformed triangle containing each sample, just like WebGL.
import assert from 'node:assert/strict';
import path from 'node:path';
import {studioRequire,studio,here,read} from './paths.mjs';
import {measureHems} from './trousers.mjs';
const {PNG}=studioRequire('pngjs');
const {outputFiles}=await studioRequire('esbuild').build({entryPoints:[path.join(here,'motion.mjs')],bundle:true,
  platform:'node',format:'esm',alias:{studio},write:false});
const {Player}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const [traceFile,model]=process.argv.slice(2);
const trace=read(traceFile);
const rig=read(path.join(model,'rig.json'));
const p=new Player(read(path.join(model,'skeleton.json')),rig.modelName,false,path.basename(model)==='claude'&&rig.version.startsWith('2.'));
const {meshCols:w,meshRows:h,bounds:b,src}=rig.parts.find(x=>x.id==='shorts');
const img=PNG.sync.read(fs.readFileSync(path.join(model,src)));
const fit=measureHems(img,b);
assert.ok(fit,'missing central inseam');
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
const probes=fit.panels.map(measure),report={walk:[],run:[]};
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
  console.log(mode,errors.length,'hem samples. Mean / max deviation from perpendicular (degrees):',
    (errors.reduce((a,b)=>a+b)/errors.length).toFixed(2),Math.max(...errors).toFixed(2));
  assert.ok(Math.max(...errors)<3,mode+' hem is no longer aligned with the thigh')
}
