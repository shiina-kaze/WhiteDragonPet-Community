// Alternative views of the existing rig. All paths are registration / clipping
// masks on the three painted masters. No extra bone or exported layer is needed.
import {canvasRequire} from './paths.mjs';
import {sprite} from './key-hand.mjs';
const {createCanvas,Path2D}=canvasRequire('@napi-rs/canvas');
export async function walkingArt(){
  const [profile,turn,blink]=await Promise.all(['claude-walk','claude-turn','claude-blink'].map(sprite));
  const parts=[];
  function add(id,base,bone,[x,y,w,h],paint){
    const canvas=createCanvas(w,h),ctx=canvas.getContext('2d');
    ctx.imageSmoothingQuality='high';
    ctx.translate(-x,-y);
    function stamp(mask,image=profile,...p){
      ctx.save();
      if(mask)ctx.clip(new Path2D(mask));
      ctx.drawImage(image,...(p.length?p:[0,0]));
      ctx.restore()
    }
    paint(ctx,stamp);
    parts.push({id,base,bone,bounds:{x,y,w,h},src:canvas.toDataURL()})
  }
  const head=ctx=>{ctx.translate(-1,11);ctx.scale(1.033,1.033)};
  const suit=ctx=>{ctx.translate(88,99);ctx.scale(.863,.863)};
  add('head_turn','head_hood','head',[244,8,568,510],(c,stamp)=>{
    c.translate(232,-2);c.scale(.457,.457);stamp(null,turn)
  });
  const eyes='M332 330 Q349 298 370 318 L390 347 L384 382 L352 386 L343 351Z M433 325 Q466 289 514 314 L543 336 Q526 383 487 385 L440 379 L436 352Z';
  add('head_stride','head_hood','head',[239,9,560,507],(c,stamp)=>{
    head(c);
    stamp('M205 0 H801 V477 L628 479 L571 476 L543 465 L543 443 Q500 466 454 472 L309 481 L220 420 Z');
    stamp(eyes,profile,419,389,19,15,327,297,230,100)
  });
  add('eye_stride_open','eye_R_white','head',[331,317,238,103],(c,stamp)=>{
    head(c);stamp(eyes)
  });
  add('eye_stride_blink','eye_R_closed','head',[331,317,238,103],(c,stamp)=>{
    head(c);
    stamp(eyes,blink,239,0,542,482)
  });
  add('mouth_stride_talk','mouth_happy','head',[380,420,90,55],(c,stamp)=>{
    head(c);
    stamp('M379 410 Q407 394 444 410 L438 437 Q416 449 383 436Z',blink,337,961,177,145,374,397,74,56)
  });
  add('hoodie_stride','hoodie','chest',[368,459,280,379],(c,stamp)=>{
    suit(c);
    stamp('M462 449 L542 421 L546 473 L467 500Z',profile,468,474,52,10,460,413,91,89);
    stamp('M465 473 Q512 470 544 452 L546 469 L563 475 L587 515 L627 543 L636 571 L604 581 L576 636 L600 742 L608 754 L613 777 L595 797 L396 796 L386 840 L345 812 L360 731 L358 722 L364 679 L354 673 L369 631 L377 630 L380 570 L391 536 L412 519 L429 510 L454 484 L466 478Z');
    stamp('M482 775 L599 768 L616 813 L488 822Z',profile,513,744,36,23,475,762,149,67)
  });
  // Separate cuffs from the approved side view. Extend the hidden inseam
  // in the far panel with cloth from its own pleat, behind the near leg.
  add('shorts_R_stride','shorts','hips',[340,766,211,255],(c,stamp)=>{
    suit(c);
    stamp('M389 797 H508 L507 973 L450 1001 L361 933 Z',profile,377,928,62,54,356,779,165,229);
    stamp('M428 856 L496 900 L517 1041 Q495 1052 445 1053Z',profile,391,900,68,153,423,856,103,198);
    stamp('M374 834 L396 797 L442 802 L435 811 L399 808 L401 856 L441 864 L446 886 L473 1052 Q378 1063 303 1025 L317 977 L322 974 Z')
  });
  add('shorts_L_stride','shorts','hips',[436,766,251,267],(c,stamp)=>{
    suit(c);
    stamp('M410 798 L601 784 L649 962 L450 965 Z',profile,451,925,143,73,396,771,255,203);
    stamp('M441 865 L451 883 L458 907 L604 895 L622 871 L663 979 L680 1026 Q601 1067 544 1066 L483 1061 L473 1025 Z')
  });
  add('tail_stride','tail','tail1',[426,742,233,147],(c,stamp)=>{
    suit(c);
    stamp('M445 804 Q443 783 476 782 L594 772 L615 782 L617 797 Q633 789 641 799 L630 813 L643 807 Q665 840 623 850 L617 873 L599 876 L600 895 L575 898 L571 878 L565 879 L567 900 L542 901 L540 881 L516 883 L515 904 L491 905 L490 884 L483 884 L483 905 L458 906 L456 884 L442 880 L438 855 Q399 865 401 818 L420 829 L407 810 Q426 800 445 814 Z')
  });
  return parts
}
