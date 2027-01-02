import {prepareTouch,pick,lidCurve,wristEdges} from './touch.mjs';
import {capture} from "./capture.mjs";
import {Live2DWebGLRenderer} from 'studio/src/engine/webglRenderer.ts';
import {parseRigManifest} from 'studio/src/characters/parseRig.ts';
import {Room} from './room.mjs';
import {Player} from './motion.mjs';

const stage=document.querySelector('#stage'), joints=document.querySelector('#joints');
const manual=window.captureMode===true,host=window.webkit?.messageHandlers?.dragon;
const identity=window.payload.id??window.payload.card?.id;
const manifest=parseRigManifest(DRAGON_RIG,DRAGON_RIG.modelName);
const player=new Player(DRAGON_SKIN,window.persona);
// Extra poses live with the furniture. Do not change the 42-layer pack
// contract or put another character's clothes on an imported avatar.
const art=SEATED_ART;
const sleeve=window.payload.forearm??art.sleeves[identity==='paper-crane'?'dragon':identity];
player.deskSleeves=typeof sleeve==='string';
// Build a feathered swatch from the pack's own palette once. Draw it on
// the upper arm axis so only the internal portion of the cap is covered.
function elbowBlend(palette){
  const canvas=document.createElement('canvas');
  canvas.width=128;canvas.height=120;
  const ctx=canvas.getContext('2d');ctx.scale(2,2);
  const colour=(i,a=1)=>'rgba('+palette[i].join(',')+','+a+')';
  const skin=ctx.createLinearGradient(0,0,64,0);
  for(const [p,c] of [[.08,colour(1,0)],[.24,colour(2,.85)],[.35,colour(2)],[.78,colour(2)],[.935,colour(1)],[.965,colour(1,0)]]){
    skin.addColorStop(p,c)
  }
  ctx.fillStyle=skin;ctx.fillRect(0,0,64,60);
  ctx.globalCompositeOperation='destination-in';
  const fade=ctx.createLinearGradient(0,0,0,60);
  for(const [p,a] of [[0,0],[.35,1],[.85,1],[1,0]])fade.addColorStop(p,colour(2,a));
  ctx.fillStyle=fade;ctx.fillRect(0,0,64,60);
  return canvas.toDataURL()
}
for(const side of ['R','L']){
  const hand=manifest.parts.find(p=>p.id==='hand_'+side);
  const [,x,y]=player.rest['wrist'+side];
  const add=(id,src,w,h)=>{
    const dense=player.bare[side] && id.startsWith('forearm_'),joint=id.endsWith('_joint');
    // In the initial standing draw (before the first depth sort) the
    // forearm needs to cover the back edge of the open palm as well.
    const zIndex=side==='R' && (dense || joint)
      ?manifest.parts.find(p=>p.id==='hand_open').zIndex+(joint?2:1):hand.zIndex;
    manifest.parts.push({...hand,id,name:id,src,zIndex,bounds:{x:x-w/2,y:y-20,w,h},
      meshCols:joint?2:dense?20:10,meshRows:joint?2:dense?44:22});
    player.bindings[id]={bone:'wrist'+side}
  };
  add('hand_'+side+'_listen',art[side],side==='R'?96:80,side==='R'?104:124);
  if(player.deskSleeves)add('forearm_'+side,sleeve,156,246)
  if(player.deskSleeves && player.bare[side])add('arm_'+side+'_joint',elbowBlend(player.bindings['arm_'+side+'_sleeve'].bareForearm),64,60)
}
const room=new Room(stage,player,manifest);
const opts={zoom:.828,panX:.015,panY:-.128,showMesh:false};
const cfg={bangsShadow:{alpha:0,offsetY:0}};
// Override only Studio's avatar-specific mesh deformation pass. Keep its texture loading,
// UV grids, clipping, GL state and premultiplied-alpha compositing unchanged.
class DragonRenderer extends Live2DWebGLRenderer{
  shouldDeformFrame(){return true}
  deformPart(part){if(part.meta.id.startsWith('desk')){room.skin(part,opts)}else player.skin(part)}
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
  chains.push([player.rest.charm[0],'charm']);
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
let walking=false,mirror=false,seated=false,requestedMirror=false;
const localX=x=>mirror?innerWidth-x:x;
function pickAt(x,y){
  const r=stage.getBoundingClientRect(),k=size();
  return pick(renderer.parts,player.rest,player.bindings,561+(localX(x)/r.width-(1+opts.panX)/2)*stage.width/k,
      701+(y/r.height-(1-opts.panY)/2)*stage.height/k);
}
function draw(){
  room.position(opts);
  const turns=player.move>.16,atDesk=player.booth>.004;
  const flip=requestedMirror && !atDesk;
  if(flip!==mirror){
    mirror=flip;
    for(const c of [stage,joints])c.style.transform=flip?'scaleX(-1)':'';
  }
  if(turns!==walking || seated!==atDesk){
    seated=atDesk;
    walking=turns;
    const layer=id=>manifest.parts.find(p=>p.id===id).zIndex;
    const z=({meta})=>{
      if(seated){
        if(meta.id.startsWith('desk'))return meta.id==='desk'?100:101;
        if(meta.id==='cuff_R'||meta.id==='forearm_R')return 132;
        if(meta.id==='arm_R_joint')return 133;
        if(meta.id==='arm_L_joint')return 114;
        if(meta.id==='forearm_L')return 113;
        if(meta.id==='hand_open'||meta.id.startsWith('hand_R'))return 130+meta.zIndex/50;
        if(/^(arm_|hand_|cuff_)/.test(meta.id))return 110+meta.zIndex/50;
        if(meta.id==='head_hood'||/^(hair_|eye_|mouth_)/.test(meta.id))return 120+meta.zIndex/50;
        if(/^(lace_|bead_)/.test(meta.id))return 85;
      }
      if(!turns)return meta.id==='cuff_R'&&player.jacket ? layer('hand_open')+1:meta.zIndex;
      if(meta.id==='wing_L'||meta.id==='wing_R')return layer('leg_R_upper')-1;
      if(['arm_R_sleeve','hand_R','cuff_R'].includes(meta.id))return layer('leg_R_upper')-.5;
      if(['arm_L_sleeve','hand_L','cuff_L'].includes(meta.id))return layer('head_hood')-.5;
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
// Tint only the two shared listening poses, once, before both GL texture
// upload and hit-map generation. Preserve the original antialiased alpha.
async function tintListeningHand(side,palette){
  const part=manifest.parts.find(p=>p.id==='hand_'+side+'_listen');
  const image=new Image();image.src=part.src;await image.decode();
  const canvas=document.createElement('canvas');
  canvas.width=image.width;canvas.height=image.height;
  const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
  const pixels=ctx.getImageData(0,0,image.width,image.height),data=pixels.data;
  // Green separates ink, shaded folds and lit skin in the peach hand atlas.
  for(let i=0;i<data.length;i+=4){
    const g=data[i+1],k=g<155?0:1;
    const t=k===0?Math.max(0,(g-45)/110):Math.min(1.18,(g-155)/50);
    for(let c=0;c<3;c++)data[i+c]=palette[k][c]+(palette[k+1][c]-palette[k][c])*t
  }
  ctx.putImageData(pixels,0,0);part.src=canvas.toDataURL()
}
async function boot(){
  for(const side of ['R','L']){
    const palette=player.bindings['arm_'+side+'_sleeve'].bareForearm;
    if(palette)await tintListeningHand(side,palette)
  }
  if(!window.reelMode || window.payload.art)await room.load();
  await Promise.all([renderer.loadRig(manifest,cfg),prepareTouch(manifest)]);
  if(player.deskSleeves && player.bare.R){
    const edges=id=>wristEdges(manifest.parts.find(p=>p.id===id),player.rest.wristR);
    const palm=edges('hand_open'),shaft=edges('forearm_R');
    player.waveWidths=[-palm[1]/shaft[0],-palm[0]/shaft[1]];
  }
  player.lids={};
  for(const side of ['R','L']){
    const curve=kind=>lidCurve(manifest.parts.find(p=>p.id==='eye_'+side+'_'+kind));
    player.lids[side]={closed:curve('closed'),open:curve('lash')};
  }
  draw();
  window.dragon={
    play(mode){player.choose(mode);paused=false},
    heading(right){window.dragon.direction(right)},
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
      bones:Object.keys(player.rest).length,points:player.points,gait:{...player.gait,right:mirror},depth:player.depth,ground:player.ground,blink:player.shut,wink:player.wink,smile:player.smile,listening:player.music}},
  };
  if(manual){
    // Inspect alpha before a backdrop or desk can hide an empty or clipped capture.
    const sample=document.createElement('canvas'),n=256;
    sample.width=sample.height=n;
    const ctx=sample.getContext('2d',{willReadFrequently:true});
    function inkBounds(){
      ctx.clearRect(0,0,n,n);
      ctx.drawImage(stage,0,0,n,n);
      const {data}=ctx.getImageData(0,0,n,n);
      let left=n,top=n,right=-1,bottom=-1;
      for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(data[4*(y*n+x)+3]>=32){
        left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y)
      }
      return [left/n,top/n,(right+1)/n,(bottom+1)/n]
    }
    window.dragon.seek=(t,bones=false)=>{
      if(t<player.time-.0001)throw Error('Capture times must increase');
      advance(t-player.time);skeleton=bones;draw();if(!bones)overlay();
      const status=window.dragon.status;
      const visible=renderer.parts.filter(p=>p.liveOpacity>.5).map(p=>p.meta.id);
      status.facing={ink:inkBounds(),order:visible,bareForearms:player.deskSleeves?Object.keys(player.bare):[],mirrored:stage.style.transform==='scaleX(-1)',forearms:visible.filter(id=>id.startsWith('forearm_')),trailing:!!player.tailTip,heads:visible.filter(id=>id.startsWith('head_')),
        shoes:visible.filter(id=>/^shoe_[LR]($|_stride)/.test(id)),
        eyes:Object.fromEntries(renderer.parts.filter(p=>p.meta.id.startsWith('eye_')).map(p=>[p.meta.id,p.liveOpacity]))};
      return status;
    };
    if(!window.reelMode)capture(stage,joints,window.dragon,opts);
  }else if(window.probeMode){
    window.dragon.probeStep=advance;
    window.dragon.probeHit=(u,v)=>room.hit(innerWidth*u/1000,innerHeight*v/1000);
    window.dragon.resumeLive=()=>{requestAnimationFrame(animate)};
    window.dragon.sample=(seconds=0)=>{
      const previous=player.travel;advance(seconds);draw();
      const v=player.travel-previous;
      if(v>0)host.postMessage({travel:v*innerHeight*opts.zoom/1402});
      let image=player.booth>.004?room.composite():stage;
      if(mirror){
        image=document.createElement('canvas');image.width=stage.width;image.height=stage.height;
        const ctx=image.getContext('2d');ctx.setTransform(-1,0,0,1,image.width,0);ctx.drawImage(stage,0,0);
      }
      return image.toDataURL('image/png').split(',')[1];
    };
  }else requestAnimationFrame(animate);
  if(host)host.postMessage({ready:true});
}
window.addEventListener('resize',()=>{if(window.dragon)draw()});
boot().catch(fail);
