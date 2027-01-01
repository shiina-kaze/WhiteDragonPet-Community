// Mountain radio · 1024 × 1536 portrait. All masks and landmarks are in
// that painting's coordinates. Register the entire figure in one operation.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {sprite,keyHand} from './key-hand.mjs';
import {studio,studioRequire,canvasRequire,out,model,read,json} from './paths.mjs';
const {createCanvas,Path2D}=canvasRequire('@napi-rs/canvas');
const {PNG}=studioRequire('pngjs');
const {createAtomicPackWriter}=await import(pathToFileURL(path.join(studio,'scripts/rigkit/index.mjs')));
const {outputFiles}=await studioRequire('esbuild').build({entryPoints:[path.join(studio,'src/export/psdWriter.ts')],bundle:true,format:'esm',write:false});
const {writePsd}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const [idle,wave,sleeves]=await Promise.all(['claude','claude-wave','claude-sleeves'].map(sprite));
if([idle,wave].some(p=>p.width!==1024||p.height!==1536)||sleeves.width!==1024||sleeves.height!==1024)
  throw Error('Check the dimensions of the three mountain radio paintings');

const W=1122,H=1402,k=.867,dx=116,dy=41;
const point=(x,y)=>[+(dx+x*k).toFixed(2),+(dy+y*k).toFixed(2)];
const src=createCanvas(1024,1536),c=src.getContext('2d');
const pane=createCanvas(W,H),ctx=pane.getContext('2d');
const dir=path.join(out,'伙伴','claude'),writer=createAtomicPackWriter(dir,'claude',W,H);
const base=read(path.join(model,'rig.json'));
const {bones,bindings}=read(path.join(model,'skeleton.json'));
const anchors={
  hips:[468,1031],chest:[469,914],neck:[504,612],head:[482,556],curl:[418,155],
  gaze:[455,463],jaw:[467,536],charm:[445,723],
  tail1:[578,1021],tail2:[796,980],tail3:[883,811],
  eyeR:[382,483],eyeL:[530,446],
  wingR:[393,698],fanR:[342,752],wingL:[593,690],fanL:[646,745],
  cordR:[445,723],beadR:[439,778],cordL:[591,173],beadL:[658,219],
  shoulderR:[381,694],elbowR:[311,853],wristR:[273,976],
  shoulderL:[603,698],elbowL:[644,849],wristL:[658,974],
  thighR:[387,1060],kneeR:[372,1191],shoeR:[355,1319],
  thighL:[543,1062],kneeL:[564,1193],shoeL:[586,1321]
};
for(const id of Object.keys(bones))bones[id]=[bones[id][0],...point(...anchors[id])];
const skin={schema:1,bones,bindings,trailingTip:point(694,733)};
const blend=(bone,axis,...joints)=>({bone,blend:{axis,joints}});
bindings.tail=bindings.tail_root=blend('tail1',[1,-.66],['tail2',126,328],['tail3',318,473]);
bindings.hair_curl=blend('curl',[0,1],['head',130,185]);
bindings.hoodie=blend('chest',[0,1],['hips',745,882]);
// The zipper is attached to the collar, above the articulated hip section.
bindings.pendant={bone:'cordR'};
for(const side of ['R','L']){
  bindings['wing_'+side]={bone:'chest'};
  bindings['lace_'+side]=bindings['bead_'+side]={bone:'head'};
  const [,ax,ay]=bones['shoulder'+side],[,ex,ey]=bones['elbow'+side],[,wx,wy]=bones['wrist'+side];
  const length=Math.hypot(wx-ax,wy-ay),u=(wx-ax)/length,v=(wy-ay)/length,h=ex*u+ey*v;
  bindings['arm_'+side+'_sleeve']=blend('shoulder'+side,[u,v],['elbow'+side,h-75,h+75]);
  const y=bones['knee'+side][2];
  bindings['leg_'+side+'_upper']=blend('thigh'+side,[0,1],['knee'+side,y-32,y+22]);
  bindings['leg_'+side+'_sock']=blend('knee'+side,[0,-1],['thigh'+side,-y-22,-y+32]);
}
function clipped(path,draw){
  c.save();c.clip(new Path2D(path));draw();c.restore()
}
function take(path,art=idle){clipped(path,()=>c.drawImage(art,0,0))}
function cut(path){clipped(path,()=>c.clearRect(0,0,src.width,src.height))}
function patch(path,from,to){clipped(path,()=>c.drawImage(idle,...from,...to))}
function fill(path,color){c.fillStyle=color;c.fill(new Path2D(path))}

// The cream outer ear, cinnamon centre and forelock have separate, overlapping roots.
const ears={
  R:['M120 107 H286 L297 159 Q335 171 359 213 L211 378 L159 364Z',
     'M193 278 Q199 162 310 236 Q276 287 219 326Z'],
  L:['M520 180 L535 146 L589 87 L742 46 L787 241 L754 313 L733 331 Q675 249 520 180Z',
     'M588 207 Q676 70 718 218 L692 293 Q649 250 588 207Z']
};
const tuft='M341 0 H559 V79 L420 82 Q390 124 446 174 Q377 152 351 120Z';
const head='M99 0 H850 V572 L650 631 L582 584 L545 582 L548 573 Q492 605 439 597 L376 623 L232 609 L126 527Z';
const smile='M431 539 Q469 540 497 520 L501 527 Q474 547 431 548Z';
const eyes={
  R:{
    bed:'M317 470 Q346 437 384 450 Q414 458 410 500 Q385 524 352 512 Q321 493 317 470Z',
    white:'M330 475 Q364 436 403 467 Q415 484 405 505 Q352 539 330 475Z',
    iris:'M351 454 C388 444 418 467 406 505 Q349 537 351 454Z',
    lash:'M316 477 L325 461 L340 452 L332 446 L352 450 Q387 439 410 474 Q386 451 353 464 Q337 473 333 488 L341 504 Q321 489 316 477Z',
    shut:'M325 500 L339 488 L328 480 L346 482 Q386 453 422 485 Q371 466 343 512Z',
    sclera:[343,480,7,15],rect:[317,441,100,80]
  },
  L:{
    bed:'M482 452 Q493 405 550 399 L602 412 Q585 483 519 482 Q493 477 482 452Z',
    white:'M485 449 Q520 395 588 420 Q584 472 548 478 Q499 490 485 449Z',
    iris:'M494 430 Q517 401 551 409 C587 461 532 506 497 467Z',
    lash:'M482 453 Q493 408 540 401 L578 393 L568 399 L593 402 L582 405 L604 412 L581 455 L586 424 Q525 398 482 453Z',
    shut:'M485 476 Q491 441 538 430 L570 423 L566 430 L593 426 L583 436 L604 446 L591 459 Q539 429 485 476Z',
    sclera:[566,424,11,25],rect:[482,391,124,95]
  }
};
function face(){
  take(head);
  cut('M342 0 H559 V78 L452 82 L414 107 L412 129 L382 144 L341 115Z');
  cut('M120 108 H279 L298 164 Q326 176 339 209 L208 367 L148 352Z');
  cut('M545 154 L590 91 L744 50 L786 232 L750 295 L735 320 Q665 238 545 174Z');
  for(const e of Object.values(eyes)){
    const [x,y,w,h]=e.rect;
    const skinTone=c.createLinearGradient(x,y,x+26,y+h);
    skinTone.addColorStop(0,'#ffdfc9');skinTone.addColorStop(.6,'#ffeadb');skinTone.addColorStop(1,'#ffcfb6');
    fill(e.bed,skinTone)
  }
  patch(smile,[444,548,38,10],[429,517,74,34])
}
function eye(side,kind){
  const e=eyes[side];
  if(kind==='closed')return take(e.shut,wave);
  if(kind!=='white')return take(e[kind]);
  patch(e.white,e.sclera,e.rect);
  clipped(e.white,()=>take(side==='R'?
    'M316 461 L348 455 Q345 495 365 515 L333 506Z':
    'M556 404 L593 410 L588 458 L554 478 Q577 444 556 404Z'))
}

const zipper='M437 722 L453 722 L449 757 C478 768 459 812 431 801 C407 793 414 760 431 756Z';
function torso(){
  // Back of the stand collar under the rotating neck and the hidden jacket sides.
  patch('M417 607 Q488 575 568 590 L566 659 L414 670Z',[459,648,35,21],[404,575,170,115]);
  take('M344 637 Q382 612 445 597 L473 599 L474 625 Q446 644 513 634 L547 615 L545 581 Q604 576 623 631 L578 637 Q597 653 593 673 L577 710 L562 762 L571 825 Q553 857 585 893 L580 923 L597 959 Q475 969 335 959 L347 923 Q314 888 326 870 L351 837 L379 742 L390 696 L387 668 L392 662Z');
  patch('M435 721 L454 721 L449 761 L432 761Z',[458,737,9,17],[430,727,23,40]);
  patch('M415 774 L455 754 Q472 786 454 806 L413 806Z',[467,784,24,26],[407,748,64,65]);
}
function neck(){
  patch('M463 532 L551 524 L543 607 L476 623Z',[483,603,48,17],[455,519,104,109]);
  take('M473 598 Q494 594 546 573 Q541 610 550 614 Q521 638 475 638 L459 634 L477 624Z')
}
function shorts(){
  patch('M374 881 L559 881 L597 978 L343 979Z',[387,969,45,44],[340,871,260,113]);
  take('M343 956 Q471 963 593 957 L618 1015 L637 1068 L644 1085 L654 1109 L593 1120 Q537 1134 464 1133 L457 1060 L454 1133 Q370 1133 333 1123 L281 1110 L301 1048 L323 995Z')
}
function leg(r,upper){
  if(upper){
    patch(r?'M348 1035 L437 1048 L418 1178 L331 1170Z':'M491 1046 L578 1034 L607 1176 L519 1187Z',
      r?[348,1149,65,26]:[516,1155,81,22],r?[319,1023,129,166]:[479,1022,142,175]);
    // Dark cloth inside the waistband closes the overlap above the crotch.
    patch(r?'M345 1030 L437 1048 L428 1098 L340 1082Z':'M491 1046 L578 1034 L593 1089 L500 1095Z',
      [391,987,37,60],[330,1021,277,84]);
    take(r?'M334 1120 Q374 1131 424 1131 L420 1197 Q371 1211 311 1188 L328 1147Z':
      'M504 1131 Q544 1132 593 1118 L597 1148 L617 1181 Q585 1209 517 1199Z');
  }else{
    patch(r?'M322 1240 L404 1242 L391 1347 L311 1330Z':'M542 1240 L617 1238 L627 1332 L565 1347Z',
      r?[324,1251,69,17]:[543,1250,73,18],r?[305,1236,107,115]:[534,1234,104,116]);
    take(r?'M303 1174 Q364 1212 434 1182 L398 1299 L382 1297 Q364 1268 309 1268Z':
      'M505 1189 Q565 1207 622 1168 L625 1271 Q578 1271 561 1299 L546 1299Z')
  }
}
function shoe(side,kind){
  // The inner collar is behind the sock. The tongue and laces are above it.
  if(side==='L'&&kind)c.translate(anchors.shoeL[0]-anchors.shoeR[0],anchors.shoeL[1]-anchors.shoeR[1]);
  if(kind==='lining'){
    fill('M282 1292 Q334 1250 416 1289 L413 1326 L290 1329Z','#432627');
    take('M269 1284 L313 1269 L318 1271 L310 1299 L396 1306 L400 1277 L430 1289 L425 1322 L276 1323Z');
  }else take(side==='R'||kind==='stride'?
    'M171 1517 V1296 L272 1261 L318 1268 Q361 1271 380 1298 L395 1299 L401 1277 L446 1288 L467 1517Z':
    'M478 1518 V1295 L538 1281 L546 1300 L560 1299 Q575 1274 624 1272 L662 1266 L747 1311 V1518Z')
}

function tail(root){
  if(root){
    // Follow the ring underneath the sleeve, sampling only unoccluded fur.
    const back='M525 950 C627 933 734 892 754 813 L789 900 L784 1077 Q698 1127 534 1031Z';
    clipped(back,()=>{
      c.drawImage(idle,750,850,47,210,522,792,272,312);
      // Bend the concealed stripe towards the pelvis, continuing the lower contour.
      for(let x=523;x<745;x++){
        const t=(745-x)/222;
        c.drawImage(idle,744+Math.round(108*t*t),868,1,221,x,868-22*t,1,221-25*t)
      }
      c.drawImage(idle,745,868,48,226,745,868,48,226)
    });
    return
  }
  // Feather the overlap in source coordinates. Tail and root use the same skin.
  take('M660 580 H1012 V1116 L706 1100 L678 1091 Q714 1056 708 1021 L700 960 Q750 925 725 878 L743 843 L746 778 L676 748Z');
  const edge=c.createLinearGradient(734,965,761,965);
  edge.addColorStop(0,'rgba(0,0,0,0)');edge.addColorStop(1,'#000');
  c.globalCompositeOperation='destination-in';
  clipped('M650 873 H1010 V1082 Q711 1100 650 1094Z',()=>{c.fillStyle=edge;c.fillRect(650,873,360,232)});
}
function shoulder(r){
  take(r?'M376 709 Q390 658 417 683 Q443 715 390 756 Q363 748 376 709Z':
    'M547 660 Q583 641 598 678 Q610 726 577 758 Q554 764 547 660Z')
}
const bands={
  R:'M232 975 L249 934 Q266 918 303 933 Q329 944 326 965 L310 1000 L297 1002 Q291 969 250 973 L240 985Z',
  L:'M611 943 Q625 913 689 931 L699 943 L699 990 L693 994 Q676 953 623 994 L616 983Z'
};
function sleeve(side){
  const r=side==='R',[x,y]=anchors['shoulder'+side],[wx,wy]=anchors['wrist'+side];
  c.save();
  // Keep the straight insert inside the outer painted silhouette.
  c.clip(new Path2D(r?'M392 656 Q344 711 302 809 L252 901 L304 956 L340 945 L437 677Z':
    'M566 638 Q651 669 674 793 L709 850 L690 932 L579 938 L514 698Z'));
  c.translate(x,y);c.rotate(Math.atan2(x-wx,wy-y));
  c.scale(r?-.411:.411,Math.hypot(wx-x,wy-y)/810);
  c.drawImage(sleeves,60,32,380,793,60-249,32-168,380,793);
  c.restore();
  if(!r)patch('M568 742 L598 734 L608 848 L553 876 L545 802Z',
    [580,780,38,40],[537,726,85,162]);
  take(r?'M293 687 L389 660 L409 692 L373 771 L353 836 Q305 881 346 922 L337 968 L325 966 Q311 919 252 933 L247 948 L209 929 L214 794Z':
    'M576 631 L635 651 L673 714 L694 778 Q748 835 721 880 Q752 934 698 959 L698 942 Q670 904 611 943 L613 957 Q567 939 584 894 Q548 856 572 825 L557 724Z');
}
function hand(r){
  patch(r?'M254 949 L300 962 L288 1018 L243 1006Z':'M628 959 L687 954 L692 1011 L631 1019Z',
    r?[250,987,33,26]:[635,985,43,19],r?[232,942,78,85]:[620,948,82,81]);
  take(r?'M211 1032 L248 973 Q275 969 295 988 L299 1032 L298 1061 L277 1111 L222 1105Z':
    'M615 1012 L629 980 Q658 965 688 979 Q714 1032 706 1042 Q701 1071 672 1092 L661 1099 L650 1097 L655 1051 L646 1024 L647 1054 L638 1062 L626 1057Z')
}
function palm(){
  c.translate(...anchors.wristR);c.rotate(Math.PI+.27);c.translate(-212,-646);
  take('M105 501 H199 L218 496 L227 511 L231 541 L236 564 L264 556 L281 569 L267 588 L244 617 L236 621 L240 634 Q216 657 193 657 L183 636 L113 590Z',wave)
}
function render(id){
  const [piece,side,kind]=id.split('_'),r=side==='R';
  switch(piece){
    case 'tail':return tail(!!side);
    case 'wing':return shoulder(r);
    case 'shoe':return shoe(side,kind);
    case 'leg':return leg(r,kind==='upper');
    case 'arm':return sleeve(side);
    case 'cuff':return take(bands[side]);
    case 'hand':return side==='open'?palm():hand(r);
    case 'shorts':return shorts();
    case 'hoodie':return torso();
    case 'pendant':return take(zipper);
    case 'neck':return neck();
    case 'head':return face();
    case 'hair':return take(tuft);
    case 'eye':return eye(side,kind);
    case 'mouth':return side==='line'?take(smile):take('M430 523 Q465 511 503 506 Q503 561 477 566 Q449 569 430 523Z',wave);
    case 'lace':return take(ears[side][0]);
    case 'bead':return take(ears[side][1]);
    default:throw Error(id)
  }
}
const names={
  head_hood:'栗色卷发与脸',hair_curl:'弯月呆毛',neck:'颈部',hoodie:'山间电台运动衫',
  shorts:'橙边运动短裤',tail_root:'环尾 · 腰后延伸',tail:'环尾 · 赤褐条纹',
  mouth_happy:'开口笑',mouth_line:'浅笑',pendant:'调谐旋钮拉链头'
};
for(const side of ['R','L']){
  const label=side==='R'?'右':'左';
  names['wing_'+side]=label+'肩 · 夹克藏片';
  names['lace_'+side]=label+'耳 · 奶油色外缘';
  names['bead_'+side]=label+'耳 · 栗色绒毛';
}
const parts=base.parts.slice();
const [zip]=parts.splice(parts.findIndex(p=>p.id==='pendant'),1);
parts.splice(parts.findIndex(p=>p.id==='neck'),0,zip);
const avatar=new PNG({width:W,height:H}),masks=new Map(),layers=[];
ctx.imageSmoothingQuality='high';
for(const p of parts){
  ctx.clearRect(0,0,W,H);
  if(p.id.endsWith('_keys'))keyHand(ctx,p.id[5],bones);
  else{
    c.clearRect(0,0,src.width,src.height);c.save();render(p.id);c.restore();
    ctx.drawImage(src,dx,dy,k*src.width,k*src.height)
  }
  const png=new PNG({width:W,height:H});
  png.data=Buffer.from(ctx.getImageData(0,0,W,H).data.buffer);
  const {id,group,meshCols,meshRows,clipBy,opacity}=p;
  writer.registerPart({id,name:id,nameZh:names[id]||p.nameZh,group,png,
    pivotPx:bones[bindings[id].bone].slice(1),meshCols,meshRows,clipBy,opacity,includeInSanity:false});
  if(id.endsWith('_white'))masks.set(id,png.data);
  if(!opacity)continue;
  const dst=avatar.data,mask=masks.get(clipBy),pixels=png.data;
  for(let a=3;a<dst.length;a+=4){
    const sa=pixels[a]/255*(mask?mask[a]/255:1);
    if(!sa)continue;
    const da=dst[a]/255*(1-sa),alpha=sa+da;
    for(let n=a-3;n<a;n++)dst[n]=Math.round((pixels[n]*sa+dst[n]*da)/alpha);
    dst[a]=Math.round(alpha*255)
  }
}
writer.writeAvatar(avatar);
const [headPivot,neckPivot,eyeLCenter,eyeRCenter,mouthCenter]=['head','neck','eyeL','eyeR','jaw'].map(id=>bones[id].slice(1));
const rig=writer.commit({modelName:'gemini',headPivot,neckPivot,eyeLCenter,eyeRCenter,mouthCenter,version:'3.0.0'});
for(const p of rig.parts){
  p.src='parts/'+p.id+'.png';
  const {x,y,w,h}=p.bounds;
  if(x<1||y<1||x+w>=W||y+h>=H||w<=4||h<=4)throw Error('Check crop '+p.id);
  const tex=PNG.sync.read(fs.readFileSync(path.join(dir,p.src)));
  layers.push({name:p.id+' · '+p.nameZh,left:x,top:y,width:w,height:h,rgba:tex.data,opacity:1,visible:!!p.opacity});
}
json(path.join(dir,'rig.json'),rig);json(path.join(dir,'skeleton.json'),skin);
const rgba=new Uint8ClampedArray(avatar.data);
for(let i=0;i<rgba.length;i+=4)for(let j=0;j<3;j++)rgba[i+j]=255-(255-rgba[i+j])*rgba[i+3]/255;
const psd=Buffer.from(writePsd({width:W,height:H,layers,composite:rgba}));
if(psd.readInt16BE(42)!==-42)throw Error('Layer count');
let at=44;
for(const p of rig.parts){
  if(psd.toString('ascii',at+42,at+50)!=='8BIMnorm')throw Error('Bad PSD record '+p.id);
  if(p.clipBy)psd[at+51]=1;
  at+=58+psd.readUInt32BE(at+54);
}
fs.writeFileSync(path.join(out,'伙伴','小克.psd'),psd);
console.log('小克',layers.length,'layers',Object.keys(bones).length,'bones')
