// Contact sheets of actual WKWebView frames and SwiftUI window snapshots from --self-test.
import fs from 'node:fs';
import path from 'node:path';
import {canvasRequire,out} from './paths.mjs';
const {createCanvas,loadImage}=canvasRequire('@napi-rs/canvas');
function sheet(w,h){
  const surface=createCanvas(w,h),c=surface.getContext('2d');
  const g=c.createLinearGradient(0,0,w/2,h);
  g.addColorStop(0,'#faf4e9');g.addColorStop(.67,'#eae3ef');g.addColorStop(1,'#d8d3e6');
  c.fillStyle=g;c.fillRect(0,0,w,h);
  return {
    async put(name,x,bottom,width){
      const img=await loadImage(path.join(out,'交互自检',name+'.png')),height=img.height*width/img.width;
      c.drawImage(img,x-width/2,bottom-height,width,height)
    },
    save(name){fs.writeFileSync(path.join(out,name+'.png'),surface.toBuffer('image/png'))}
  }
}
const solo=sheet(1312,872);
await solo.put('办公桌',338,854,628);
await solo.put('单人·音乐小窗',338,236,512);
await solo.put('听歌',974,854,628);
await solo.put('单人·任务小窗',974,234,512);
solo.save('一人兼顾两项');
const team=sheet(1730,806);
await team.put('办公桌',344,794,636);
await team.put('小基米·听音室',994,794,636);
await team.put('小肥鱼·挥手',1510,823,670);
for(const [name,x] of [['小白龙',344],['小基米',994],['小肥鱼',1510]]){
  const img=await loadImage(path.join(out,'交互自检',name+'·接话.png'));
  await team.put(name+'·接话',x,name==='小肥鱼'?257:166,Math.min(img.width,419))
}
team.save('三人分工');
const rooms=sheet(1740,1160);
for(const [column,listen,work] of [[0,'听歌','办公桌'],[1,'小基米·听音室','小基米·办公桌'],[2,'小肥鱼·听音室','小肥鱼·办公桌']]){
  await rooms.put(listen,290+column*580,579,560);
  await rooms.put(work,290+column*580,1149,560)
}
rooms.save('三人专属房间');
