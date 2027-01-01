import fs from 'node:fs';
import path from 'node:path';
import {studio,studioRequire,canvasRequire,app,here} from './paths.mjs';
const {build}=studioRequire('esbuild');
// Pre-crop the painted desk accessories once. Their local +Y follows each
// wrist, with the sleeve extending back from the wrist towards the elbow.
const {createCanvas,loadImage}=canvasRequire('@napi-rs/canvas');
const art=async file=>loadImage(path.join(here,'伙伴原画',file+'.png'));
const hands=await art('listen-hands'),sleeves=await art('seated-sleeves');
function crop(img,w,h,x,y,angle,scale){
  const surface=createCanvas(w*2,h*2),c=surface.getContext('2d');
  c.scale(2,2);c.translate(w/2,20);c.rotate(angle);c.scale(scale,scale);
  c.drawImage(img,-x,-y);
  return surface.toDataURL()
}
// Use the lower half of the approved jacket, registering the cuff at the
// wrist. The shoulder stripe belongs to the upper arm, behind the elbow.
function radioSleeve(img){
  const surface=createCanvas(312,492),c=surface.getContext('2d');
  c.scale(2,2);
  c.beginPath();c.roundRect(0,0,156,240,[0,0,73,73]);c.clip();
  c.translate(78,20);c.rotate(Math.PI-.06);c.scale(.59,.53);
  c.drawImage(img,-283,-1233);
  return surface.toDataURL()
}
const seatedArt={
  R:crop(hands,96,104,538,521,Math.PI,.186),
  L:crop(hands,80,124,1792,417,-Math.PI/2,.185),
  sleeves:{
    dragon:crop(sleeves,156,246,331,61,0,.282),
    gemini:crop(sleeves,156,246,887,61,0,.282),
    deepseek:crop(sleeves,156,246,1442,61,0,.282),
    claude:radioSleeve(await art('radioparts'))
  }
};
const res=path.join(app,'Contents/Resources');
fs.mkdirSync(res,{recursive:true});
await build({entryPoints:[path.join(here,'stage.mjs')],alias:{studio},bundle:true,platform:'browser',target:'safari17',
    outfile:path.join(res,'player.js'),format:'iife',banner:{js:'try {'},
    footer:{js:'} catch (e) { if (!window.webkit?.messageHandlers?.dragon) throw e; window.webkit.messageHandlers.dragon.postMessage({error:String(e)+" "+e.stack}); }'},define:{SEATED_ART:JSON.stringify(seatedArt),ROOM_ART:"window.payload.art",DRAGON_RIG:"window.payload.rig",DRAGON_SKIN:"window.payload.skin"}});
fs.copyFileSync(path.join(studio,'LICENSE'),path.join(res,'LangCore-LICENSE.txt'));
fs.writeFileSync(path.join(res,'index.html'),'<!doctype html><html lang="zh"><meta charset="utf-8"><title>桌伴小屋</title><style>*{margin:0;overflow:hidden}canvas{position:absolute;inset:0;width:100%;height:100%}</style><canvas id="stage"></canvas><canvas id="joints"></canvas><script>window.addEventListener("error",e=>window.webkit?.messageHandlers.dragon.postMessage({error:e.message+" line "+e.lineno}));</script><script src="player.js"></script></html>');
