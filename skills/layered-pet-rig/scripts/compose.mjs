// Export the measured artwork as actual registered layers. No flattening of expression states.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {PNG} from 'pngjs';
import {writePsd} from 'studio/src/export/psdWriter.ts';
const [model,dest]=process.argv.slice(2);
const {parts,canvasWidth:width,canvasHeight:height}=JSON.parse(fs.readFileSync(path.join(model,'rig.json'),'utf8'));
const avatar=new PNG({width,height}),dst=avatar.data,images=new Map(),layers=[];
for(const p of parts){
  const {x:left,y:top,w,h}=p.bounds;
  const img=PNG.sync.read(fs.readFileSync(path.join(model,p.src)));
  assert.equal(img.width,w);assert.equal(img.height,h);
  const rgba=img.data,mask=images.get(p.clipBy);
  images.set(p.id,{left,top,w,h,rgba});
  layers.push({name:p.id+' · '+p.nameZh,left,top,width:w,height:h,rgba,visible:p.opacity>0,opacity:p.opacity||1});
  if(!p.opacity)continue;
  if(p.clipBy)assert.equal(parts[p.zIndex-1].id,p.clipBy,'PSD clipping requires the mask below the iris');
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const a=4*(y*w+x)+3,b=4*((y+top)*width+x+left)+3;
    let alpha=rgba[a]/255*p.opacity;
    if(mask){
      const u=x+left-mask.left,v=y+top-mask.top;
      if(u<0||u>=mask.w||v<0||v>=mask.h)continue;
      alpha*=mask.rgba[4*(v*mask.w+u)+3]/255;
    }
    if(!alpha)continue;
    const below=dst[b]/255*(1-alpha),sum=alpha+below;
    for(let j=1;j<=3;j++)dst[b-j]=Math.round((rgba[a-j]*alpha+dst[b-j]*below)/sum);
    dst[b]=Math.round(sum*255);
  }
}
fs.writeFileSync(path.join(dest,'avatar.png'),PNG.sync.write(avatar),{flag:'wx'});
const composite=new Uint8ClampedArray(dst);
for(let i=0;i<dst.length;i+=4)for(let j=0;j<3;j++)composite[i+j]=255-(255-dst[i+j])*dst[i+3]/255;
const psd=Buffer.from(writePsd({width,height,layers,composite}));
assert.equal(psd.readInt16BE(42),-layers.length);
let at=44;
for(const p of parts){
  assert.equal(psd.toString('ascii',at+42,at+50),'8BIMnorm');
  if(p.clipBy)psd[at+51]=1;
  at+=58+psd.readUInt32BE(at+54);
}
fs.writeFileSync(path.join(dest,'layers.psd'),psd,{flag:'wx'});
