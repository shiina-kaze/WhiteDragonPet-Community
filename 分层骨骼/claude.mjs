// Claude · original registration and layer masks. All visible art comes from
// the ImageGen masters. The host's 42 names and hierarchy remain unchanged.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {here,repo,studio,studioRequire,canvasRequire,out,read,json} from './paths.mjs';
import {sprite,keyHand} from './key-hand.mjs';
const {createCanvas,Path2D}=canvasRequire('@napi-rs/canvas');
const {PNG}=studioRequire('pngjs');
const {createAtomicPackWriter}=await import(pathToFileURL(path.join(studio,'scripts/rigkit/index.mjs')));
const {outputFiles}=await studioRequire('esbuild').build({entryPoints:[path.join(studio,'src/export/psdWriter.ts')],bundle:true,format:'esm',write:false});
const {writePsd}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const card=read(path.join(here,'cast/claude.json'));
const assets=path.join(repo,'skills/layered-pet-rig/assets');
const {layers:spec,bones,canvas:[W,H]}=read(path.join(assets,'dragon.json'));
const bindings=Object.fromEntries(spec.map(({id,bone,blend})=>[id,{bone,blend}]));
const dir=path.join(out,'伙伴',card.id), writer=createAtomicPackWriter(dir,card.id,W,H);
const avatar=new PNG({width:W,height:H}),masks=new Map(),layers=[];
const [idle,wave,sleeve,profile]=await Promise.all(['claude','claude-wave','claude-sleeve','claude-walk'].map(sprite));
const source=createCanvas(Math.max(idle.width,wave.width),Math.max(idle.height,wave.height)),c=source.getContext('2d');
const pane=createCanvas(W,H),ctx=pane.getContext('2d');
function clip(context,d,fn){context.save();context.clip(new Path2D(d));fn();context.restore()}
function take(d,image=idle){clip(c,d,()=>c.drawImage(image,0,0))}
function patch(d,from,to){clip(c,d,()=>c.drawImage(idle,...from,...to))}
function point(name,x,y){bones[name]=[bones[name][0],+(dx+x*sx).toFixed(2),+(dy+y*sy).toFixed(2)]}
function arm(side,ax,ay,wx,wy){
  point('shoulder'+side,ax,ay);point('wrist'+side,wx,wy);
  point('elbow'+side,ax+.546*(wx-ax),ay+.546*(wy-ay));
  const [,x,y]=bones['shoulder'+side],[,a,b]=bones['wrist'+side];
  const [,e,f]=bones['elbow'+side],len=Math.hypot(a-x,b-y);
  const u=(a-x)/len,v=(b-y)/len,h=e*u+f*v;
  bindings['arm_'+side+'_sleeve'].blend={axis:[u,v],joints:[['elbow'+side,h-78,h+78]]};
  bindings['wing_'+side]={bone:'shoulder'+side};
}
// Register the chin above the raised collar and the soles on the old floor.
const sx=.858,sy=.858,dx=79,dy=87,headScale=1.006,hx=3,hy=10;
if(idle.width!==1047||idle.height!==1502)throw Error('Incorrect Claude master');
function facePoint(name,x,y){bones[name]=[bones[name][0],+(hx+x*headScale).toFixed(2),+(hy+y*headScale).toFixed(2)]}
facePoint('head',520,478);facePoint('jaw',520,438);facePoint('gaze',520,367);
facePoint('eyeR',446,367);facePoint('eyeL',594,367);
facePoint('curl',501,173);point('neck',522,510);
arm('R',414,590,296,871);arm('L',625,590,743,871);
for(const side of ['R','L']){
  const r=side==='R';
  point('thigh'+side,r?436:590,1016);
  point('knee'+side,r?412:617,1147);
  point('shoe'+side,r?399:626,1304);
  point('cord'+side,r?500:676,r?800:787);
  point('bead'+side,r?494:691,r?845:836);
  bindings['leg_'+side+'_upper'].blend={axis:[0,1],joints:[['knee'+side,1021,1119]]};
  bindings['leg_'+side+'_sock'].blend={axis:[0,-1],joints:[['thigh'+side,-1119,-1021]]};
}
point('tail1',586,797);point('tail2',587,835);point('tail3',650,859);point('charm',522,632);
// The plate, feet and clasp move as one on a soft strap. The D-rings
// stay attached to the chest; the sway eases in below their hinges.
const bag={bone:'tail1',blend:{axis:[0,-1],joints:[['hips',-967,-595]]}};
bindings.tail_root={bone:'chest'};bindings.tail=bag;
bindings.hair_curl={bone:'curl',blend:{axis:[0,-1],joints:[['head',-452,-274]]}};
bindings.pendant={bone:'chest'};
for(const side of ['R','L']){
  bindings['lace_'+side]=bag;
  bindings['bead_'+side]=bag
}
function before(id,anchor){
  const [p]=spec.splice(spec.findIndex(p=>p.id===id),1);
  spec.splice(spec.findIndex(p=>p.id===anchor),0,p)
}
for(const id of ['pendant','tail_root','tail','lace_R','lace_L','bead_R','bead_L'])before(id,'neck');
const fringe='M430 206 Q445 256 493 280 L531 327 Q541 364 557 368 Q540 369 520 359 Q506 370 490 371 Q502 364 506 349 Q451 319 430 206Z';
const head='M85 0 H944 V453 L702 469 L665 497 L608 502 L568 484 L551 483 Q521 492 489 482 L455 488 L438 512 L328 485 L146 475Z';
const eyes=[
  {bed:'M384 352 L392 337 L409 333 L416 329 Q466 325 484 355 L478 388 Q467 400 431 398 Q393 389 384 352Z',
  white:'M400 358 Q433 324 471 353 Q488 380 463 393 Q435 403 407 382 Q398 373 400 358Z',
  iris:'M413 361 Q416 336 446 337 Q481 339 474 382 Q466 400 436 397 Q414 393 413 361Z',
  lash:'M384 351 L395 342 L390 338 L408 339 L404 333 L417 335 L411 330 Q466 327 484 357 L476 354 L482 364 Q459 333 405 354 Q394 358 407 382 L389 365Z',
  rim:'M416 390 Q441 399 462 393 L451 399 L428 398Z',rect:[376,324,116,82]},
  {bed:'M557 355 Q574 330 602 331 L635 331 L650 338 L653 350 L644 377 Q630 401 592 398 Q551 396 561 362Z',
  white:'M563 354 Q604 327 640 354 Q638 391 606 395 Q549 403 563 354Z',
  iris:'M564 366 Q568 337 594 338 Q630 338 623 375 Q621 402 579 396 Q562 390 564 366Z',
  lash:'M556 357 Q580 328 611 332 L630 329 L624 335 L646 333 L641 338 L655 350 L648 365 L632 381 L639 356 Q595 331 558 364 L561 354Z',
  rim:'M582 394 Q606 397 623 391 L613 398 H594Z',rect:[550,325,111,82]}
];
const lip='M484 430 Q516 440 557 429 L556 440 Q524 448 484 441Z';
function face(){
  take(head);
  // The two closed-eye sources give a clean patch of cheek immediately
  // below each lash. Keep the original fringe intact beneath its moving tip.
  for(const [i,eye] of eyes.entries())clip(c,eye.bed,()=>{
    const x=i?552:381;
    c.drawImage(wave,x+23,391,53,10,x,327,110,76)
  });
  patch(lip,[500,446,35,13],[479,428,84,20])
}
function eye(r,kind){
  const e=eyes[r?0:1];
  if(kind==='white'){
    patch(e.white,r?[409,358,6,14]:[626,357,6,14],e.rect);
    clip(c,e.white,()=>{
      c.clip(new Path2D('M0 0 H1047 V1502 H0 Z '+e.iris),'evenodd');
      c.drawImage(idle,0,0)
    });take(e.rim)
  }else if(kind==='closed')shut(r);
  else take(e[kind])
}
function neck(){
  patch('M489 445 H555 V505 L523 522 L490 505Z',[492,489,62,14],[488,444,69,80]);
  take('M490 488 Q522 491 554 488 L555 504 L524 525 L490 504Z')
}
function torso(){
  patch('M461 785 L637 778 L661 822 L433 821Z',[465,780,16,22],[425,739,243,110]);
  take('M375 556 L430 527 L455 500 L489 483 L488 501 L524 522 L556 505 L555 484 L581 491 L610 528 L662 555 L643 647 L663 743 L662 771 L671 783 L539 800 L486 797 L485 821 L439 821 L420 869 L350 840 L375 752 L392 697 L384 692 L393 642Z');
  patch('M498 629 H554 V645 H497Z',[506,609,38,14],[494,626,64,22])
}
function shorts(){
  patch('M400 811 L650 789 L670 918 L580 949 L372 925Z',[510,963,115,38],[349,770,367,202]);
  patch('M395 842 L642 811 L680 940 L412 940Z',[430,946,185,62],[383,817,316,144]);
  take('M379 851 L422 868 L439 817 L493 821 L493 826 L453 824 L443 845 L444 876 L488 895 L512 906 L512 931 L676 919 L691 979 L710 1011 L724 1046 Q695 1066 664 1068 Q591 1092 519 1077 L514 1012 L509 1078 Q430 1091 357 1064 L301 1048 L310 1016 L311 992 Z')
}
function hand(r){
  if(r){
    patch('M274 842 L332 853 L325 923 L261 909Z',[271,898,47,22],[257,830,85,109]);
    take('M272 868 Q299 859 326 884 L333 913 L319 976 L302 1004 L232 967Z')
  }else{
    patch('M708 858 L767 840 L783 910 L718 919Z',[730,898,43,20],[699,830,89,104]);
    take('M724 882 Q749 860 775 869 L811 927 L791 1017 L734 1008 L717 956 L715 905Z')
  }
}
function leg(r,upper){
  if(upper){
    patch(r?'M378 1010 L481 1012 L458 1165 Q412 1202 360 1162 Z':'M551 1010 L652 1013 L670 1165 Q630 1202 572 1165Z',
      r?[376,1085,75,9]:[577,1085,80,10],r?[355,1005,125,188]:[547,1005,125,188]);
    take(r?'M370 1073 Q411 1084 469 1082 L462 1147 Q410 1170 358 1144Z':
      'M561 1082 Q610 1082 660 1073 L673 1145 Q628 1173 570 1147Z');
  }else{
    patch(r?'M354 1208 L450 1208 L439 1299 L355 1299Z':'M580 1208 L676 1208 L678 1299 L589 1299Z',
      r?[358,1217,84,11]:[586,1216,89,10],r?[348,1204,108,100]:[576,1204,107,100]);
    take(r?'M332 1142 L358 1139 Q406 1169 461 1144 L478 1151 L456 1227 L339 1227Z':
      'M557 1146 Q618 1169 670 1140 L706 1152 L686 1227 L556 1227Z')
  }
}
function shoe(r,kind){
  if(!r&&(kind==='stride'||kind==='lining')){
    // Match the profile boot to the standing ankle, with the sock behind the tongue.
    c.translate(626,1304);c.scale(.82/sx,.82/sy);c.translate(-419,-1275);
    take(kind==='lining'?'M327 1224 L365 1211 L417 1235 L462 1236 L469 1211 L504 1211 L503 1289 L332 1284Z':
      'M195 1211 L348 1203 L369 1208 Q415 1211 427 1240 Q490 1241 487 1211 L516 1211 L513 1410 L499 1460 L392 1467 L201 1466Z',profile);
    return
  }
  if(kind==='lining'){
    take(r?'M299 1237 L352 1229 L432 1230 L479 1249 L444 1304 L337 1286Z':'M551 1250 L595 1235 L678 1229 L723 1240 L689 1293 L583 1294Z');
    return;
  }
  take(r?'M230 1239 L346 1220 L354 1229 Q421 1224 436 1247 L449 1240 L448 1229 L504 1245 L511 1493 L225 1493Z':
      'M529 1243 L579 1234 L581 1246 L599 1250 Q622 1223 694 1228 L793 1243 L807 1493 L523 1493Z')
}
function knit(side,cuff){
  const [,x,y]=bones['shoulder'+side],[,a,b]=bones['wrist'+side];
  ctx.save();
  ctx.translate(x,y);ctx.rotate(Math.atan2(x-a,b-y));
  ctx.scale((side==='R'?1:-1)*.213,Math.hypot(a-x,b-y)/(1880-320));
  ctx.translate(-382,-320);
  const seam=cuff?'M0 1758 L194 1700 Q373 1640 568 1693 L800 1758 V1990 H0Z':
    'M0 1760 L197 1715 Q380 1657 564 1710 L810 1759 V0 H0Z';
  clip(ctx,seam,()=>ctx.drawImage(sleeve,0,0));
  ctx.restore()
}
function shut(r){
  take(r?'M377 351 Q429 296 488 345 L487 395 Q410 413 389 385Z':
    'M553 354 Q577 307 650 333 L662 360 L643 398 L570 402 L550 395Z',wave)
}
function palm(){
  c.translate(296,870);c.rotate(Math.PI+.16);c.translate(-273,-577);
  take('M135 416 H284 L306 479 L352 489 L332 518 L303 554 L298 573 Q277 593 253 588 L245 575 L220 552 L140 523Z',wave)
}
function paint(id,piece,side,kind){
  const r=side==='R';
  switch(piece){
    case 'tail':return take(side?
      'M485 788 L493 779 L525 770 L541 771 L542 798 L493 819 L487 827Z M650 788 L662 747 L685 790 L682 810 Z':
      'M488 817 Q503 791 534 794 L658 784 Q681 784 686 819 L679 836 L696 861 L699 873 Q686 888 646 891 L514 908 Q487 906 489 879Z');
    case 'wing':return take(r?'M377 582 L398 641 L378 668 L354 643Z':'M660 582 L683 638 L658 668 L645 648Z');
    case 'leg':return leg(r,kind==='upper');
    case 'shoe':return shoe(r,kind);
    case 'hand':return side==='open'?palm():hand(r);
    case 'shorts':return shorts();
    case 'hoodie':return torso();
    case 'pendant':return take('M497 628 H555 V645 H497Z');
    case 'neck':return neck();
    case 'head':return face();
    case 'hair':return take(fringe);
    case 'eye':return eye(r,kind);
    case 'mouth':return side==='happy'?take('M485 421 Q515 414 555 423 L550 452 Q524 472 499 460Z',wave):take(lip);
    case 'lace':return take(r?'M516 902 L582 895 L582 919 L558 923 L556 903 L545 905 L544 927 L518 927Z':'M611 892 L673 885 L677 909 L648 913 L646 892 L637 892 L640 915 L613 918Z');
    case 'bead':return take(r?'M451 841 L473 851 L476 849 L453 834 Q473 814 500 837 Q518 859 493 877 Q441 895 451 841Z':
      'M673 821 Q695 796 713 810 L701 829 L716 818 Q737 833 708 858 Q678 869 669 843Z');
    default:throw Error(id)
  }
}
const names={head_hood:'杏色短发、墨青便帽与脸',hair_curl:'软刘海',neck:'衣领下的颈部',hoodie:'短背心、领带与斜挎带',
  shorts:'墨青褶裥工装短裤',tail_root:'小方蟹背带扣',tail:'小方蟹横挎包',pendant:'黄铜领带夹',mouth_happy:'开口笑',mouth_line:'浅笑'};
for(const side of ['R','L']){
  const label=side==='R'?'右':'左';
  names['wing_'+side]=label+'肩 · 里层';
  names['lace_'+side]=label+'侧短脚';
  names['bead_'+side]=label+'侧钳扣';
  names['eye_'+side+'_closed']=label+'眼 · 闭眼'
}
// Keep the raw material in the shared canvas only while splitting layers.
// Register the true footprint and the same pivot in the PSD, rig and ZIP.
for(const {id,group,grid:[meshCols,meshRows],clipBy,opacity=1,name} of spec){
  const [piece,side,kind]=id.split('_');
  ctx.clearRect(0,0,W,H);
  if(piece==='arm'||piece==='cuff')knit(side,piece==='cuff');
  else if(kind==='keys')keyHand(ctx,side,bones);
  else{
    c.clearRect(0,0,source.width,source.height);c.save();
    paint(id,piece,side,kind);c.restore();
    ctx.imageSmoothingQuality='high';
    if(["head","hair","eye","mouth"].includes(piece))ctx.drawImage(source,hx,hy,source.width*headScale,source.height*headScale);
    else ctx.drawImage(source,dx,dy,source.width*sx,source.height*sy)
  }
  const png=new PNG({width:W,height:H});
  png.data=Buffer.from(ctx.getImageData(0,0,W,H).data.buffer);
  writer.registerPart({id,name:id,nameZh:names[id]||name,group,png,
    pivotPx:bones[bindings[id].bone].slice(1),meshCols,meshRows,clipBy,opacity,includeInSanity:false});
  if(id.endsWith('_white'))masks.set(id,png.data);
  if(!opacity)continue;
  const dst=avatar.data,mask=masks.get(clipBy),src=png.data;
  for(let a=3;a<dst.length;a+=4){
    if(!src[a])continue;
    const sa=src[a]/255*(mask?mask[a]/255:1),da=dst[a]/255*(1-sa),alpha=sa+da;
    if(!sa)continue;
    for(let n=a-3;n<a;n++)dst[n]=Math.round((src[n]*sa+dst[n]*da)/alpha);
    dst[a]=Math.round(alpha*255)
  }
}
writer.writeAvatar(avatar);
const [headPivot,neckPivot,eyeLCenter,eyeRCenter,mouthCenter]=['head','neck','eyeL','eyeR','jaw'].map(id=>bones[id].slice(1));
const rig=writer.commit({modelName:card.rigProfile,headPivot,neckPivot,eyeLCenter,eyeRCenter,mouthCenter,version:card.version});
for(const p of rig.parts){
  p.src='parts/'+p.id+'.png';
  const {x,y,w,h}=p.bounds;
  if(x<1||y<1||x+w>=W||y+h>=H)throw Error('Clipped '+p.id+' '+JSON.stringify(p.bounds));
  const tex=PNG.sync.read(fs.readFileSync(path.join(dir,p.src)));
  if(w<=4||h<=4||tex.width!==w||tex.height!==h)throw Error('Invalid layer '+p.id);
  layers.push({name:p.id+' · '+p.nameZh,left:x,top:y,width:w,height:h,rgba:tex.data,opacity:1,visible:!!p.opacity});
}
json(path.join(dir,'rig.json'),rig);json(path.join(dir,'skeleton.json'),{schema:1,bones,bindings});
json(path.join(dir,'manifest.json'),card);
fs.copyFileSync(path.join(here,'room/harbor.png'),path.join(dir,'room.png'));
fs.copyFileSync(path.join(here,'room/props.png'),path.join(dir,'props.png'));
const rgba=new Uint8ClampedArray(avatar.data);
for(let i=0;i<rgba.length;i+=4)for(let j=0;j<3;j++)rgba[i+j]=255-(255-rgba[i+j])*rgba[i+3]/255;
const psd=Buffer.from(writePsd({width:W,height:H,layers,composite:rgba}));
if(psd.readInt16BE(42)!==-layers.length)throw Error('Layer count');
let at=44;
for(const p of rig.parts){
  if(psd.toString('ascii',at+42,at+50)!=='8BIMnorm')throw Error('Bad PSD record '+p.id);
  if(p.clipBy)psd[at+51]=1;
  at+=58+psd.readUInt32BE(at+54);
}
fs.writeFileSync(path.join(out,'伙伴',card.name+'.psd'),psd);
console.log(card.name,layers.length,'layers',Object.keys(bones).length,'bones');
const packagePath=path.join(out,card.name+'.zip');
execFileSync(process.env.PYTHON||(process.platform==='win32'?'python':'python3'),['-B','-c',`
from pathlib import Path
import sys,tempfile,shutil
sys.path.insert(0,sys.argv[1])
import pet
with tempfile.TemporaryDirectory(dir=Path(sys.argv[3]).parent) as tmp:
    result=Path(tmp)/"pack.zip"
    src=Path(sys.argv[2])
    folder=Path(tmp)/"model"
    pet.materialize(src,folder,pet.read(src/"manifest.json"),pet.layers_from(src))
    pet.export(folder,result)
    shutil.copyfile(result,sys.argv[3])
`,path.join(repo,'skills/layered-pet-rig/scripts'),dir,packagePath],{stdio:'inherit'});
