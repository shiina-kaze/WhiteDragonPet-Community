// Render the vector master at 4× and write a Win32-compliant ICO (32-bit BGRA DIB for <=128px, PNG for 256px).
import {createCanvas,loadImage} from '@napi-rs/canvas';
import fs from 'node:fs';
const here=new URL('.',import.meta.url);
const svg=fs.readFileSync(new URL('AppIcon.svg',here),'utf8').replaceAll('="1024"','="4096"');
const image=await loadImage(Buffer.from(svg));
function renderCanvas(n){
  const surface=createCanvas(n,n),ctx=surface.getContext('2d');
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(image,0,0,n,n);
  return {surface,ctx};
}
function renderPng(n){
  return renderCanvas(n).surface.toBuffer('image/png');
}
function renderDib(n){
  const {ctx}=renderCanvas(n);
  const rgba=ctx.getImageData(0,0,n,n).data;
  const andStride=Math.ceil(n/32)*4;
  const xorSize=n*n*4,andSize=andStride*n;
  const buf=Buffer.alloc(40+xorSize+andSize);
  buf.writeUInt32LE(40,0);
  buf.writeInt32LE(n,4);
  buf.writeInt32LE(n*2,8);
  buf.writeUInt16LE(1,12);
  buf.writeUInt16LE(32,14);
  buf.writeUInt32LE(0,16);
  buf.writeUInt32LE(xorSize+andSize,20);
  let xorOff=40;
  for(let y=n-1;y>=0;y--){
    for(let x=0;x<n;x++){
      const s=(y*n+x)*4;
      buf[xorOff++]=rgba[s+2];
      buf[xorOff++]=rgba[s+1];
      buf[xorOff++]=rgba[s];
      buf[xorOff++]=rgba[s+3];
    }
  }
  const andBase=40+xorSize;
  for(let y=n-1;y>=0;y--){
    const rowOff=andBase+(n-1-y)*andStride;
    for(let x=0;x<n;x++){
      if(rgba[(y*n+x)*4+3]===0){
        buf[rowOff+(x>>3)]|=0x80>>(x&7);
      }
    }
  }
  return buf;
}
fs.writeFileSync(new URL('AppIcon.png',here),renderPng(1024));
const sizes=[16,24,32,48,64,128,256],header=Buffer.alloc(6+16*sizes.length);
header.writeUInt16LE(1,2);
header.writeUInt16LE(sizes.length,4);
let offset=header.length;
const frames=sizes.map((n,i)=>{
  const frame=n>=256?renderPng(n):renderDib(n),p=6+i*16;
  header[p]=header[p+1]=n%256;
  header.writeUInt16LE(1,p+4);
  header.writeUInt16LE(32,p+6);
  header.writeUInt32LE(frame.length,p+8);
  header.writeUInt32LE(offset,p+12);
  offset+=frame.length;
  return frame;
});
fs.writeFileSync(new URL('../开发源码/petstudio.ico',here),Buffer.concat([header,...frames]));
