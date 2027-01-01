import {fitTrousers} from './trousers.mjs';
import {prepareTouch,pick} from './touch.mjs';
import {capture} from "./capture.mjs";
import {Live2DWebGLRenderer} from 'studio/src/engine/webglRenderer.ts';
import {parseRigManifest} from 'studio/src/characters/parseRig.ts';
import {Room} from './room.mjs';
import {Player} from './motion.mjs';

const stage=document.querySelector('#stage'), joints=document.querySelector('#joints');
const manual=window.captureMode===true,host=window.webkit?.messageHandlers?.dragon;
const identity=window.payload.id??window.payload.card?.id;
const manifest=parseRigManifest(DRAGON_RIG,DRAGON_RIG.modelName);
const player=new Player(DRAGON_SKIN,window.persona,identity==='claude'&&DRAGON_RIG.version==='1.0.1',
  identity==='claude'&&DRAGON_RIG.version.startsWith('2.'));
// Extra poses live with the furniture. Do not change the 42-layer pack
// contract or put another character's clothes on an imported avatar.
const art=SEATED_ART;
const sleeve=window.payload.forearm??art.sleeves[identity==='paper-crane'?'dragon':identity];
player.deskSleeves=typeof sleeve==='string';
for(const side of ['R','L']){
  const hand=manifest.parts.find(p=>p.id==='hand_'+side);
  const [,x,y]=player.rest['wrist'+side];
  const add=(id,src,w,h)=>{
    manifest.parts.push({...hand,id,name:id,src,bounds:{x:x-w/2,y:y-20,w,h},meshCols:10,meshRows:22});
    player.bindings[id]={bone:'wrist'+side}
  };
  add('hand_'+side+'_listen',art[side],side==='R'?96:80,side==='R'?104:124);
  if(player.deskSleeves)add('forearm_'+side,sleeve,156,246)
}
const room=new Room(stage,player,manifest);
const opts={zoom:.828,panX:.015,panY:-.128,showMesh:false};
const cfg={bangsShadow:{alpha:0,offsetY:0}};
// Override only Studio's avatar-specific mesh deformation pass. Keep its texture loading,
// UV grids, clipping, GL state and premultiplied-alpha compositing unchanged.
class DragonRenderer extends Live2DWebGLRenderer{
  shouldDeformFrame(){return true}
  deformPart(part){
    if(part.meta.id.startsWith('desk')){room.skin(part,opts);return}
    if(part.meta.nearArm && (player.move<=.04 || part.meta.nearArm!==(player.right?'R':'L'))){
      part.liveOpacity=0;part.needsDeform=false;return
    }
    player.skin(part);
  }
}
const renderer=new DragonRenderer(stage,{onContextRestored:()=>renderer.loadRig(manifest,cfg).catch(fail)});
let skeleton=false,paused=false,ptr=null,hit=false,last=0;
const size=()=>Math.min(stage.width/1122,stage.height/1402)*opts.zoom;
function overlay(){
  const ctx=joints.getContext('2d');
  if(joints.width!==stage.width||joints.height!==stage.height){joints.width=stage.width;joints.height=stage.height}
  ctx.resetTransform();ctx.clearRect(0,0,joints.width,joints.height);
  if(!skeleton)return;
  const k=size();
  ctx.setTransform(k,0,0,k,(1+opts.panX)*stage.width/2-561*k,(1-opts.panY)*stage.height/2-701*k);
  ctx.lineCap='round';
  const chains=[['tail1','tail2','tail3','tailTip'],['hips','chest','neck','head','gaze','curl']];
  for(const s of ['R','L'])chains.push(['hips','thigh'+s,'knee'+s,'shoe'+s,'toe'+s],
    ['chest','shoulder'+s,'elbow'+s,'wrist'+s,'hand'+s],
    ['chest','wing'+s,'fan'+s,'wingTip'+s],['cord'+s,'bead'+s],['eye'+s,'gaze','jaw']);
  if(player.panda)chains.push(['chest','charm']);
  for(const line of chains){
    const pts=line.map(n=>player.points[n]);
    ctx.beginPath();for(const [x,y] of pts)ctx.lineTo(x,y);
    ctx.strokeStyle='#201a43bb';ctx.lineWidth=10;ctx.stroke();
    ctx.strokeStyle='#65ffda';ctx.lineWidth=4;ctx.stroke();
    for(const [x,y] of pts){
      ctx.beginPath();ctx.arc(x,y,9,0,2*Math.PI);ctx.fillStyle='#ffeea9';ctx.fill();
      ctx.lineWidth=4;ctx.strokeStyle='#3b294b';ctx.stroke();
    }
  }
}
let orderRight=false,walking=false,mirror=false,seated=false,requestedMirror=false;
const localX=x=>mirror?innerWidth-x:x;
function pickAt(x,y){
  const r=stage.getBoundingClientRect(),k=size();
  return pick(renderer.parts,561+(localX(x)/r.width-(1+opts.panX)/2)*stage.width/k,
      701+(y/r.height-(1-opts.panY)/2)*stage.height/k);
}
function draw(){
  room.position(opts);
  const turns=player.move>.04,atDesk=player.booth>.004;
  const flip=requestedMirror && !atDesk;
  if(flip!==mirror){
    mirror=flip;
    for(const c of [stage,joints])c.style.transform=flip?'scaleX(-1)':'';
  }
  if(turns!==walking || seated!==atDesk || orderRight!==player.right){
    orderRight=player.right;
    seated=atDesk;
    walking=turns;
    const layer=id=>manifest.parts.find(p=>p.id===id).zIndex;
    const z=({meta})=>{
      if(seated){
        if(meta.id.startsWith('desk'))return meta.id==='desk'?100:101;
        if(meta.id==='cuff_R'||meta.id==='forearm_R')return 132;
        if(meta.id==='forearm_L')return 113;
        if(meta.id==='hand_open'||meta.id.startsWith('hand_R'))return 130+meta.zIndex/50;
        if(/^(arm_|hand_|cuff_)/.test(meta.id))return 110+meta.zIndex/50;
        if(meta.id==='head_hood'||/^(hair_|eye_|mouth_)/.test(meta.id))return 120+meta.zIndex/50;
        if(/^(lace_|bead_)/.test(meta.id))return 85;
      }
      if(!turns)return meta.id==='cuff_R'&&player.jacket ? layer('hand_open')+1:meta.zIndex;
      const far=player.right?'L':'R',near=player.right?'R':'L';
      const id=meta.id;
      if(!player.looseShorts && id==='shorts_'+far)return layer('leg_L_sock')-.5;
      if(/^(leg|shoe)_/.test(id)){
        if(player.panda && id.startsWith('shoe_'+far))return layer(id.includes('lining')?'shoe_R_lining':'shoe_R');
        if(meta.reverseBoot)return layer(id==='shoe_R_stride_walk'?'shoe_L_stride':'shoe_L_lining');
        if(id==='shoe_L_stride')return meta.zIndex;
        return layer(id.replace(/_([LR])/,(_,side)=>side===far?'_R':'_L'));
      }
      if(['arm_'+far+'_sleeve','hand_'+far,'cuff_'+far].includes(id))return layer('leg_R_upper')-.5;
      if(meta.nearArm===near || id==='hand_'+near || id==='cuff_'+near)return layer('head_hood')-.5;
      return meta.zIndex;
    };
    renderer.parts.sort((a,b)=>z(a)-z(b)||a.meta.zIndex-b.meta.zIndex);
  }
  renderer.render(player.params,opts);
  room.draw();
  if(skeleton)overlay();
  if(ptr && host){
    const next=ptr.x>=0 && ptr.y>=0 && ptr.x<innerWidth && ptr.y<innerHeight &&
      (room.contains(ptr.x,ptr.y) || renderer.isOpaqueAtClientPoint(localX(ptr.x),ptr.y,42));
    if(next!==hit){hit=next;host.postMessage({hit})}
  }
}
function advance(seconds){
  // Integrate in bounded steps even when a desktop display drops frames.
  while(seconds>1e-7){
    const dt=Math.min(1/90,seconds);player.step(dt);seconds-=dt;
  }
}
function animate(ts){
  if(ts-last>=1000/60-.8){
    if(!paused){
      const dt=last?Math.min(.08,(ts-last)/1000):0,previous=player.travel;
      if(dt)advance(dt);
      if(host && !player.hold && player.mode!=='demo'){
        const dist=player.travel-previous+dt*player.fly*485;
        if(dist>.001)host.postMessage({travel:dist*innerHeight*opts.zoom/1402});
      }
      draw();
    }
    last=ts;
  }
  requestAnimationFrame(animate);
}
function fail(e){
  window.problem=String(e.stack||e);
  if(host)host.postMessage({error:window.problem});else console.error(e);
}
async function boot(){
  // At the shoulder only the visible part of the original sleeve can
  // pass in front of the vest. Mask it once in bind space, then animate
  // it on the same arm bones. No translucent cross-fade over the strap.
  const shirt=manifest.parts.find(p=>p.id==='hoodie'),cover=new Image();
  cover.src=shirt.src;await cover.decode();
  for(const side of ['R','L']){
    const arm=manifest.parts.find(p=>p.id==='arm_'+side+'_sleeve');
    const img=new Image();img.src=arm.src;await img.decode();
    const canvas=document.createElement('canvas');
    canvas.width=img.width;canvas.height=img.height;
    const ctx=canvas.getContext('2d'),b=arm.bounds;
    ctx.drawImage(img,0,0);
    const coat=shirt.bounds;
    ctx.globalCompositeOperation='destination-out';
    ctx.drawImage(cover,coat.x-b.x,coat.y-b.y,coat.w,coat.h);
    const id=arm.id+'_front';
    manifest.parts.push({...arm,id,name:id,src:canvas.toDataURL(),nearArm:side});
    player.bindings[id]=player.bindings[arm.id];
  }
  // Reuse the pack's own forward shoe on the other ankle when walking
  // right. Keep the portrait and clothing fixed. The tail turns with the hips.
  const ankle=side=>{
    const b=manifest.parts.find(p=>p.id==='leg_'+side+'_sock').bounds;
    return b.x+b.w/2
  };
  const ankleAxis=player.panda?player.rest.shoeR[1]+player.rest.shoeL[1]:ankle('R')+ankle('L');
  for(const type of ['stride','lining']){
    const part=manifest.parts.find(p=>p.id==='shoe_L_'+type),id='shoe_R_'+type+'_walk';
    const img=new Image();img.src=part.src;await img.decode();
    const canvas=document.createElement('canvas');
    canvas.width=img.width;canvas.height=img.height;
    const ctx=canvas.getContext('2d');ctx.translate(img.width,0);ctx.scale(-1,1);ctx.drawImage(img,0,0);
    const b=part.bounds,[,,ly]=player.rest.shoeL,[,,ry]=player.rest.shoeR;
    manifest.parts.push({...part,id,name:id,reverseBoot:true,src:canvas.toDataURL(),
      bounds:{...b,x:ankleAxis-b.x-b.w,y:b.y-ly+ry}});
    player.bindings[id]={bone:'shoeR'}
  }
  await Promise.all([room.load(),fitTrousers(manifest,player)]);
  await Promise.all([renderer.loadRig(manifest,cfg), prepareTouch(manifest)]);
  draw();
  window.dragon={
    play(mode){player.choose(mode);paused=false},
    heading(right){player.nextRight=right!==requestedMirror},
    direction(right){
      requestedMirror=right;
      if(player.booth<.004) draw();
    },
    carry(hold,pull){player.hold=hold;player.pull=mirror?-pull:pull;paused=false},
    music(bpm){player.bpm=bpm},
    room(info){room.update(info)},
    unfollow(){player.cursor=null},
    composited(){return room.composite()},
    speak(level){player.voice=level},
    rest(perch,sleep){player.perch=perch;player.resting=sleep},
    react(action){player.respond(action)},
    pickAt,
    toggle(value){skeleton=value;overlay()},
    pause(value){paused=value},
    cursor(x,y,moved){
      ptr={x,y};
      if(moved)player.cursor={x:.88*Math.tanh((localX(x)/innerWidth-.5)*1.48),y:.76*Math.tanh((y/innerHeight-.38)*1.45),t:player.time};
      if(paused)draw();
    },
    tap(x,y){
      const action=player.wave>.05 && pickAt(x,y)==="hand"?null:room.hit(x,y);
      if(action){host?.postMessage({roomAction:action});return}
      const zone=pickAt(x,y);
      if(!zone)return;
      player.respond(({head:'pat',hand:'wave'})[zone]||zone);
      host?.postMessage({touch:zone});
      paused=false;
    },
    get status(){return {hands:['R','L'].map(side=>player.handPose(side)),cover:!!room.img,station:room.data.station??"",mode:player.current,time:player.time,layers:DRAGON_RIG.parts.length,room:player.desk,seated:player.booth,wave:player.wave,hx:player.hx,hy:player.hy,keys:player.tapKeys,keyColumns:player.keyPose.map(k=>k?.column??-1),request:player.request,
      bones:Object.keys(player.rest).length,points:player.points,gait:player.gait,depth:player.depth,ground:player.ground,blink:player.shut,smile:player.smile,listening:player.music}},
  };
  if(manual){
    window.dragon.seek=(t,bones=false)=>{
      if(t<player.time-.0001)throw Error('Capture times must increase');
      advance(t-player.time);skeleton=bones;draw();if(!bones)overlay();
      const status=window.dragon.status;
      const visible=renderer.parts.filter(p=>p.liveOpacity>.5).map(p=>p.meta.id);
      status.facing={mirrored:mirror,forearms:visible.filter(id=>id.startsWith('forearm_')),trailing:!!player.tailTip,heads:visible.filter(id=>id.startsWith('head_')),
        shoes:visible.filter(id=>/^shoe_[LR]($|_stride)/.test(id)),
        cuffs:visible.filter(id=>id.startsWith('shorts_'))};
      return status;
    };
    capture(stage,joints,window.dragon);
  }else if(window.probeMode){
    window.dragon.probeStep=advance;
    window.dragon.probeHit=(u,v)=>room.hit(innerWidth*u/1000,innerHeight*v/1000);
    window.dragon.resumeLive=()=>{requestAnimationFrame(animate)};
    window.dragon.sample=(seconds=0)=>{
      const previous=player.travel;advance(seconds);draw();
      const v=player.travel-previous;
      if(v>0)host.postMessage({travel:v*innerHeight*opts.zoom/1402});
      return (player.booth>.004?room.composite():stage).toDataURL('image/png').split(',')[1];
    };
  }else requestAnimationFrame(animate);
  if(host)host.postMessage({ready:true});
}
window.addEventListener('resize',()=>{if(window.dragon)draw()});
boot().catch(fail);
