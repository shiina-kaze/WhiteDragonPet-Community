// Render the vector master at 4× and embed lossless PNG frames in the Windows icon.
import {createCanvas,loadImage} from '@napi-rs/canvas';
import fs from 'node:fs';
const here=new URL('.',import.meta.url);
const svg=fs.readFileSync(new URL('AppIcon.svg',here),'utf8').replaceAll('="1024"','="4096"');
const image=await loadImage(Buffer.from(svg));
function render(n){
  const surface=createCanvas(n,n),ctx=surface.getContext('2d');
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(image,0,0,n,n);
  return surface.toBuffer('image/png');
}
fs.writeFileSync(new URL('AppIcon.png',here),render(1024));
const sizes=[16,24,32,48,64,128,256],header=Buffer.alloc(6+16*sizes.length);
header.writeUInt16LE(1,2);
header.writeUInt16LE(sizes.length,4);
let offset=header.length;
const frames=sizes.map((n,i)=>{
  const frame=render(n),p=6+i*16;
  header[p]=header[p+1]=n%256;
  header.writeUInt16LE(1,p+4);
  header.writeUInt16LE(32,p+6);
  header.writeUInt32LE(frame.length,p+8);
  header.writeUInt32LE(offset,p+12);
  offset+=frame.length;
  return frame;
});
fs.writeFileSync(new URL('../开发源码/petstudio.ico',here),Buffer.concat([header,...frames]));
