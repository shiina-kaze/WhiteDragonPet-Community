// 小克 · 山间电台. All cut paths and measurements are in the approved
// 1122 x 1402 portrait coordinates. No independent head resizing.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {here,repo,studio,studioRequire,canvasRequire,out,read,json} from './paths.mjs';
import {keyHand} from './key-hand.mjs';
const {createCanvas,Path2D,loadImage}=canvasRequire('@napi-rs/canvas');
const {PNG}=studioRequire('pngjs');
const {createAtomicPackWriter}=await import(pathToFileURL(path.join(studio,'scripts/rigkit/index.mjs')));
const {outputFiles}=await studioRequire('esbuild').build({entryPoints:[path.join(studio,'src/export/psdWriter.ts')],bundle:true,format:'esm',write:false});
const {writePsd}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const {layers:spec,bones,canvas:[W,H]}=read(path.join(repo,'skills/layered-pet-rig/assets/dragon.json'));
const bindings=Object.fromEntries(spec.map(({id,bone})=>[id,{bone}]));
const dir=path.join(out,'伙伴','claude'),writer=createAtomicPackWriter(dir,'claude',W,H);
const avatar=new PNG({width:W,height:H}),masks=new Map(),layers=[];
async function source(name){
  const bytes=fs.readFileSync(path.join(here,'伙伴原画',name+'.png'));
  if(name==='claude' && createHash('sha256').update(bytes).digest('hex')!=='f359353c394b151394ba63b0db61393d7e3247cf374d6d4767921f001b4ce652')throw Error('Use approved v01');
  const p=PNG.sync.read(bytes);
  for(let a=3;a<p.data.length;a+=4)if(p.data[a]<26)p.data[a]=0;
  return loadImage(PNG.sync.write(p))
}
const [original,expression,extras]=await Promise.all(['claude','radio-expression','radioparts'].map(source));
const pane=createCanvas(W,H),ctx=pane.getContext('2d');
const s=.94,dx=40,dy=29,px=x=>+(dx+x*s).toFixed(2),py=y=>+(dy+y*s).toFixed(2);
const pivot=(id,x,y)=>{bones[id]=[bones[id][0],px(x),py(y)]};
for(const [k,p] of Object.entries({
  hips:[515,870],chest:[516,786],neck:[516,483],head:[515,449],curl:[500,83],gaze:[514,340],jaw:[516,406],
  tail1:[637,871],tail2:[823,850],tail3:[902,676],charm:[517,594]
}))pivot(k,...p);
const split=(id,at)=>{const [p]=spec.splice(spec.findIndex(v=>v.id===id),1);spec.splice(spec.findIndex(v=>v.id===at),0,p)};
for(const id of ['lace_R','bead_R','lace_L','bead_L'])split(id,'head_hood');
split('pendant','neck');
const labels={head_hood:'深栗短发与面部',hair_curl:'头顶翘发',neck:'后颈与下巴投影',hoodie:'电台运动衫与立领',pendant:'调谐旋钮拉链',
 shorts:'双色滚边短裤',tail_root:'环尾 · 根部补片',tail:'环尾 · 毛束与尾尖',mouth_line:'抿嘴微笑',mouth_happy:'轻笑',hand_open:'右手 · 张掌'};
for(const side of ['R','L']){
  const r=side==='R',label=r?'右':'左';
  for(const [k,x,y] of [
    ['shoulder',r?395:636,547],['elbow',r?321:707,706],['wrist',r?299:724,858],
    ['wing',r?393:638,547],['fan',r?365:666,600],
    ['thigh',r?438:590,921],['knee',r?420:607,1065],['shoe',r?403:624,1255],
    ['cord',r?332:685,178],['bead',r?295:724,106],['eye',r?440:586,r?344:337]
  ])pivot(k+side,x,y);
  const [,x,y]=bones['shoulder'+side],[,wx,wy]=bones['wrist'+side],[,ex,ey]=bones['elbow'+side];
  const len=Math.hypot(wx-x,wy-y),u=(wx-x)/len,v=(wy-y)/len,h=ex*u+ey*v;
  bindings['arm_'+side+'_sleeve'].blend={axis:[u,v],joints:[['elbow'+side,h-76,h+73]]};
  bindings['wing_'+side]={bone:'shoulder'+side};
  bindings['leg_'+side+'_upper'].blend={axis:[0,1],joints:[['knee'+side,py(1015),py(1110)]]};
  bindings['leg_'+side+'_sock'].blend={axis:[0,-1],joints:[['thigh'+side,-py(1110),-py(1015)]]};
  bindings['lace_'+side]={bone:'head'};
  bindings['bead_'+side]={bone:'head'};
  for(const [stem,n] of [['wing_','肩 · 内衬'],['lace_','耳 · 乳白耳缘'],['bead_','耳 · 内绒'],['leg_@_upper','腿 · 膝部'],['leg_@_sock','腿 · 双线袜'],['shoe_@','脚 · 低帮鞋'],['shoe_@_lining','脚 · 鞋口'],['arm_@_sleeve','臂 · 运动袖管'],['cuff_','手 · 罗纹袖口'],['hand_@','手 · 放松']])
    labels[stem.includes('@')?stem.replace('@',side):stem+side]=label+n;
}
labels.shoe_L_stride='行进 · 左向鞋';
bindings.pendant={bone:'chest'};
bindings.hair_curl={bone:'curl',blend:{axis:[0,1],joints:[['head',py(43),py(85)]]}};
const tailSkin={bone:'tail1',blend:{axis:[.69,-.724],joints:[['tail2',-147,34],['tail3',63,184]]}};
bindings.tail=tailSkin; bindings.tail_root=tailSkin;
function clip(d,fn){ctx.save();ctx.clip(new Path2D(d));fn();ctx.restore()}
const take=(d,img=original)=>clip(d,()=>ctx.drawImage(img,0,0));
const patch=(d,src,dst,img=original)=>clip(d,()=>ctx.drawImage(img,...src,...dst));
const hood='M397 474 Q423 447 487 442 L487 472 Q486 478 476 483 Q514 507 559 483 Q545 479 546 470 L546 441 Q610 443 637 474 L605 493 Q644 507 645 531 L637 553 L646 610 L657 719 Q657 737 669 752 Q672 763 651 790 L650 822 Q519 837 377 822 L377 790 Q353 765 366 748 L378 727 L391 598 L400 547 L388 519 Q390 508 426 493 Z';
const ears=['M174 13 H425 V90 L346 173 L300 244 H175Z','M588 9 H861 V255 H705 L648 177 L590 112Z'];
const inners=['M257 199 Q244 87 300 90 Q353 97 370 154 L324 200Z','M645 162 Q687 78 745 99 Q777 130 739 204 L670 204Z'];
const curl='M459 49 Q473 35 481 19 L488 0 H613 V44 Q569 37 546 49 Q507 36 505 56 L496 69 L482 55Z';
const head='M186 228 L250 215 Q268 218 280 188 L309 122 L381 106 Q406 112 389 71 L367 14 L429 26 L443 55 Q463 51 483 52 Q512 55 537 48 L600 41 L620 82 L664 102 L730 146 L751 218 L837 206 V448 L638 451 L600 457 L550 449 Q525 457 515 456 L470 447 L401 453 L334 451 H174Z';
const faceEyes=[
 {bed:'M378 321 Q422 296 478 331 L474 354 Q467 369 442 369 Q403 369 393 348Z',
 white:'M388 331 Q425 306 469 334 Q477 363 448 368 Q402 375 388 331Z',
 iris:'M412 322 Q445 309 468 335 Q469 365 447 369 Q411 375 412 322Z',
 lash:'M362 321 L382 317 L380 312 L395 313 L394 306 Q447 305 476 331 L464 329 L470 337 Q428 303 391 332 Q394 352 409 363 L381 345Z M410 364 Q440 375 462 360 L454 369 L433 371Z',
 lid:'M377 343 Q431 352 471 345 L479 355 Q414 371 386 358Z',base:[395,333,8,10],rect:[377,310,105,65]},
 {bed:'M547 332 Q573 294 647 305 L638 323 Q629 354 604 362 Q570 366 560 349Z',
 white:'M557 326 Q589 296 635 318 Q621 372 573 361 Q552 355 557 326Z',
 iris:'M562 319 Q583 302 613 310 Q623 352 598 361 Q553 370 562 319Z',
 lash:'M546 329 Q579 294 631 299 L628 304 L647 302 L643 307 L660 305 L637 328 L619 350 Q632 333 632 317 Q593 299 556 328 L561 318Z M568 354 Q589 367 614 354 L598 365 L575 362Z',
 lid:'M547 344 Q601 351 647 337 L636 357 Q593 362 548 354Z',base:[619,321,6,12],rect:[545,296,108,74]}];
const lips='M480 401 H552 L548 412 L485 414Z';
function face(){
  take(head);
  for(const [n,e] of faceEyes.entries()){
    const x=n?544:366;
    patch(e.bed,[n?570:412,312,34,16],[x,297,116,81],expression);
  }
  patch(lips,[491,422,42,12],[478,395,78,24]);
}
function eye(r,kind){
  const e=faceEyes[r?0:1];
  if(kind==='closed')return take(e.lid,expression);
  if(kind==='white'){
    patch(e.white,e.base,e.rect);
    clip(e.white,()=>{ctx.clip(new Path2D('M0 0 H1122 V1402 H0Z '+e.iris),'evenodd');ctx.drawImage(original,0,0)});
    return
  }
  take(e[kind])
}
function sleeve(r,band){
  const line=r?'M266 811 Q296 788 343 810':'M680 812 Q726 788 759 810';
  if(band){
    take(line+(r?' L334 875 Q300 842 268 875 L254 860Z':' L763 867 L750 875 Q723 842 693 875 L681 870Z'));
    return
  }
  // Reconstruct the inner side of the full sleeve behind the garment.
  ctx.save();
  ctx.clip(new Path2D(r?'M392 548 L403 551 L394 616 Q379 693 372 731 L352 753 L326 672Z':
    'M641 548 L629 551 L639 616 Q654 693 662 731 L680 753 L707 672Z'));
  ctx.translate(r?395:636,547);
  ctx.rotate(r?.158:-.158);ctx.scale((r?1:-1)*.63,.597);ctx.translate(-325,-705);
  ctx.drawImage(extras,135,605,298,532,135,605,298,532);ctx.restore();
  take(r?'M182 506 L354 501 L415 490 Q411 516 394 588 L378 723 Q353 767 376 792 L367 826 L339 835 Q336 788 266 814 L211 830Z':
    'M613 490 L684 509 L712 569 L741 631 Q773 678 768 704 L764 735 Q804 782 758 818 L750 820 Q710 786 682 826 Q663 822 657 809 L656 792 L650 786 Q677 766 656 724 L637 589Z');
}
function fingers(r){
  patch(r?'M274 841 L327 841 L326 904 L268 902Z':'M700 842 H746 L756 903 H697Z',
   r?[276,873,45,17]:[702,871,44,18],r?[265,836,68,73]:[691,837,71,76]);
  take(r?'M267 872 Q294 845 332 871 L345 943 L328 976 L303 981 L258 946 L250 889Z':
    'M695 871 Q720 847 753 871 L759 913 L752 935 L737 953 L717 973 L709 975 L700 971 L701 960 L710 951 L720 939 L722 929 L716 910 L713 937 L709 942 L696 942 L692 937Z')
}
function leg(r,upper){
  if(upper){
    const d=r?'M386 968 Q402 914 466 953 L467 1028 L388 1028Z':
      'M556 951 Q619 917 641 966 L643 1028 H562Z';
    patch(d,r?[386,1021,81,21]:[562,1021,82,21],r?[371,914,110,128]:[547,914,116,128]);
    take(r?'M380 1007 Q428 1014 473 1013 L479 1064 L460 1100 L448 1106 Q420 1117 362 1093Z':
      'M554 1013 Q606 1017 645 1008 L661 1032 L674 1098 Q619 1123 567 1108Z')
  }else{
    const d=r?'M370 1227 H436 L435 1290 L371 1288Z':
      'M591 1227 H658 L657 1288 L593 1290Z';
    patch(d,r?[370,1213,67,23]:[591,1213,67,23],r?[370,1225,66,69]:[591,1225,67,69]);
    take(r?'M358 1059 Q414 1063 473 1053 L458 1176 L444 1240 L370 1240 L342 1234Z':
      'M555 1058 Q599 1068 655 1053 L684 1240 L649 1240 L594 1240 L571 1240Z');
  }
}
function sneaker(r,kind){
  if(!r && kind){
    ctx.save();ctx.translate(624,1261);ctx.rotate(.105);ctx.scale(.416,.508);ctx.translate(-408,-200);
    take(kind==='lining'?'M251 169 H539 V288 H251Z':'M45 120 H370 L403 207 Q418 243 485 224 L526 199 H576 V487 H45Z',extras);ctx.restore();
    return
  }
  if(kind==='lining'){take('M319 1268 L367 1245 Q418 1252 433 1263 L449 1241 L467 1263 L451 1310 H341Z');return}
  take(r?'M207 1230 H357 L367 1243 Q411 1231 417 1264 L434 1277 L439 1250 L463 1247 L484 1397 H202Z':
    'M548 1256 L583 1251 L597 1277 L607 1259 Q633 1229 658 1245 L747 1230 L780 1396 H500Z');
}
function paint(id,piece,side,kind){
  const r=side==='R';
  switch(piece){
    case 'tail':
      if(side==='root')return patch('M574 803 Q746 783 790 666 L943 665 L912 891 Q795 1009 584 940Z',[689,20,496,560],[570,482,450,486],extras);
      take('M733 480 H1068 V983 H772 L748 950 L765 913 L763 873 L778 810 L792 768 L778 700 L767 657 L732 625Z');
      // Only feather the hidden continuation of the ring, never the outside fur.
      { const fade=ctx.createLinearGradient(760,0,832,0);
        fade.addColorStop(0,'rgba(0,0,0,1)');fade.addColorStop(1,'rgba(0,0,0,0)');
        ctx.globalCompositeOperation='destination-out';ctx.fillStyle=fade;ctx.fillRect(728,760,108,236);
        return }
    case 'wing':return patch(r?'M359 559 Q414 515 425 633 L371 679Z':'M616 551 L673 570 L665 684 L622 639Z',[280,733,75,52],r?[344,514,90,171]:[610,514,80,171],extras);
    case 'leg':return leg(r,kind==='upper');
    case 'shoe':return sneaker(r,kind);
    case 'arm':return sleeve(r,false);
    case 'cuff':return sleeve(r,true);
    case 'hand':
      if(side==='open'){
        ctx.translate(299,858);ctx.rotate(Math.PI+.10);ctx.scale(.332,.345);ctx.translate(-890,-1088);
        return take('M714 650 H1120 V1200 H714Z',extras)
      }
      return fingers(r);
    case 'shorts':
      patch('M391 765 H636 L648 845 L377 846Z',[402,835,222,40],[371,761,282,102]);
      return take('M379 819 Q518 838 647 819 L692 996 Q618 1016 519 1012 L515 901 L506 1012 Q399 1012 336 995Z');
    case 'hoodie':
      patch('M443 451 Q512 422 587 451 L593 503 L428 504Z',[483,507,57,12],[413,421,210,110]);
      return clip(hood,()=>{
        ctx.clip(new Path2D('M0 0H1122V1402H0Z M510 588 L524 587 L523 619 Q553 635 524 656 L511 657 Q481 642 510 619Z'),'evenodd');
        ctx.drawImage(original,0,0);
      });
    case 'pendant':return take('M509 586 L525 585 L524 617 Q556 635 525 657 L510 658 Q478 642 509 617Z');
    case 'neck':
      patch('M487 417 H546 V469 Q516 494 487 469Z',[492,462,43,15],[482,413,70,73]);
      return take('M487 450 L517 455 L546 448 V470 L558 483 Q513 506 475 483 L488 471Z');
    case 'head':return face();
    case 'hair':return take(curl);
    case 'eye':return eye(r,kind);
    case 'mouth':return side==='happy'?take('M483 395 H548 Q541 425 517 426 Q492 426 483 395Z',expression):take(lips);
    case 'lace':return take(ears[r?0:1]);
    case 'bead':return take(inners[r?0:1]);
    default:throw Error(id);
  }
}
for(const {id,group,grid:[meshCols,meshRows],clipBy,opacity=1,name} of spec){
  const [piece,side,kind]=id.split('_');
  ctx.resetTransform();ctx.clearRect(0,0,W,H);ctx.save();
  if(kind==='keys')keyHand(ctx,side,bones);
  else{ctx.imageSmoothingQuality='high';ctx.setTransform(s,0,0,s,dx,dy);paint(id,piece,side,kind)}
  ctx.restore();
  const png=new PNG({width:W,height:H});png.data=Buffer.from(ctx.getImageData(0,0,W,H).data.buffer);
  const fine=piece==='leg'||piece==='arm'||piece==='shorts';
  writer.registerPart({id,name:id,nameZh:labels[id]||name,group,png,
    pivotPx:bones[bindings[id].bone].slice(1),meshCols:fine?24:meshCols,meshRows:fine?32:meshRows,clipBy,opacity,includeInSanity:false});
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
const rig=writer.commit({modelName:'gemini',headPivot,neckPivot,eyeLCenter,eyeRCenter,mouthCenter,version:'2.0.1'});
for(const p of rig.parts){
  p.src='parts/'+p.id+'.png';
  const {x,y,w,h}=p.bounds;
  if(x<1||y<1||x+w>=W||y+h>=H)throw Error('Clipped '+p.id+' '+JSON.stringify(p.bounds));
  const tex=PNG.sync.read(fs.readFileSync(path.join(dir,p.src)));
  if(w<=4||h<=4||tex.width!==w||tex.height!==h)throw Error('Invalid layer '+p.id);
  layers.push({name:p.id+' · '+p.nameZh,left:x,top:y,width:w,height:h,rgba:tex.data,opacity:1,visible:!!p.opacity});
}
json(path.join(dir,'rig.json'),rig);json(path.join(dir,'skeleton.json'),{schema:1,bones,bindings,trailingTip:[764,568]});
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
fs.writeFileSync(path.join(out,'伙伴','小克.psd'),psd);
console.log('小克',layers.length,'layers',Object.keys(bones).length,'bones');
