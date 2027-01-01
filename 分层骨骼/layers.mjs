import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {studio,studioRequire,canvasRequire,repo,model,id,pkg,out,json} from './paths.mjs';
import {bones} from './rig.mjs';
import {keyHand} from './key-hand.mjs';

const {PNG}=studioRequire('pngjs'), {createCanvas,Path2D,loadImage}=canvasRequire('@napi-rs/canvas');
const {createAtomicPackWriter}=await import(pathToFileURL(path.join(studio,'scripts/rigkit/index.mjs')));
const files=['01-待机母版.png','04-挥手.png'].map(name=>path.join(repo,'角色设计/01-龙帽卫衣',name));
const [rest,wave]=await Promise.all(files.map(f=>loadImage(f)));
const W=1122,H=1402;
if(rest.width!==W || rest.height!==H || wave.width!==W || wave.height!==H) throw Error('Unexpected artwork dimensions');
const writer=createAtomicPackWriter(model,id,W,H);
const cv=createCanvas(W,H), c=cv.getContext('2d');
const bindings={}, names={};
const shape=(d,fill,stroke,width=3.5)=>{
  const p=new Path2D(d);
  if(fill){c.fillStyle=fill;c.fill(p)}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke(p)}
};
function sample(d,src=rest){
  c.save();c.clip(new Path2D(d));c.drawImage(src,0,0);c.restore();
}
function linear(x,y,x2,y2,...colors){
  const g=c.createLinearGradient(x,y,x2,y2);
  colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));
  return g;
}
function layer(id,zh,group,bone,paint,options={}){
  c.clearRect(0,0,W,H); c.save(); c.lineJoin='round'; c.lineCap='round';
  if(typeof paint==='string')sample(paint);else paint();
  c.restore();
  const rgba=c.getImageData(0,0,W,H).data;
  const png=new PNG({width:W,height:H});
  png.data=Buffer.from(rgba.buffer);
  // The source has a scattering of low-alpha background specks outside the linework.
  for(let i=3;i<png.data.length;i+=4) if(png.data[i]<29)png.data[i]=0;
  const {grid=[8,8],blend,clipBy,alt=false}=options;
  writer.registerPart({id,name:id,nameZh:zh,group,png,pivotPx:bones[bone].slice(1),
    meshCols:grid[0],meshRows:grid[1],clipBy,opacity:alt?0:1,includeInSanity:!alt});
  bindings[id]=blend?{bone,blend}:{bone};
  names[id]=zh;
}
const ink='#342841',cream='#fcf4ee',lav='#d7c3ea';
const tailMix={axis:[1,-0.48],joints:[['tail2',247,436],['tail3',416,570]]};
layer('tail_root','龙尾 · 背后的延长段','body','tail1',()=>{
  shape('M596 908 Q694 877 789 890 Q866 864 903 782 L928 851 C915 980 763 1074 623 1006Z',lav,ink);
  shape('M604 909 Q709 881 792 890 Q863 863 911 795 Q870 989 701 974 L604 960Z',linear(668,944,757,954,'#e2d3df','#fcf2ec'));
  shape('M674 966 Q724 986 807 967',null,'#b79cc8',2.4);
  shape('M726 977 Q731 1004 705 1029',null,'#b296c9',3);
},{grid:[16,12],blend:tailMix});
layer('tail','龙尾 · 鳞片与尾尖','body','tail1',()=>{
  sample('M686 979 Q709 975 728 978 Q763 974 773 940 L765 897 Q781 888 770 858 L798 878 L808 833 L835 840 L829 810 L870 804 L849 773 L882 751 L880 729 L907 719 L910 682 L981 628 L1020 728 L953 804 L968 929 L852 1049 L712 1052 L693 1027 L696 998Z');
},{grid:[23,22],blend:tailMix});
for(const side of ['R','L']){
  const r=side==='R',s=r?'右':'左';
  layer('wing_'+side,s+'翼 · 翼膜','body','wing'+side,()=>{
    const p=r?'M325 569 Q368 610 426 598 Q441 641 415 680 Q376 656 328 665Z':'M758 569 Q722 611 652 598 Q640 641 667 680 Q709 654 767 665Z';
    shape(p,lav,'#544368');
    sample(r?'M163 725 L165 636 267 547 328 545 354 548 360 587 391 606 Q368 643 350 678 L305 739Z':
      'M693 607 Q716 612 745 564 L735 552 761 530 872 576 920 637 912 701 850 706 796 726 727 682 Q712 637 693 607Z');
  },{grid:[16,12],blend:{axis:[r?-1:1,0],joints:[['fan'+side,r?-382:705,r?-259:834]]}});
  layer('shoe_'+side+'_lining',s+'鞋 · 鞋口内衬','body','shoe'+side,()=>{
    if(!r)c.translate(202,0);
    shape('M387 1187 Q439 1149 492 1181 L483 1223 L387 1221Z','#675180','#443556',3);
  },{alt:!r});
  layer('leg_'+side+'_upper',s+'腿 · 大腿','body','thigh'+side,()=>{
    const skin=linear(415,1006,434,1096,'#dda07e','#ffdeca','#ffead6');
    shape(r?'M398 973 Q440 952 483 969 L484 1087 Q449 1131 401 1087Z':
      'M552 984 L635 965 L662 1083 Q646 1126 578 1095Z',skin,'#61372e');
    sample(r?'M398 1025 Q433 1036 486 1033 L496 1089 Q453 1112 392 1086Z':
      'M558 1035 Q601 1041 648 1023 L670 1081 Q632 1110 571 1090Z');
  },{grid:[9,12],blend:{axis:[0,1],joints:[['knee'+side,1065,1112]]}});
  layer('leg_'+side+'_sock',s+'腿 · 膝盖与袜子','body','knee'+side,()=>{
    shape(r?'M401 1087 Q440 1103 487 1088 L473 1197 Q439 1233 401 1197Z':
      'M578 1089 Q616 1109 664 1081 L674 1195 Q636 1229 598 1196Z',cream,ink);
    sample(r?'M390 1076 L496 1076 L478 1170 L473 1188 Q438 1161 390 1161Z':
      'M566 1076 L675 1070 L677 1160 Q625 1158 598 1181Z');
  },{grid:[9,12],blend:{axis:[0,-1],joints:[['thigh'+side,-1112,-1065]]}});
  layer('shoe_'+side,s+'鞋 · 鞋舌与鞋底','body','shoe'+side,
    r?'M265 1357 L269 1192 L369 1149 L401 1161 Q435 1160 474 1190 L477 1166 L529 1181 L533 1364Z':
      'M545 1368 L553 1186 L592 1173 L599 1182 Q624 1158 677 1161 L727 1161 L754 1369Z');
}
// A single left-facing shoe for the near leg. Both ankles share the original
// sneaker drawing while the stride passes in front of the far leg.
layer('shoe_L_stride','左鞋 · 向前迈步','body','shoeL',()=>{
  c.translate(202,0);
  sample('M265 1357 L269 1192 L369 1149 L401 1161 Q435 1160 474 1190 L477 1166 L529 1181 L533 1364Z');
},{alt:true});
layer('shorts','短裤 · 腰带','body','hips',()=>{
  shape('M392 865 L646 867 L680 995 Q668 1019 628 1025 L528 1027 L518 947 L514 1023 L363 998Z','#4a3964',ink);
  sample('M349 907 L378 891 L429 883 H650 L662 892 L675 971 L647 971 L637 1009 L662 1018 L684 1023 L702 1055 L699 1080 L667 1076 L647 1023 Q594 1041 528 1034 L518 963 L519 1025 Q476 1045 390 1022 L377 1079 L332 1062 L354 995 L353 935Z');
  shape('M633 970 L664 960 L684 995 Q680 1014 658 1022 L633 1010Z','#49395f');
  shape('M635 980 L652 975 L657 996 L639 1002Z','#674d7f');
}, {grid:[14,10]});
layer('pendant','紫晶挂件','accessory','charm',
 'M648 950 L661 949 Q662 965 671 973 L697 996 Q694 1013 675 1032 Q668 1038 639 1009 Q633 1003 650 981Z');
for(const side of ['R','L']){
  const r=side==='R',s=r?'右':'左';
  layer('arm_'+side+'_sleeve',s+'袖 · 肩肘连续蒙皮','body','shoulder'+side,()=>{
    // The far edge passes under the torso. Rounded caps supply the hidden fabric on arm lift.
    const shell=r?'M378 618 Q397 574 430 589 C467 616 425 686 397 749 L371 838 L353 868 L281 844 C249 799 314 749 339 697Z':
      'M630 628 Q648 566 689 606 L738 715 Q808 795 763 849 L666 864 Q637 834 638 756 Q612 661 630 628Z';
    shape(shell,linear(r?353:681,605,r?371:639,850,cream,'#f8eee9','#c6b0dc','#74588f'),ink);
    sample(r?'M404 590 Q370 655 344 694 L300 743 L255 793 L266 834 L285 856 L357 882 L371 865 Q357 839 380 791 Q393 742 395 687 L384 663 L399 615Z':
      'M678 592 L722 677 L754 736 L800 783 L796 819 L757 871 L677 887 L663 869 Q626 848 645 805 L650 731 L665 658Z');
  },{grid:[16,25],blend:{axis:[r?-0.3:0.25,1],joints:[['elbow'+side,r?615:892,r?734:1034]]}});
  layer('hand_'+side,s+'手 · 放松','body','wrist'+side,()=>{
    shape(r?'M285 887 Q288 852 328 868 L349 894 L331 925 L285 920Z':'M688 911 Q685 862 738 872 L754 894 L742 927 L688 929Z','#ffdfc7','#743f33');
    sample(r?'M285 884 Q301 886 350 896 L355 932 L348 964 L302 986 L268 956 L268 912Z':
      'M687 899 Q716 886 755 887 Q773 945 736 967 L721 977 Q708 978 704 969 L704 951 Q690 958 684 947Z');
  });
  layer('hand_'+side+'_keys',s+'手 · 按键','body','wrist'+side,()=>keyHand(c,side,bones),{alt:true,grid:[24,18]});
  layer('cuff_'+side,s+'袖口 · 罗纹','body','elbow'+side,
    r?'M282 846 Q321 832 375 864 L366 896 Q361 907 320 894 L276 884 Q268 880 282 846Z':
      'M664 869 Q717 827 765 849 L772 881 L758 895 Q738 888 690 904 L671 904Z');
}
layer('hoodie','帽衫 · 刺绣与背带','body','chest',()=>{
  const body='M402 597 Q424 558 495 561 L630 558 Q698 570 663 621 L637 709 L642 806 Q626 846 659 873 L661 880 Q590 921 372 889 L371 829 L398 698Z';
  shape(body,linear(416,592,638,815,'#efe3ea',cream,'#f4e7e9'),ink);
  sample('M419 569 Q398 610 397 627 L396 655 Q391 706 389 760 Q390 780 376 801 Q358 827 375 865 L368 892 L395 902 L379 963 L410 966 L418 905 Q507 918 579 906 L581 964 L614 962 L602 900 L635 893 L650 941 L671 933 L659 888 L663 874 Q622 852 644 807 Q645 791 642 709 Q646 615 684 591 L643 555 L519 548Z');
  // Underpaint only the fabric covered by the two independent drawstrings.
  shape('M462 555 L511 557 L490 623 L483 658 C506 679 501 703 478 714 L477 728 Q465 739 449 728 L449 710 C429 702 430 670 454 657Z',linear(452,600,485,689,'#eee1e6','#fef6f0','#fff6f0'));
  shape('M551 553 L599 561 L581 608 L579 657 C605 681 601 698 579 712 L577 727 Q565 738 550 729 L548 710 C526 699 529 670 547 657Z',linear(551,605,575,712,'#f8ecec',cream,'#faf1ec'));
},{grid:[17,20],blend:{axis:[0,1],joints:[['hips',736,907]]}});
layer('neck','颈部 · 帽衫内衬','body','neck',()=>{
  shape('M436 506 Q508 449 641 469 L620 550 Q561 558 519 597 Q469 552 430 547Z','#6b527f','#443358');
  shape('M501 486 L604 466 L591 532 L527 599 L506 559Z',linear(565,500,575,567,'#a95e46','#fed0b1'),'#71392c');
});
const hoodPath='M203 299 L273 279 L289 238 L331 212 L317 179 L385 99 L450 53 L469 74 L453 117 L531 112 L595 77 L615 117 L691 70 L733 34 L776 80 L728 157 L782 181 L753 216 L799 245 L794 268 L852 311 L847 394 L785 379 L805 487 L765 530 L684 562 L708 598 L686 604 Q671 547 523 607 Q394 554 407 583 L380 557 L299 529 L293 473 L232 447Z';
layer('head_hood','龙帽 · 头发与脸','head','head',()=>{
  sample(hoodPath);
  // Cover the first few millimetres of cord embedded in the collar on the master.
  shape('M463 580 Q475 553 498 574 L503 596 L463 585Z','#fcf2eb');
  shape('M554 585 Q561 551 590 572 L588 588 L553 597Z','#eee0e3');
  // Lid beds leave the bang contours, lashes and blush outside the eye untouched.
  function bed(d,fill){
    c.save(); c.filter='blur(3px)'; c.strokeStyle=fill;
    shape(d,fill,fill,4);c.restore();shape(d,fill);
  }
  bed('M383 430 Q397 394 440 397 Q468 405 469 432 Q473 454 442 456 Q404 454 383 430Z',
    linear(414,395,421,456,'#f6bea4','#ffdfca','#ffdac1','#ffd0b7'));
  bed('M529 394 Q549 349 607 353 L627 369 Q622 428 561 425 Q539 418 529 394Z',
    linear(589,354,594,427,'#ffd4b7','#ffe2cb','#ffe1cb','#ffdbc0'));
  bed('M484 473 Q513 475 549 458 L557 464 Q540 490 487 485Z',linear(509,465,513,488,'#ffe0c7','#ffddc2'));
},{grid:[24,26]});
layer('hair_curl','呆毛 · 发梢','hair','curl',()=>{
  sample('M332 110 Q396 45 429 54 Q466 50 490 91 L485 150 Q525 121 515 61 L486 12 L383 6Z');
},{grid:[14,14],blend:{axis:[0,1],joints:[['head',91,148]]}});
for(const side of ['R','L']){
  const r=side==='R',s=r?'右':'左';
  const aperture=r?'M394 427 Q419 388 459 413 Q471 429 464 446 Q429 468 394 427Z':
    'M539 393 Q557 360 615 377 Q613 423 568 424 Q546 418 539 393Z';
  layer('eye_'+side+'_white',s+'眼 · 眼白与遮罩','face','eye'+side,()=>{
    shape(aperture,linear(446,r?399:369,451,r?449:422,'#caa8af','#fffcfa','#fff6f2'));
  },{grid:[15,10]});
  layer('eye_'+side+'_iris',s+'眼 · 虹膜和高光','face','gaze',()=>{
    const iris=r?'M419 413 Q425 394 453 406 Q479 422 461 449 Q450 460 433 451 Q417 438 419 413Z':
      'M550 377 Q577 356 598 377 Q611 410 588 427 Q569 438 554 415 Q547 398 550 377Z';
    shape(iris,'#57357d','#261b3b',2.2);
    sample(r?'M419 408 Q460 397 467 429 Q470 449 450 454 Q416 452 419 408Z':
      'M549 378 Q574 361 600 374 Q615 421 568 424 Q547 415 549 378Z');
  },{clipBy:'eye_'+side+'_white'});
  layer('eye_'+side+'_lash',s+'眼 · 睫毛和上眼睑','face','eye'+side,
    r?'M383 428 L392 422 L394 404 L402 407 Q442 384 466 419 Q436 392 400 429 L405 441 L412 448 Q392 439 383 428Z':
      'M529 396 L545 377 Q562 357 590 358 L607 354 L602 361 L627 371 L616 398 L614 380 Q572 360 529 396Z',{grid:[14,9]});
  layer('eye_'+side+'_closed',s+'眼 · 弯弯笑眼','face','eye'+side,()=>{
    const d=r?'M390 434 Q417 455 462 435 Q425 469 399 444 L389 446 L396 441Z':
      'M542 407 Q584 419 616 386 L613 394 L622 393 L609 401 Q576 425 542 407Z';
    shape(d,'#4d241c','#57291d',1.5);
  },{alt:true});
}
layer('mouth_line','嘴 · 浅笑','face','jaw','M485 474 Q527 480 551 457 L557 468 Q526 490 484 485Z');
layer('mouth_happy','嘴 · 露出小虎牙','face','jaw',()=>sample('M484 473 Q502 462 554 457 Q556 502 524 505 Q499 505 484 473Z',wave),{alt:true});
for(const side of ['R','L']){
  const r=side==='R',s=r?'右':'左';
  layer('lace_'+side,s+'抽绳 · 垂带','accessory','cord'+side,
    r?'M470 577 Q478 559 494 576 L476 681 L456 679Z':
      'M559 575 Q574 557 585 576 L574 679 L552 681Z',{grid:[6,14]});
  layer('bead_'+side,s+'抽绳 · 珠坠','accessory','bead'+side,
    r?'M442 682 Q447 657 481 666 Q506 689 474 707 Q475 729 464 728 Q451 727 453 708 Q436 697 442 682Z':
      'M539 682 Q543 658 576 663 Q604 682 575 708 Q577 729 565 729 Q551 729 553 708 Q533 703 539 682Z');
}
layer('hand_open','右手 · 展掌','body','wristR',()=>{
  // The palm is kept in downward bind pose. Its fingers open around the same cuff pivot.
  c.translate(318,885);c.rotate(Math.PI+0.23);c.translate(-325,-556);
  sample('M287 539 Q282 531 259 522 Q242 510 258 498 Q266 493 282 500 L268 483 Q261 463 281 463 L299 484 Q287 449 304 449 Q317 447 328 490 Q323 449 337 449 Q353 444 357 507 L373 489 Q390 479 394 499 L376 523 Q370 563 334 566 Q301 570 287 539Z',wave);
},{alt:true});

const art=PNG.sync.read(fs.readFileSync(files[0]));
writer.writeAvatar(art);
const rig=writer.commit({modelName:id,version:'3.0.0',headPivot:[521,515],neckPivot:[528,565],
  eyeLCenter:[578,396],eyeRCenter:[438,429],mouthCenter:[517,475]});
const merged=createCanvas(W,H), ctx=merged.getContext('2d');
const layers=[];
for(const part of rig.parts){
  const {x,y,w,h}=part.bounds;
  part.src='parts/'+part.id+'.png';
  const bytes=fs.readFileSync(path.join(model,part.src)),tex=PNG.sync.read(bytes);
  if(w<6||h<6||tex.width!==w||tex.height!==h)throw Error('Bad texture '+part.id);
  layers.push({name:part.id+' · '+names[part.id],left:x,top:y,width:w,height:h,rgba:tex.data,opacity:1,visible:!!part.opacity});
  if(part.opacity){
    const img=await loadImage(bytes);
    if(part.clipBy){
      c.clearRect(0,0,W,H);c.drawImage(img,x,y);c.globalCompositeOperation='destination-in';
      const mask=rig.parts.find(p=>p.id===part.clipBy);
      c.drawImage(await loadImage(path.join(model,mask.src)),mask.bounds.x,mask.bounds.y);
      c.globalCompositeOperation='source-over';ctx.drawImage(cv,0,0);
    }else ctx.drawImage(img,x,y);
  }
}
json(path.join(model,'rig.json'),rig);
json(path.join(model,'skeleton.json'),{schema:1,bones,bindings});
const label={name:'小白龙',tagline:'龙帽卫衣',featureHint:'全身动作在随附的 Mac 版中预览。',studioTitle:'小白龙 · 龙帽卫衣',keywords:'小白龙 白发 龙帽 卫衣 White Dragon'};
json(path.join(model,'pack.json'),{schema:1,id,order:100,accent:'#79529d',assetBase:'.',rig:'rig.json',
  avatar:{candidates:['avatar.png'],badgeStyle:'portrait'},render:{bangsShadow:{alpha:0,offsetY:0}},
  license:'Original artwork from WhiteDragonPet. All original rights retained.',i18n:{'zh-CN':label,en:{name:'White Dragon',tagline:'Dragon hoodie',featureHint:'Full-body preview in the Mac app.',studioTitle:'White Dragon',keywords:'White Dragon'}}});
json(path.join(pkg,'langcore.json'),{schema:1,characters:[{id,pack:'characters/'+id+'/pack.json'}]});
const {outputFiles}=await studioRequire('esbuild').build({entryPoints:[path.join(studio,'src/export/psdWriter.ts')],bundle:true,format:'esm',write:false});
const {writePsd}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const rgba=ctx.getImageData(0,0,W,H).data;
for(let i=0;i<rgba.length;i+=4)for(let j=0;j<3;j++)rgba[i+j]=255-(255-rgba[i+j])*rgba[i+3]/255;
const psd=Buffer.from(writePsd({width:W,height:H,layers,composite:rgba}));
if(psd.readInt16BE(42)!==-layers.length)throw Error('Bad PSD layer count');
let at=44;
for(const p of rig.parts){
  if(psd.toString('ascii',at+42,at+50)!=='8BIMnorm')throw Error('Bad PSD layer '+p.id);
  if(p.clipBy)psd[at+51]=1;
  at+=58+psd.readUInt32BE(at+54);
}
fs.writeFileSync(path.join(out,'小白龙·龙帽卫衣.psd'),psd);
fs.writeFileSync(path.join(out,'静止合成.png'),merged.toBuffer('image/png'));
const sha=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex');
json(path.join(out,'模型校验.json'),Object.fromEntries([...files,...['rig.json','skeleton.json',...rig.parts.map(p=>p.src)].map(f=>path.join(model,f))].map(f=>[path.relative(repo,f),sha(f)])));
console.log(layers.length,'layers,',Object.keys(bones).length,'bones');
