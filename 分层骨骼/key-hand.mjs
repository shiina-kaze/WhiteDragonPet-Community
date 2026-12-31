// The dorsal hand is registered at the wrist. Mirroring keeps both thumbs inside.
import {canvasRequire,here,studioRequire} from './paths.mjs';
import fs from 'node:fs';
import path from 'node:path';
const {PNG}=studioRequire('pngjs'),{loadImage}=canvasRequire('@napi-rs/canvas');
export async function sprite(file) {
  const data=PNG.sync.read(fs.readFileSync(path.join(here,'伙伴原画',file+'.png')));
  for(let a=3;a<data.data.length;a+=4)if(data.data[a]<26)data.data[a]=0;
  return loadImage(PNG.sync.write(data))
}
const keys=await sprite('key-hand');
export function keyHand(ctx,side,bones) {
  const [,x,y]=bones['wrist'+side];
  ctx.save();ctx.translate(x,y);ctx.scale(side==='R'?.117:-.117,.117);
  ctx.drawImage(keys,-748,-310);
  ctx.restore()
}
