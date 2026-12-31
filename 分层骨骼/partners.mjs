// Original raster paintings from ImageGen. Draw the jacket and head masks in
// the portrait frame, then register the full sleeves and typing hands on the rig.
import fs from 'node:fs';
import path from 'node:path';
import {sprite,keyHand} from './key-hand.mjs';
import {pathToFileURL} from 'node:url';
import {studio,studioRequire,canvasRequire,out,model,read,json} from './paths.mjs';
const {createCanvas,loadImage,Path2D}=canvasRequire('@napi-rs/canvas');
const {PNG}=studioRequire('pngjs');
const {createAtomicPackWriter}=await import(pathToFileURL(path.join(studio,'scripts/rigkit/index.mjs')));
const {outputFiles}=await studioRequire('esbuild').build({entryPoints:[path.join(studio,'src/export/psdWriter.ts')],bundle:true,format:'esm',write:false});
const {writePsd}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const W=1122,H=1402,base=read(path.join(model,'rig.json'));
const sleeves=await sprite('sleeves');
for(const [id,name,tag] of [['gemini','小基米','棱彩棒球夹克'],['deepseek','小肥鱼','鲸歌采集员']]){
  const star=id==='gemini',skin=read(path.join(model,'skeleton.json'));
  const [idle,wave]=await Promise.all([sprite(id),sprite(id+'-wave')]);
  if(idle.width!==(star?1048:1072)||idle.height!==(star?1501:1467)||wave.width!==1048||wave.height!==1501)throw Error(id+' artwork dimensions');
  const src=createCanvas(1072,1501),c=src.getContext('2d');
  const pane=createCanvas(W,H),ctx=pane.getContext('2d');
  const avatar=new PNG({width:W,height:H});
  const dir=path.join(out,'伙伴',id),writer=createAtomicPackWriter(dir,id,W,H),layers=[];
  // Positions in mask recipes are pixels in the appropriate original, not on the rig.
  const k=star?.934:.923,dx=star?36:76,dy=star?16:30;
  const px=x=>dx+k*x,py=y=>star&&y>930?dy+k*930+(y-930)*.844:dy+k*y;
  function register(){
    ctx.clearRect(0,0,W,H);
    ctx.imageSmoothingQuality='high';
    // A little less height below the cat's jacket puts his shoes on the shared ground.
    if(star){
      const joint=Math.round(py(930));
      ctx.drawImage(src,0,0,1072,930,dx,dy,k*1072,joint-dy);
      ctx.drawImage(src,0,930,1072,571,dx,joint,k*1072,571*.844)
    }else ctx.drawImage(src,dx,dy,k*1072,k*1501)
  }
  function clipped(d,fn){
    c.save();c.clip(new Path2D(d));fn();c.restore()
  }
  function take(d,pic=idle){clipped(d,()=>c.drawImage(pic,0,0))}
  function cut(d){clipped(d,()=>c.clearRect(0,0,src.width,src.height))}
  function patch(d,from,to){
    clipped(d,()=>c.drawImage(idle,...from,...to))
  }
  function place(b,x,y){const p=skin.bones[b];p[1]=+px(x).toFixed(2);p[2]=+py(y).toFixed(2)}
  // Preserve the 33-node API. Accessories pivot at the real stitches/clasps.
  // Re-register the full head as a unit around the base of the skull. The
  // star portrait leans to the left even before the live head turn is added.
  const angle=star?.163:0;
  function facePoint(x,y){
    if(!star)return [x,y];
    return [539+Math.cos(angle)*(x-550)-Math.sin(angle)*(y-536),
            556+Math.sin(angle)*(x-550)+Math.cos(angle)*(y-536)]
  }
  place('curl',...facePoint(star?473:404,star?141:129));
  if(star){
    place('neck',548,574);place('head',539,543);
    place('eyeR',...facePoint(426,446));place('eyeL',...facePoint(576,398));
    place('gaze',...facePoint(501,422));place('jaw',...facePoint(517,490));
  }
  // Measured on the jacket seams and grip of each character, in rig pixels.
  // The elbow divides the sleeve along its grain, independent of screen Y.
  const arms=star?{R:[424,616,310,872],L:[614,610,698,874]}:
                  {R:[412,627,317,896],L:[626,618,696,894]};
  for(const [side,[ax,ay,wx,wy]] of Object.entries(arms)){
    const length=Math.hypot(wx-ax,wy-ay),u=(wx-ax)/length,v=(wy-ay)/length;
    const ex=ax+.546*(wx-ax),ey=ay+.546*(wy-ay);
    for(const [bone,x,y] of [['shoulder',ax,ay],['elbow',ex,ey],['wrist',wx,wy]])
      skin.bones[bone+side]=[skin.bones[bone+side][0],+x.toFixed(2),+y.toFixed(2)];
    const h=ex*u+ey*v;
    skin.bindings['arm_'+side+'_sleeve'].blend={axis:[u,v],joints:[['elbow'+side,h-78,h+78]]};
  }
  place('charm',star?557:546,star?856:881);
  for(const side of ['R','L']){
    const r=side==='R';
    if(star){
      skin.bindings['wing_'+side]={bone:'chest'};
    }
    place('cord'+side,...(star?(r?[497,584]:[552,610]):(r?[375,744]:[545,738])));
    place('bead'+side,...(star?(r?[505,666]:[521,652]):(r?[356,878]:[565,849])))
  }
  const tuft=star?'M258 0 H540 V83 L489 104 Q481 137 470 163 Q464 111 392 112 L372 79 L330 135 L274 123Z':
    'M205 0 H555 L539 74 L450 64 L413 123 L405 157 L396 120 L365 112 L329 120 L266 170 L225 144Z';
  const head=star?
    'M110 0 H875 V488 L731 537 L626 545 L609 530 L590 523 Q556 546 518 545 L460 565 L398 564 L215 529 L114 470Z':
    'M90 0 H856 V513 L676 510 L663 522 L607 529 L580 521 L556 492 Q520 523 481 527 L436 525 L391 544 L357 529 L310 534 L140 509Z';
  const mouth0=star?'M485 489 L548 464 L557 466 Q560 508 503 507 L485 499Z':'M457 476 Q490 474 514 460 L520 466 Q502 479 461 484Z';
  const mouth1=star?'M474 499 Q506 501 536 480 L543 485 Q517 510 476 508Z':'M449 485 Q495 464 519 466 Q528 520 480 519 Q457 513 449 485Z';
  // Eye white doubles as the iris clipping mask. Keep the glints in the iris.
  const eyes=star?[
    {bed:'M365 444 L379 420 L396 417 Q435 406 461 431 L461 462 L425 477 Q390 475 365 444Z',
     white:'M380 445 Q408 406 455 433 Q466 449 454 459 L426 471 Q392 469 380 445Z',
     iris:'M403 425 Q446 416 458 440 Q468 465 429 470 Q403 466 403 425Z',
     lash:'M357 446 L376 424 L370 420 L388 422 Q428 404 462 438 L450 433 Q406 415 386 446 Q389 458 401 466 L376 452Z',rim:'M409 473 L425 468 L455 458 L432 470 L414 476Z',
     shut:'M356 469 L375 455 L400 445 Q431 438 457 459 Q405 443 378 474Z',
     anchor:[388,434,15,25],translate:[3,-15],skin:[422,477,28,15],rect:[360,405,112,76]},
    {bed:'M528 403 Q539 365 600 359 L637 371 L616 412 L595 431 L558 434Z',
     white:'M534 405 Q555 362 621 380 Q621 423 581 428 Q547 433 534 405Z',
     iris:'M545 380 Q568 362 601 380 Q616 421 578 429 Q544 434 545 380Z',
     lash:'M528 410 Q535 373 579 365 L599 363 L615 357 L610 365 L642 374 Q627 379 617 404 L622 385 Q590 360 547 392Z',rim:'M569 427 Q597 426 612 417 L599 426 L566 430Z',
     shut:'M516 443 Q524 408 583 401 L596 397 L596 401 L623 406 L615 423 Q571 403 516 443Z',
     anchor:[604,385,9,22],translate:[9,-9],skin:[543,435,22,24],rect:[521,353,120,87]}
  ]:[
    {bed:'M336 427 L352 413 Q412 386 437 418 L434 450 Q388 477 351 441Z',
     white:'M355 426 Q384 396 429 416 Q443 443 414 452 Q376 464 355 426Z',
     iris:'M374 415 Q403 396 431 416 Q444 441 414 453 Q383 454 374 415Z',
     lash:'M328 429 L349 417 L345 409 L360 411 Q410 393 439 419 Q405 405 359 429 L375 451 L347 435Z',rim:'M378 454 Q391 458 420 448 L400 458 L382 461Z',
     shut:'M335 459 L352 453 Q394 415 437 445 Q395 432 361 466Z',
     anchor:[363,424,14,18],translate:[0,-14],skin:[402,458,30,17],rect:[332,389,111,82]},
    {bed:'M497 401 Q511 368 568 354 L601 356 L594 394 Q584 420 539 418Z',
     white:'M504 398 Q553 357 589 369 Q594 419 537 417 Q520 416 504 398Z',
     iris:'M517 374 Q560 354 577 372 Q584 416 549 417 Q521 420 517 374Z',
     lash:'M497 401 Q500 380 546 363 L576 350 L573 355 L609 355 L596 368 L583 401 L585 374 Q552 366 497 401Z',rim:'M538 417 Q569 416 586 403 L584 410 L573 415 L550 419Z',
     shut:'M501 429 Q522 391 566 391 L578 385 L575 391 L607 395 L590 409 Q547 394 501 429Z',
     anchor:[512,392,10,15],translate:[-2,-13],skin:[523,421,30,23],rect:[492,346,114,78]}
  ];
  function face(){
    take(head);cut(tuft);
    for(const e of eyes){
      patch(e.bed,e.skin,e.rect)
    }
    patch(mouth0,star?[477,462,22,11]:[471,485,25,9],star?[482,460,78,50]:[451,458,75,31])
  }
  function eye(r,kind){
    const e=eyes[r?0:1];
    if(kind==='white'){
      patch(e.white,e.anchor,e.rect);
      // Keep actual sclera and its cast shadows outside the moving pupil.
      clipped(e.white,()=>{
        const mask=new Path2D('M0 0 H1072 V1501 H0 Z '+e.iris);
        c.clip(mask,'evenodd');c.drawImage(idle,0,0)
      })
      take(e.rim)
    }else if(kind==='closed'){
      c.translate(...e.translate);take(e.shut,wave)
    }else take(e[kind])
  }
  function mouth(happy){
    if(star===happy)take(mouth0);
    else{c.translate(star?10:0,star?-3:-15);take(mouth1,wave)}
  }
  function neck(){
    if(star){
      patch('M516 480 L591 472 L592 542 L516 561Z',[525,549,60,15],[508,470,89,99]);
      take('M517 544 Q556 546 590 522 L603 556 L593 565 Q551 599 504 578 L504 556 L516 557Z')
    }else{
      // The jaw outline belongs to the face. Keep only its shadow on the neck.
      patch('M479 478 L554 481 L550 524 Q517 535 486 535Z',[509,523,21,6],[476,477,84,62])
    }
  }
  const hanging=star?[
    ['M493 576 L500 579 Q493 608 518 639 L510 644 Q491 611 493 576Z','M488 661 L502 659 L505 651 L518 657 L518 670 L509 681 L496 677 L493 669Z'],
    ['M511 641 L551 607 L553 613 L524 643 L520 650 L512 649Z','M507 650 L516 642 L522 637 L526 646 L538 649 L529 658 L532 667 L521 663 L512 667 L512 656Z']
  ]:[
    ['M361 766 L382 768 L365 879 L343 878Z','M342 873 L368 875 L365 897 L339 895Z'],
    ['M539 762 L559 760 L576 847 L554 849Z','M550 843 L577 840 L578 862 L552 866Z']
  ];
  const trinket=star?'M548 851 L568 850 L568 872 L571 878 L567 894 L585 913 L567 918 L561 937 L551 918 L537 914 L552 898 L553 882 L547 871Z':
    'M522 879 L536 878 L533 891 Q551 901 553 883 L564 883 Q571 905 555 911 L558 918 Q594 937 591 969 Q564 995 524 977 Q513 943 543 921 L542 905 Q522 902 522 879Z';
  function torso(){
    if(star){
      take('M445 581 L480 551 L515 547 L507 572 Q537 594 593 562 L595 540 L625 544 L653 593 L610 597 L611 638 L649 721 Q641 745 655 777 L641 814 L660 837 L666 930 Q660 963 587 948 L551 928 L541 885 Q440 916 361 892 L376 857 L363 848 L374 807 Q354 785 383 741 L400 708 L430 646 L425 601 L404 612Z');
      // A clean strip of T-shirt beneath the loose necklace.
      patch('M490 584 L502 579 Q503 611 519 633 L550 608 L547 624 L531 639 L541 655 L532 673 L493 684 L486 657 L504 642Z',[514,675,20,26],[483,577,71,110]);
      patch(trinket,[574,872,7,34],[535,847,52,93])
    }else{
      take('M345 530 L429 518 L462 523 L429 550 L353 559Z');
      take('M279 547 L433 522 L466 513 L484 523 L485 534 Q518 536 549 522 L562 491 L680 533 L626 592 Q593 598 572 622 L586 682 L578 822 L580 842 Q497 826 418 859 L332 884 L320 870 L339 845 L313 832 L316 810 L342 751 L332 741 L356 670 L371 624 L356 609 L312 563Z');
      patch('M356 771 L381 766 L375 812 L349 818Z',[383,778,11,27],[347,762,36,61]);
      patch('M347 816 L374 811 L361 864 L341 871 L344 836Z',[395,822,24,21],[340,808,38,71]);
      patch('M538 763 L560 759 L571 811 L549 815Z',[523,770,14,32],[535,755,42,63]);
      patch('M548 812 L574 810 L579 841 L553 840Z',[517,814,22,18],[542,806,39,41])
    }
  }
  function shorts(){
    if(star){
      patch('M388 813 L606 809 L648 945 L324 992Z',[412,905,96,62],[310,802,350,200]);
      take('M371 893 Q456 916 540 883 L544 917 L566 941 L616 949 L642 952 L653 997 L668 1058 L663 1065 L674 1108 L633 1125 L622 1136 L598 1142 L587 1117 L501 1129 L492 1112 L484 1134 L386 1115 L366 1142 L344 1138 L346 1123 L301 1112 L311 1082 L304 1052 L322 1014 L326 1009 L327 990 L342 937Z')
    }else{
      patch('M355 806 L565 792 L601 916 L339 921Z',[432,885,55,35],[333,775,272,151]);
      take('M342 867 L437 846 Q514 831 578 840 L581 885 L599 914 L611 953 L624 953 L636 1004 L627 1006 L646 1052 L645 1065 L609 1073 L593 1072 L593 1086 L562 1097 L554 1080 L475 1071 L469 1038 L461 1075 L348 1084 L332 1073 L310 1104 L276 1091 L295 1057 L286 1052 L295 1017 L290 1008 L317 931 L341 927Z');
      patch('M542 886 L560 888 L568 915 Q610 951 587 984 L526 985 L519 966 L531 919 L542 899Z',[493,905,25,61],[514,875,87,119]);
      patch('M524 880 L564 880 L567 909 L522 909Z',[475,898,28,20],[518,873,55,40])
    }
  }
  function wing(r){
    if(star){
      // No wings on Xingmi. The two legacy slots hold real jacket shoulder caps
      // under the sleeves so rotation cannot open a gap through the torso.
      take(r?'M374 656 Q377 613 431 596 L451 638 L419 688 L385 677Z':
        'M606 604 L636 589 Q678 608 689 654 L656 680 L611 647Z')
    }else{
      if(r){
        patch('M303 639 Q388 588 417 621 L372 684 L282 692Z',[290,638,27,33],[273,582,150,125]);
        take('M168 598 L326 585 L357 605 L309 663 L288 697 L265 702 L196 749 L161 724Z')
      }else{
        patch('M576 620 Q607 603 665 626 L691 691 L605 660Z',[669,643,34,30],[571,597,125,100]);
        take('M625 608 L695 580 L801 622 L802 732 L684 702 Q651 644 625 608Z')
      }
    }
  }
  function tail(root){
    if(star){
      if(root){
        patch('M570 954 C630 988 695 990 759 994 L791 1048 Q683 1073 608 1024Z',[762,1002,26,42],[553,946,251,138]);
        return
      }
      patch('M622 994 Q700 1003 773 987 Q763 1033 727 1048 Q682 1048 631 1032Z',[767,1000,39,35],[614,980,167,74]);
      take('M664 1017 L685 1014 L685 1031 L702 1043 Q753 1025 754 979 L792 887 L779 733 L881 674 L1031 700 L1023 1022 L884 1121 L681 1074 L663 1040Z')
    }else{
      if(root){
        patch('M526 932 Q605 978 694 959 L716 1079 Q630 1085 577 1028Z',[731,968,46,83],[511,925,211,170]);return
      }
      patch('M582 924 Q647 956 740 950 C733 1024 684 1046 623 1069Z',[721,954,59,123],[582,939,159,152]);
      take('M648 1022 Q679 1035 706 1002 L714 980 L715 939 L765 905 L837 854 L799 713 L804 613 H1071 V1102 L700 1122 L617 1067 L645 1056Z')
    }
  }
  // The idle paintings only show a wedge of fabric between torso and arm.
  // Complete the hidden side with a full painted sleeve, from rounded cap to ribbing.
  function sleeve(side,cuff){
    const r=side==='R',[ax,ay,wx,wy]=arms[side];
    const center=star?445:1078;
    ctx.save();
    ctx.translate(ax,ay);
    ctx.rotate(Math.atan2(ax-wx,wy-ay));
    ctx.scale((r===star?1:-1)*(star?.365:.375),Math.hypot(wx-ax,wy-ay)/(968-221));
    ctx.translate(-center,-221);
    const seam=star?'M223 880 L344 864 Q427 827 542 864 L655 890':
                    'M865 902 L974 868 Q1078 830 1178 868 L1280 895';
    ctx.clip(new Path2D(seam+(cuff?' V1001 H'+(center-227)+'Z':' V23 H'+(center-227)+'Z')));
    ctx.drawImage(sleeves,center-223,30,446,978,center-223,30,446,978);
    ctx.restore()
  }
  function hand(r){
    if(star){
      if(r){
        patch('M273 883 L329 897 L307 973 L259 967Z',[272,946,34,28],[250,875,85,110]);
        take('M217 975 L273 912 Q298 906 322 934 L324 978 L323 992 L316 1016 L292 1056 L242 1039Z')
      }else{
        patch('M687 890 L729 890 L731 995 L682 975Z',[703,948,22,36],[671,886,71,118]);
        take('M677 933 Q707 904 736 930 L750 978 Q753 1010 719 1030 Q693 1051 690 1029 L703 996 Q696 987 696 975 L696 997 Q686 1016 674 1004 L664 969Z')
      }
    }else if(r){
      patch('M246 895 L291 908 L287 973 L236 955Z',[240,946,34,25],[227,885,77,100]);
      take('M230 935 Q252 922 295 938 L308 957 L299 990 L265 1036 L213 988Z')
    }else{
      patch('M645 904 L695 898 L700 973 L641 982Z',[668,950,20,34],[631,890,81,103]);
      take('M635 940 Q671 913 707 939 L711 968 Q714 998 677 1017 Q657 1034 655 1006 L658 977 Q651 1005 636 992 L632 966Z')
    }
  }
  function palm(){
    const x=star?301:262,y=star?598:597;
    const [,wx,wy]=skin.bones.wristR;
    c.translate((wx-dx)/k,(wy+1-dy)/k);c.rotate(Math.PI+.23);
    c.translate(-x,-y);
    take(star?'M222 520 L264 473 L278 495 Q264 465 289 476 Q301 480 313 524 Q298 468 319 473 Q337 470 337 511 L343 541 Q371 507 384 528 Q385 535 363 555 L337 591 L334 606 L276 606 L259 573 L222 546Z':
      'M176 530 L203 500 L222 500 L234 514 L254 536 L239 495 Q238 474 257 484 Q268 490 278 529 L279 491 Q281 473 300 486 L302 502 L303 546 L308 548 Q330 515 346 538 L337 551 L317 581 L298 599 Q271 610 237 596 L229 582 L181 566Z',wave)
  }
  function leg(r,upper){
    if(upper){
      if(star){
        patch(r?'M354 1049 L452 1048 L443 1169 L353 1163Z':'M529 1045 L611 1035 L638 1155 L552 1160Z',
          r?[383,1131,55,26]:[548,1130,42,23],r?[342,1041,120,144]:[518,1027,139,144]);
        take(r?'M350 1142 L372 1146 L384 1119 L445 1124 L450 1169 Q412 1191 347 1166Z':
          'M540 1119 L583 1117 L595 1143 L623 1138 L617 1114 L632 1111 L649 1158 Q612 1175 550 1176Z')
      }else{
        patch(r?'M345 1021 L429 1015 L424 1158 L341 1160Z':'M497 1019 L584 1015 L621 1153 L539 1161Z',
          r?[350,1114,60,29]:[552,1114,44,27],r?[331,1011,100,160]:[484,1008,147,169]);
        take(r?'M330 1076 Q381 1085 439 1075 L431 1159 Q392 1173 321 1157Z':
          'M518 1080 L551 1082 L558 1099 L590 1091 L585 1076 L603 1072 L632 1150 Q587 1174 527 1163Z')
      }
      // Restore uninterrupted skin under the separately moving shorts and straps.
      if(star&&r)patch('M366 1119 L445 1124 L443 1147 Q394 1142 366 1148Z',[384,1140,54,19],[363,1117,86,34]);
      if(star&&!r)patch('M541 1125 L629 1118 L635 1143 L550 1150Z',[564,1145,49,11],[535,1111,105,45]);
      if(!star&&!r)patch('M519 1076 L597 1071 L607 1107 L531 1112Z',[545,1106,45,12],[516,1067,95,50]);
    }else if(star){
      patch(r?'M351 1230 L427 1228 L411 1290 L348 1288Z':'M565 1227 L645 1224 L654 1303 L584 1312Z',
        r?[355,1226,63,15]:[570,1223,60,17],r?[344,1217,97,101]:[556,1214,107,114]);
      take(r?'M327 1154 Q390 1195 460 1158 L435 1267 L402 1272 L382 1256 L342 1250Z':
        'M531 1160 Q605 1188 652 1146 L661 1255 Q616 1242 582 1271 L554 1256Z')
    }else{
      patch(r?'M336 1203 L412 1200 L403 1273 L344 1270Z':'M546 1199 L622 1199 L629 1272 L555 1270Z',
        r?[346,1187,66,20]:[551,1194,62,16],r?[325,1191,99,92]:[543,1188,95,99]);
      take(r?'M322 1142 Q380 1175 442 1147 L416 1254 L394 1247 L367 1228 L329 1224Z':
        'M516 1144 Q570 1178 641 1136 L632 1223 L588 1229 L554 1253 L535 1211Z')
    }
  }
  function shoe(r,kind){
    if(kind==='lining'){
      if(star)take(r?'M298 1252 L356 1245 L431 1243 L461 1254 L450 1303 L310 1292Z':
        'M528 1257 L571 1239 L644 1245 L691 1258 L681 1294 L548 1294Z');
      else take(r?'M294 1223 L334 1208 L404 1212 L454 1219 L439 1273 L315 1277Z':
        'M505 1227 L546 1216 L627 1203 L664 1218 L669 1264 L531 1279Z');
      return
    }
    if(kind==='stride')c.translate(202/k,0);
    const profile=r||kind==='stride';
    if(star)take(profile?
      'M194 1491 L201 1269 L316 1240 L344 1251 Q381 1247 405 1271 L440 1265 L452 1254 L476 1299 L483 1492Z':
      'M492 1495 L502 1282 L543 1245 L564 1264 L586 1272 Q604 1244 662 1251 L685 1246 L746 1301 L797 1494Z');
    else take(profile?
      'M172 1457 L195 1220 L320 1204 L341 1224 Q367 1222 391 1248 L410 1256 L426 1210 L477 1227 L485 1459Z':
      'M493 1457 L494 1213 L540 1215 L552 1257 L578 1244 Q588 1225 626 1224 L643 1200 L714 1240 L761 1460Z')
  }
  function render(part){
    const [piece,side,kind]=part.split('_'),r=side==='R';
    if(star&&['head','hair','eye','mouth'].includes(piece)){
      c.translate(539,556);c.rotate(angle);c.translate(-550,-536)
    }
    switch(piece){
      case 'tail':return tail(!!side);
      case 'wing':return wing(r);
      case 'shoe':return shoe(r,kind);
      case 'leg':return leg(r,kind==='upper');
      case 'hand':return side==='open'?palm():hand(r);
      case 'shorts':return shorts();
      case 'hoodie':return torso();
      case 'pendant':return take(trinket);
      case 'neck':return neck();
      case 'head':return face();
      case 'hair':return take(tuft);
      case 'eye':return eye(r,kind);
      case 'mouth':return mouth(side==='happy');
      case 'lace':return take(hanging[r?0:1][0]);
      case 'bead':return take(hanging[r?0:1][1]);
      default:throw Error(part)
    }
  }
  const names={
    head_hood:star?'星夹、猫耳、短发与脸':'鲸鳍耳机、碎发与脸',neck:star?'颈部':'颈部与高领',hair_curl:star?'彗星呆毛':'浪花呆毛',
    hoodie:star?'棒球夹克、T 恤与斜挎包':'防风短夹克与内搭',shorts:star?'短裤与双色织带':'工装短裤与腰带',
    tail_root:star?'猫尾 · 根部':'鲸尾 · 根部',tail:star?'猫尾与星坠':'鲸尾与水纹',pendant:star?'斜挎包星坠':'饭团挂件',
    mouth_happy:star?'虎牙笑':'开口笑',mouth_line:'浅笑'
  };
  for(const side of ['R','L']){
    const t=side==='R'?'右':'左';
    names['wing_'+side]=t+(star?'肩 · 夹克藏片':'胸鳍');
    names['lace_'+side]=t+(star?'项链':'拉链织带');
    names['bead_'+side]=t+(star?'星坠':'拉环');
    names['eye_'+side+'_closed']=t+'眼 · 闭眼'
  }
  const masks=new Map();
  const parts=base.parts.slice();
  if(star){
    const [charm]=parts.splice(parts.findIndex(p=>p.id==='pendant'),1);
    parts.splice(parts.findIndex(p=>p.id==='neck'),0,charm)
  }
  for(const p of parts){
    const [piece,side,kind]=p.id.split('_');
    ctx.clearRect(0,0,W,H);
    if(piece==='arm'||piece==='cuff')sleeve(side,piece==='cuff');
    else if(kind==='keys')keyHand(ctx,side,skin.bones);
    else{
      c.clearRect(0,0,src.width,src.height);c.save();render(p.id);c.restore();register()
    }
    const png=new PNG({width:W,height:H});
    png.data=Buffer.from(ctx.getImageData(0,0,W,H).data.buffer);
    const {id:part,group,meshCols,meshRows,clipBy,opacity}=p;
    if(part==='hand_open'||part==='hand_L'){
      const a=png.data;
      for(let n=0;n<a.length;n+=4)if(a[n+2]>a[n])a[n+3]=0
    }
    if(piece==='arm'||piece==='cuff'||kind==='keys'){
      for(let i=3;i<png.data.length;i+=4)if(png.data[i]<20)png.data[i]=0
    }
    writer.registerPart({id:part,name:part,nameZh:names[part]||p.nameZh,group,png,
      pivotPx:skin.bones[skin.bindings[part].bone].slice(1),meshCols,meshRows,clipBy,opacity,includeInSanity:!!opacity});
    if(part.endsWith('_white')){
      masks.set(part,png.data)
    }
    if(opacity){
      const dst=avatar.data,mask=clipBy?masks.get(clipBy):null,src=png.data;
      for(let a=3;a<dst.length;a+=4){
        if(!src[a])continue;
        const sa=src[a]/255*(mask?mask[a]/255:1),da=dst[a]/255*(1-sa),alpha=sa+da;
        if(!sa)continue;
        for(let n=a-3;n<a;n++)dst[n]=Math.round((src[n]*sa+dst[n]*da)/alpha);
        dst[a]=Math.round(alpha*255)
      }
    }
  }
  writer.writeAvatar(avatar);
  const {version}=base;
  const [headPivot,neckPivot,eyeLCenter,eyeRCenter,mouthCenter]=['head','neck','eyeL','eyeR','jaw'].map(id=>skin.bones[id].slice(1));
  const rig=writer.commit({modelName:id,headPivot,neckPivot,eyeLCenter,eyeRCenter,mouthCenter,version});
  for(const p of rig.parts){
    p.src='parts/'+p.id+'.png';
    const {x,y,w,h}=p.bounds;
    if(x<1||y<1||x+w>=W||y+h>=H)throw Error('Clipped '+id+' '+p.id+' '+JSON.stringify(p.bounds));
    const tex=PNG.sync.read(fs.readFileSync(path.join(dir,p.src)));
    if(w<=4||h<=4||tex.width!==w||tex.height!==h)throw Error('Invalid layer '+p.id);
    layers.push({name:p.id+' · '+p.nameZh,left:x,top:y,width:w,height:h,rgba:tex.data,opacity:1,visible:!!p.opacity});
  }
  json(path.join(dir,'rig.json'),rig);json(path.join(dir,'skeleton.json'),skin);
  const pack=read(path.join(model,'pack.json'));
  pack.id=id;pack.accent=star?'#7552ad':'#224eb1';pack.order=star?110:120;
  const label={name,tagline:tag,studioTitle:name+' · '+tag,featureHint:'双击桌面伙伴打开独立对话',keywords:name+' '+tag+' '+id};
  pack.i18n={'zh-CN':label,en:{...label,name:star?'Xingmi':'Xiaolan'}};
  json(path.join(dir,'pack.json'),pack);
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
  fs.writeFileSync(path.join(out,'伙伴',name+'.psd'),psd);
  console.log(name,layers.length,'layers',Object.keys(skin.bones).length,'bones')
}
