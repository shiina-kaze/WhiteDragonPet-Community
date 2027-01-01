// The clock can be stepped identically by the desktop player and by the offline movie exporter.
import {Live2DPhysicsEngine} from 'studio/src/engine/physics.ts';
import {createDefaultParams} from 'studio/src/types/live2d.ts';

const {sin,cos,hypot,sqrt,PI,atan2}=Math, tau=2*PI;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(x,b));
export const ease=(a,b,x)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u)};
const blend=(a,b,f)=>a+(b-a)*f;
const bell=(x,a,b,c,d)=>ease(a,b,x)*(1-ease(c,d,x));
const at=(m,x,y)=>[m[0]*x+(m[4]??-m[1])*y+m[2],m[1]*x+(m[5]??m[0])*y+m[3]];
function rotate(m,x,y,angle,dx=0,dy=0){
  const a=m[0]*cos(angle)-m[1]*sin(angle), b=m[1]*cos(angle)+m[0]*sin(angle);
  const [u,v]=at(m,x+dx,y+dy);
  return [a,b,u-a*x+b*y,v-b*x-a*y];
}
const identity=[1,0,0,0];
const hipRise=74;
const simulation={enabled:true,hairStiffness:1.05,hairDamping:1,eyeJellyIntensity:0,clothIntensity:.84,
  earBounce:0,bustIntensity:0,bustSoftness:1,breathEnabled:true,breathSpeed:.91,breathAmp:.98,
  autoBlink:false,blinkInterval:3.2,ledPulse:false};
const playlist=[[0,'idle'],[1.45,'wave'],[5.25,'pat'],[7.6,'walk'],[12.2,'run'],[16.1,'fly'],[22.05,'idle']];
export const duration=24.5;
// Three-quarter gait. One unit of phase is one full cycle of a single foot.
// The virtual camera tracks the pelvis. During support, the sole moves opposite
// the camera at the same speed. Its return arc has matching horizontal velocity.
function stride(u,run,span,claude){
  const stance=.606-.218*run;
  const swing=clamp((u-stance)/(1-stance));
  const along=span*((u-ease(0,1,swing))/stance-.5);
  const push=bell(u,stance*.73,stance+.015,stance+.075,stance+.245);
  const heel=1-ease(0,.081,u)+ease(.866,1,u);
  const high=bell(swing,0,.344,.386,1);
  if(claude){
    // The high top's pivot is above the heel, not at the middle of the sole.
    // Keep the contact point planted as the shoe rolls onto the toe.
    const roll=(.092+.036*run)*heel-(.22+.19*run)*push+.047*high;
    const px=roll<0?-120:57,py=roll<0?150:139;
    const contact=1-ease(0,.25,swing)+ease(.82,1,swing);
    const dx=contact*(px*(1-cos(roll))+py*sin(roll)),dy=px*sin(roll)-py*(1-cos(roll));
    return {along:along+dx,lift:(36+26*run)*high+dy,roll,stance,swing,forward:-cos(tau*(u-.035))};
  }
  const roll=(.126+.06*run)*heel-(.30+.265*run)*push+.075*high;
  // The heel rises around a planted toe. The next contact rocks from heel to sole.
  const rock=Math.max(-roll*98,roll*62,0);
  const lift=(34+23*run)*high+rock;
  return {along,lift,roll,stance,swing,forward:-cos(tau*(u-.048))};
}
export class Player {
  constructor(skeleton,persona,claude=false,panda=false){
    this.panda=panda;
    this.claude=claude;
    this.right=false;this.nextRight=false;this.drive=0;
    this.jacket=persona==='gemini'||persona==='deepseek';
    this.star=persona==='gemini';
    this.offset=panda?.79:persona==='gemini'?1.7:persona==='deepseek'?3.1:0;
    this.tailRate=panda?1.74:persona==='gemini'?2.42:persona==='deepseek'?1.49:2.08;
    this.tilt=panda?.012:persona==='gemini'?.031:persona==='deepseek'?.012:.018;
    // The observatory has a low brass ledge, the hull a recessed rail.
    this.seatedAnkle=persona==='gemini'?16:persona==='deepseek'?34:31;
    this.rest=skeleton.bones;
    // Register the shoulders to the shared seated pose. Longer-legged designs
    // lower the pelvis further instead of stretching their forearms to the desk.
    const {shoulderR,shoulderL,kneeR,kneeL,shoeR,shoeL}=this.rest;
    this.seatDrop=Math.max(0,612-(shoulderR[2]+shoulderL[2])/2);
    this.footSupport=clamp(this.seatDrop/68);
    this.clearance=clamp((shoeR[2]+shoeL[2]-kneeR[2]-kneeL[2])/2-112,0,74);
    this.longShin=ease(0,65,this.clearance);
    this.tailSide=1;
    this.tailTip=skeleton.trailingTip??(panda?[764,568]:null);
    // Limit the extra reach of long sleeves, using the original trio as reference.
    const reach=(this.rest.wristR[2]+this.rest.wristL[2]-shoulderR[2]-shoulderL[2])/2;
    this.armRange=1-clamp((reach-273)/160,0,.25);
    this.bindings={...skeleton.bindings};
    this.physics=new Live2DPhysicsEngine();
    this.p=createDefaultParams();
    this.matrices={}; this.points={}; this.depth={}; this.gait={};this.travel=0;
    this.time=0; this.epoch=0; this.mode='demo'; this.current='idle'; this.local=0;
    this.move=0; this.run=0; this.phase=0; this.wave=0; this.pat=0; this.fly=0;
    this.gesture=null; this.stop=null; this.flick=-10; this.gx=0; this.gy=0; this.hx=0;this.hy=0;
    this.drag=0;this.hold=false;this.swing=0;this.pull=0;this.music=0;this.bpm=0;this.beatPhase=0;this.beatRate=0;this.voice=0;this.talk=0;
    this.lean=0;this.deskSleeves=true;this.desk='none';this.seatTime=0;this.booth=0;this.office=0;this.typing=0;this.review=0;this.request=false;this.tapKeys=[0,0];this.keyPose=[null,null];
    this.sit=0;this.perch=false;this.drowse=0;this.resting=false;this.cursor=null; this.landing=-10; this.lift=-10;
    this.blinkTimes=[1.03,3.41,5.26,7.21,7.53,10.94,14.63,16.39,19.84,22.66];
    this.step(0);
  }
  choose(mode) {
    this.gesture=null;this.mode=mode;this.epoch=this.time;
    if(mode!=='demo' && this.current===mode)this.local=0;
  }
  respond(action) {
    if(action==='tail'){this.flick=this.time;return}
    this.gesture={action,start:this.time};
  }
  bone(name,a=0,dx=0,dy=0){
    const [parent,x,y]=this.rest[name];
    const m=rotate(parent?this.matrices[parent]:identity,x,y,a,dx,dy);
    this.matrices[name]=m;
    this.points[name]=at(m,x,y);
  }
  segment(name,x0,y0,x1,y1,x2,y2,x3,y3){
      const len=hypot(x1-x0,y1-y0),u=(x1-x0)/len,v=(y1-y0)/len;
      const out=hypot(x3-x2,y3-y2),p=(x3-x2)/out,q=(y3-y2)/out;
      const foreshorten=out/len;
      const a=p*u*foreshorten+q*v,b=q*u*foreshorten-p*v;
      const c=p*v*foreshorten-q*u,d=q*v*foreshorten+p*u;
      this.matrices[name]=[a,b,x2-a*x0-c*y0,y2-b*x0-d*y0,c,d];
      this.points[name]=[x2,y2];
  }
  // The near keycaps are centered at y=618.5 in the 1000px desk plane.
  // Alternate the index and middle fingers. Position the wrist behind their
  // knuckles so only the tapping finger reaches the active key.
  keyStroke(r,phase,strike){
    const side=r?1:-1,middle=.5-.5*this.typing*cos(phase/2);
    const angle=-side*.205;
    const dx=side*blend(25.5,1.6,middle),dy=blend(64.5,60,middle);
    const column=blend(r?4:7,r?3:8,middle);
    const x=561+(384+21*column-521.5)*1.402/.76;
    const y=701+(618.5-511.5)*1.402/.76;
    const bend=9*strike;
    const wx=x-dx*cos(angle)+(dy+bend)*sin(angle);
    const wy=y-dx*sin(angle)-(dy+9)*cos(angle)-4*(1-strike);
    return {angle,wx,wy,middle,bend,column:Math.round(column)}
  }
  // The upper arms point forward in the desk pose. Project length along the
  // sleeve grain, preserving the full padded cross section and cuff overlap.
  seatedArm(side,amount,rock,reach){
    const r=side==='R',sgn=r?1:-1;
    const [a,b,f]=['shoulder','elbow','wrist'].map(n=>n+side);
    const [,ax,ay]=this.rest[a],[,bx,by]=this.rest[b],[,fx,fy]=this.rest[f];
    const [x,y]=this.points[a];
    const [oldX,oldY]=this.points[b],[oldU,oldV]=this.points[f];
    const office=this.office;
    const roll=sin(this.time*1.81+(r?0:2.1));
    const key=this.keyPose[r?0:1];
    const rest=ease(0,1,this.lean),prop=r&&this.deskSleeves?rest:0;
    const ex=blend(x-sgn*blend(76+3*roll,73,office),r?355:731,rest);
    const ey=blend(778+3*roll, r?815:804,rest);
    const wx=blend((r?402:610)+sgn*4*roll,key.wx,office);
    const wy=blend((r?841:856)+2*roll+rock*3,key.wy,office);
    // Lift the hand on an arc above the keys. Straight interpolation between
    // opposite forearm directions folds the sleeve flat mid-gesture.
    const swing=sin(this.time*6.8-.65),lift=reach*(2-reach);
    const elbowX=blend(ex,x-137+4*swing,reach),elbowY=blend(ey,y+57+5*swing,reach);
    // Place the knuckles just beneath the cheek in moving head space.
    const [cx,cy]=at(this.matrices.head,this.star?426:418,Math.round(this.rest.jaw[2]+(this.star?69:67)));
    const bend=blend(atan2(wy-ey,wx-ex),atan2(cy-ey,cx-ex),prop);
    const angle=blend(bend,-1.66+.16*swing,reach);
    const length=blend(blend(hypot(wx-ex,wy-ey),hypot(cx-ex,cy-ey),prop),104,reach);
    const kx=blend(oldX,elbowX,amount),ky=blend(oldY,elbowY,amount);
    const tx=blend(oldU,elbowX+cos(angle)*length,amount);
    const ty=blend(oldV,elbowY+sin(angle)*length,amount);
    const m=this.matrices[f];
    this.segment(a,ax,ay,bx,by,x,y,kx,ky);
    this.segment(b,bx,by,fx,fy,kx,ky,tx,ty);
    const handAngle=blend(blend(blend(r?-.61:1.48,key.angle,office),-2.84,prop),
      -3.13+.35*sin(this.time*6.8-1.19),lift);
    const start=atan2(m[1],m[0]),delta=handAngle-start;
    const size=1-amount*(.035+.015*reach)*(1-office*(1-lift)),turn=start+atan2(sin(delta),cos(delta))*amount;
    this.matrices[f]=rotate([size,0,tx-size*fx,ty-size*fy],fx,fy,turn);
    this.points[f]=[tx,ty];
  }
  // Two-link solve. The foot target is in world space, independent of hip sway and body rotation.
  leg(side,tx,ty,roll){
    const [a,b,f]=['thigh','knee','shoe'].map(n=>n+side);
    const [,ax,thighY]=this.rest[a],[,bx,by]=this.rest[b],[,fx,fy]=this.rest[f];
    // The side-view hip is inside the shorts above the visible leg cut.
    const ay=thighY-hipRise*this.move;
    const far=(side==='R')!==this.right;
    // Project the far hip onto the same receding ground plane as the far foot.
    // Raising only the ankle would leave the load-bearing knee permanently bent.
    const depth=this.longShin*this.move;
    const m=this.matrices.hips,[x,y]=at(m,ax+(side==='R'?1:-1)*(24+35*this.longShin)*this.move,ay-(far?18:0)*depth);
    const r1=hypot(bx-ax,by-ay),r2=hypot(fx-bx,fy-by);
    // Ease into full extension. Hard-clamping a straight knee makes its
    // bend rate singular and causes a one-frame kick at heel contact.
    const target=hypot(tx-x,ty-y),limit=r1+r2-.001,soft=(.26-.15*this.longShin)*r2*this.move;
    const dist=target>limit-soft && soft>0 ?
      limit-soft*Math.exp(-(target-limit+soft)/soft) : clamp(target,Math.abs(r1-r2)+.01,limit);
    // Most knee flexion is toward the camera in this front view. Solve the actual
    // 3-D triangle and project each segment onto the image, keeping its width.
    const along=(dist*dist+r1*r1-r2*r2)/(2*dist);
    const radius=sqrt(Math.max(0,r1*r1-along*along));
    const bend=side==='R'?1:-1;
    const flex=ease(12,80,fy-ty-(far?18:0));
    const projection=blend(.65+.09*this.run,.39+.16*flex+.10*this.run,this.longShin);
    const sideways=radius*blend(bend*(.14+.078*this.fly),(this.right?-1:1)*projection,this.move);
    const ux=(tx-x)/target,uy=(ty-y)/target;
    const kx=x+ux*along-uy*sideways,ky=y+uy*along+ux*sideways;
    this.depth[b]=sqrt(Math.max(0,radius*radius-sideways*sideways));
    this.segment(a,ax,ay,bx,by,x,y,kx,ky);
    this.segment(b,bx,by,fx,fy,kx,ky,tx,ty);
    // Perspective at the feet. The far sneaker sits on a slightly higher ground line.
    const size=1-this.move*(far?.086:.035)-.08*this.booth;
    this.matrices[f]=rotate([size,0,tx-size*fx,ty-size*fy],fx,fy,roll);
    this.points[f]=[tx,ty];
  }
  step(dt){
    this.time+=dt;
    const t=this.time, cycle=(t-this.epoch)%duration, demo=this.mode==='demo';
    const command=demo?playlist.findLast(([start])=>cycle>=start)[1]:this.mode;
    // Change lead at rest. A reversal during a step finishes the support phase first.
    if(this.move<.02 && (!this.stop||this.local>=.53))this.right=this.nextRight;
    const turning=this.right!==this.nextRight && (command==='walk'||command==='run');
    const requested=turning || (this.seatTime>0 && command!=='idle')?'idle':command;
    const dir=this.right?-1:1;
    const stopping=(this.current==='walk'||this.current==='run')&&requested!=='walk'&&requested!=='run';
    // Finish the current stride before turning the hips back toward the viewer.
    // A crossed silhouette is valid in profile, but twisting to frontal here knots the legs.
    const mode=stopping && this.points.shoeL[0]-this.points.shoeR[0]<120 ? this.current : requested;
    if(this.current!==mode){
      // After reversing at a screen edge, start with the far foot leading.
      if(this.move<.16 && (mode==='walk'||mode==='run'))this.phase=0;
      this.stop=null;
      if(stopping){
        const r=this.points.shoeR,l=this.points.shoeL;
        this.stop={R:r,L:l,first:r[1]<l[1]?'R':'L',center:this.ground.x,
          angleR:atan2(this.matrices.shoeR[1],this.matrices.shoeR[0]),
          angleL:atan2(this.matrices.shoeL[1],this.matrices.shoeL[0])};
      }
      if(this.current==='fly')this.landing=t;
      if(mode==='fly')this.lift=t;
      this.current=mode;this.local=0;
    }
    this.local+=dt;
    const local=this.local;
    const age=t-(this.gesture?.start??-10),action=this.gesture?.action;
    const react=name=>action===name?bell(age,0,.19,.54,1.19):0;
    const wing=react('wing')*(.4+.6*sin(age*15)),shake=react('horn')*sin(age*16);
    const bounce=react('body')*(.55-.45*cos(age*10)),wink=react('cheek'),jingle=react('charm')*sin(14*age);
    if(age>3.5)this.gesture=null;
    const onWave=this.gesture?.action==='wave',onPat=this.gesture?.action==='pat';
    const wtime=onWave?t-this.gesture.start:local%3.65, ptime=onPat?t-this.gesture.start:local%3.1;
    if((onWave && wtime>3.5)||(onPat && ptime>2.1))this.gesture=null;
    const smooth=(v,target,speed)=>blend(v,target,1-Math.exp(-speed*dt));
    this.drag=smooth(this.drag,+this.hold,10);
    this.swing=smooth(this.swing,this.hold?this.pull:0,9);
    this.pull*=Math.exp(-dt*6);
    const listening=this.bpm>0 && !this.hold && !this.resting && !this.gesture && mode==='idle' && this.voice===0;
    // Accumulate the tempo so an updated BPM cannot jump the pose. Fast tracks feel better at half time.
    if(this.bpm>0){
      const rate=this.bpm>128?this.bpm/2:this.bpm;
      this.beatRate=this.beatRate ? smooth(this.beatRate,rate,2) : rate;
    }
    this.beatPhase=(this.beatPhase+tau*dt*this.beatRate/60)%(tau*8);
    this.music=smooth(this.music,+listening,listening?1.65:3.3);
    this.talk=smooth(this.talk,this.voice,this.voice>this.talk?27:15);
    // Both rooms share the same seated pelvis and occlusion plane. Only the hands and gaze change.
    // Uncross both ankles and finish the last step before taking a seat.
    const settle=command==='idle' && mode==='idle' && this.move<.06 && this.fly<.03 && (!this.stop || local>=.53);
    const sitting=settle && this.desk!=='none';
    this.seatTime=clamp(this.seatTime+dt*(sitting ? 1/.58 : -1/.48));
    this.booth=ease(0,1,this.seatTime);
    this.office=Math.min(this.booth,smooth(this.office,+(sitting && this.desk==='work'),6));
    this.lean=clamp(this.lean+dt*(sitting && this.desk==='listen'?1/.55:-1/.44));
    this.review=smooth(this.review,+this.request,8);
    const desk=this.booth,work=this.office,read=this.review;
    const cycleAtDesk=(t+this.offset)%9.7;
    const writing=bell(cycleAtDesk,0,.48,3.2,3.6)+bell(cycleAtDesk,4.3,4.6,7.35,7.75);
    this.wave=smooth(this.wave,(onWave||(!onPat&&mode==='wave'))?bell(wtime,0,.61+.16*desk,2.65-.14*desk,3.37):0,14);
    // A small residual wave still carries the fingertips above the keycaps.
    // Wait until the hands are down, including when entering from the music room.
    const atKeyboard=this.desk==='work'?ease(.955,.995,work)*(1-ease(.003,.018,this.wave)):0;
    this.typing=atKeyboard*writing*(this.request?0:1-read);
    this.sit=smooth(this.sit,+this.perch,5);
    this.drowse=smooth(this.drowse,+this.resting,4);
    const drag=this.drag,sway=this.swing,seat=Math.max(this.sit,desk),sleep=this.drowse;
    const bar=this.beatPhase;
    const feel=this.music*(1-this.move)*(1-sleep)*(1-drag);
    const nod=feel*(.77+.23*cos(.5*bar))*((1+cos(bar))*.5)**2;
    const rock=feel*sin(.5*bar-.58),after=feel*sin(.5*bar-1.57);
    const loadBeat=feel*(.5+.5*cos(bar-.63));
    this.pat=smooth(this.pat,(onPat||(!onWave&&mode==='pat'))?bell(ptime,0,.29,1.31,1.92):0,12);
    const airborne=mode==='fly'?ease(.27,.76,t-this.lift):0;
    this.fly=smooth(this.fly,airborne,mode==='fly'?21:7);
    this.drive=smooth(this.drive,Number(mode==='walk'||mode==='run'),15);
    this.move=smooth(this.move,this.drive,8.6);
    this.run=smooth(this.run,Number(mode==='run'),6);
    const wave=this.wave,pat=this.pat,fly=this.fly,walk=this.move,run=this.run;
    const pre=mode==='fly'?bell(local,0,.25,.28,.55):0;
    const land=bell(t-this.landing,.23,.43,.45,.86);
    const wingPower=mode==='fly'?ease(.04,.5,local):fly;
    const snap=t-this.flick;
    const flick=Math.exp(-snap*1.95)*sin(snap*13);
    if(walk>.001)this.phase+=dt*(.815+.55*run)*tau;
    else this.phase=0;
    const phase=this.phase, pace=sin(phase-.17);
    const u=(phase/tau+.5)%1;
    const span=174+53*run;
    const near=stride(u,run,span,this.claude),far=stride((u+.5)%1,run,span,this.claude);
    const [left,right]=this.right?[far,near]:[near,far];
    if(!turning && !this.stop)this.travel+=dt*walk*span*(.815+.55*run)/left.stance;
    this.gait={phase:(u+(this.right?.5:0))%1,walk,run,travel:this.travel,stance:left.stance,right:this.right};
    const beat=4.1*t,flap=12.3*t;
    const mood=t+this.offset;
    const actionLook=demo?sin(t*1.7)*.43-.42*wave:.12*sin(mood*2.35)+.15*sin(mood*.89);
    // The pupils find the pointer first. The neck follows a smaller, slower, rate-limited arc.
    const focus=this.cursor?(1-ease(1.05,2.65,t-this.cursor.t))*(this.panda?1-.8*walk:1):0;
    // The eyes can anticipate the pending change of support before the next step.
    const glance=this.panda&&this.nextRight!==this.right ? (this.nextRight?.64:-.64) : actionLook;
    const lookX=blend(glance,dir*(-.64+.045*sin(t*1.2)),walk);
    const deskX=work*(-.57+.15*sin(3*t)+read*.56)+(desk-work)*.4*sin(t*.73);
    const deskY=work*(.24+.46*writing-.62*read)+(desk-work)*(.32+.16*cos(t*.72));
    const passiveX=lookX*(1-desk)+deskX,passiveY=(.23*cos(t*1.39)-.22*fly)*(1-desk)+deskY;
    const targetX=blend(passiveX,this.cursor?.x??0,focus),targetY=blend(passiveY,this.cursor?.y??0,focus);
    this.gx=smooth(this.gx,targetX,this.cursor?11:17);this.gy=smooth(this.gy,targetY,this.cursor?11:17);
    const follow=(old,eye)=>{
      if(!this.cursor)return smooth(old,eye,5.4);
      const next=smooth(old,eye*(1-.53*focus),3.05);
      return old+clamp(next-old,-dt*1.05,dt*1.05);
    };
    this.hx=follow(this.hx,this.gx);this.hy=follow(this.hy,this.gy);
    const blink=this.blinkTimes.reduce((k,bt)=>Math.max(k,bell(mood%duration,bt,bt+.066,bt+.094,bt+.211)),0);
    this.shut=Math.max(blink,ease(.33,.92,pat),sleep);this.wink=wink;
    this.smile=clamp(this.talk*.82+wink+.85*bounce+.45*Math.abs(wing)+.94*wave+.74*pat+.49*fly+.4*run);
    const p=this.p;
    p.ParamEyeLOpen=p.ParamEyeROpen=1-this.shut;
    p.ParamEyeBallX=this.gx;p.ParamEyeBallY=-this.gy;
    p.ParamAngleX=17*this.hx;p.ParamAngleY=-10*this.hy+pat*5;
    p.ParamAngleZ=5.2*this.hx+wave*5.4-pat*8+walk*pace*.55;
    p.ParamBodyAngleX=walk*(pace*2-9);p.ParamBodyAngleY=fly*7;
    p.ParamBodyAngleZ=.71*pace*walk-3*wave;
    const phys=this.physics.update(dt,p,simulation,false);
    this.params=phys;
    const breath=phys.ParamBreath-.5;
    const feet=[{side:'R',...right},{side:'L',...left}];
    let x=8*rock+dir*walk*7*pace+fly*31*sin(t*2.11)+wave*12+sin(t*1.34)*4*(1-walk);
    if(this.stop)x=blend(this.stop.center,x,ease(0,mode==='fly'?.65:.53,local));
    const up=fly*(161+18*sin(beat-.5)+5*sin(flap-.6));
    // A short compression after heel strike, then the pelvis vaults over the planted leg.
    const load=.5+.5*cos(phase*2-.82);
    const jump=run*18*(1-load);
    const compression=4+15*load+run*(5+9*load)-this.longShin*(9+5*load)*(1-run);
    const y=2+2.4*breath+pre*32+land*26+walk*compression-jump-up+pat*11+15*bounce+4*loadBeat+70*seat+this.seatDrop*desk+25*sleep;
    this.ground={x,up:up+jump};
    const hipAngle=.016*dir*walk*pace+.009*sin(t*1.25)+.021*fly*sin(beat);
    this.bone('hips',hipAngle+.052*sway,x+17*sway,y);
    this.bone('chest',-.013*sin(t*1.25)-.04*wave-.06*bounce-.013*rock-.06*seat+.046*desk+dir*walk*(.041+.052*run-.021*pace)+.035*fly*sin(beat-.54),
      -(9+.16*this.clearance)*dir*walk,-7*breath+3*pat);
    this.bone('neck',.029*this.hx+.018*pat,5*this.hx,1+5*this.hy+4*pat);
    this.bone('head',-.102*ease(0,1,this.lean)*(1-wave)+.054*this.hx+this.tilt*sin(mood*2.05)+.117*wave-.127*pat+.125*wink+.092*shake+.016*nod+.015*rock+.117*sleep-.05*sway+dir*walk*(-.012-.034*run+.009*sin(phase-.53))
      +.024*fly*sin(beat-.9),2*this.hx+5*shake,3*this.hy+8.5*nod+work*(6*writing+2.4*sin(t*3.1)-read*13)+11*sleep+2*pat*sin(7*t)+3.4*run*cos(2*phase-.6));
    const forelock=.25*shake+.15*phys.ParamAhoge+.045*sin(3.35*t)+.062*walk*sin(2*phase-.94)+.095*fly*sin(beat-1);
    this.bone('curl',forelock*(this.claude?.17:1));
    this.bone('jaw',0,0,1.4*this.smile);
    this.bone('gaze',0,6.8*this.gx,4.4*this.gy);
    this.bone('charm',.48*jingle+.08*sin(2.3*t)+walk*(-.18+.15*sin(phase-1))+.15*fly*sin(beat-.79)+phys.ParamRibbonSway*.12);
    const tail=.038*after+.077*sin(this.tailRate*mood)+.045*phys.ParamTailSway;
    const weight=this.panda?.56:1;
    this.bone('tail1',weight*(tail+.08*walk*sin(phase-.56)+.093*fly*sin(beat-1.1)-.077*wave-.14*pat+.32*flick));
    this.bone('tail2',weight*(.043*feel*sin(.5*bar-2.2)+.126*sin(this.tailRate*mood-.74)+.10*walk*sin(phase-1.37)+.107*fly*sin(beat-1.78)+.42*flick));
    this.bone('tail3',weight*(.052*feel*sin(.5*bar-2.9)+.165*sin(this.tailRate*mood-1.42)+.12*walk*sin(phase-2)+.17*fly*sin(beat-2.45)+.4*flick));
    if(this.tailTip){
      // Swing the curl through the space behind the pelvis at a reversal.
      // Rotate only the tail chain. Both tail textures share the same transform.
      const target=sitting?1:dir*Math.sign(this.rest.tail2[1]-this.rest.hips[1]);
      this.tailSide+=clamp(target-this.tailSide,-dt*6.5,dt*6.5);
      const side=sin(this.tailSide*PI/2),width=side*(1+.65*(1-Math.abs(side)));
      const offset=this.points.hips[0]*(1-width)+(side-width)*(this.rest.tail2[1]-this.rest.hips[1]);
      for(const name of ['tail1','tail2','tail3']){
        const [a,b,x,y]=this.matrices[name];
        const m=[width*a,b,width*x+offset,y,-width*b,a];
        this.matrices[name]=m;
        this.points[name]=at(m,...this.rest[name].slice(1))
      }
    }
    for(const {side,along,lift,roll,forward,swing:pass} of feet){
      const r=side==='R',sign=r?1:-1,opp=r?0:PI;
      this.bone('eye'+side);
      const pulse=.041*sin(mood*2.65+.2*opp)+.073*wave*sin(6.9*t)+.04*walk*sin(phase*2-.5);
      this.bone('wing'+side,sign*(pulse+wingPower*(.29+.5*sin(flap))+.12*pat-.12*land+.49*wing+.18*drag+.037*loadBeat));
      this.bone('fan'+side,sign*(pulse*.49+.25*wing+wingPower*(.085+.34*sin(flap-.83))));
      const cord=.058*sin(2.26*t+.15*opp)+walk*(-.085+.07*sin(phase-.77))+.11*fly*sin(beat-.9)
        +.21*phys.ParamRibbonSway-.086*wave+.31*jingle;
      this.bone('cord'+side,cord);
      this.bone('bead'+side,.45*cord+.11*walk*sin(phase-1.48));
      const reach=r?wave:0;
      // Counter-swing. Cancel the splay of the standing pose before adding the
      // sagittal shoulder rotation. The near arm passes over the pouch.
      const loose=.018+.031*sin(2*t+.35*opp)+.019*breath;
      const relaxed=sign*(loose+.35*drag+.16*bounce+.022*loadBeat+.017*sign*after+.17*seat+fly*(.61+.111*sin(beat-.7+opp))+pat*.17+pre*.15+land*.11);
      const back=r!==this.right;
      const swing=dir*((back?-.36:.215)-.091-.16*run+forward*(.37+.27*run))*this.armRange;
      const arm=blend(relaxed,swing,walk);
      // Bend at the elbow rather than sliding the hand across the tabletop.
      const keyPhase=23*t+1.14*sin(4.5*t)+opp;
      const beatKey=.5+.5*cos(keyPhase);
      const strike=this.typing*beatKey**2;
      this.tapKeys[r?0:1]=strike;
      this.keyPose[r?0:1]=desk>.001?this.keyStroke(r,keyPhase,strike):null;
      const resting=sign*(r?.19:.07)+sign*.026*sin(t*1.8+opp);
      const upper=blend(arm,resting+sign*(.12*work+.05*strike),desk);
      const raise=this.jacket?.855:1.055;
      this.bone('shoulder'+side,blend(upper,raise+.074*sin(t*6.8),reach),
        dir*walk*((back?13:-29)-12*forward),walk*(back?-6:-4));
      const elbow=blend(sign*(.02+.033*sin(t*2.37+.2*opp)+.08*fly),
        dir*(.27+.112*forward+run*(.58+.14*forward))*this.armRange,walk);
      this.bone('elbow'+side,blend(blend(elbow,-sign*((r?1.21:1.08)+.36*work-.095*strike+.033*sin(t*2+opp)),desk),(this.jacket?1.82:1.61)+.193*sin(t*6.8-.65),ease(.10,.98,reach)));
      this.bone('wrist'+side,sign*(.032*sin(2.39*t)+.12*fly*sin(beat-1.62))
        +sign*desk*(1-reach)*(.11-.12*strike+.05*nod)+walk*(-.07*dir+.14*sin(phase+opp-.64)-dir*(1-this.armRange)*(.9+2.9*run)*ease(-.38,.88,forward))+reach*(.19+.285*sin(t*6.8-1.19)));
      if(desk>.001)this.seatedArm(side,desk,rock,reach);
      const [,fx,fy]=this.rest['shoe'+side];
      const kick=.5+.5*sin(beat-1.22+opp);
      const track=(this.rest.shoeL[1]+this.rest.shoeR[1])/2-sign*(19.5-14*this.longShin);
      let tx=blend(fx,track+dir*along,walk)+fly*(x-sign*(23+kick*24));
      let ty=fy-walk*(lift+(back?(this.claude?25:16):0))-up-fly*(13+33*kick);
      let ankle=sign*fly*(.13+.19*kick)+dir*walk*roll;
      // Clear the supporting shoe late in the return, without a high marching
      // kick. Keep the travel and the horizontal speed of contact unchanged.
      const arc=bell(pass,.12,.46,.64,1);
      ty-=walk*this.clearance*((back?.045:0)+arc*((back?.09:.72)+.15*run));
      if(this.stop){
        const [lastX,lastY]=this.stop[side];
        ankle=blend(this.stop['angle'+side],ankle,ease(0,.18,local));
        if(mode==='fly'){
          // Set the lifted foot down before crouching. The supporting shoe keeps its
          // last world coordinate until both feet leave the ground.
          const release=ease(.27,.68,local);
          tx=blend(lastX,tx,release);
          ty=fy-(fy-lastY)*(1-ease(0,.18,local))-up-fly*(13+33*kick);
        }else{
          const settle=clamp((local-(side===this.stop.first?0:.25))/.28);
          const step=sin(settle*PI)**2;
          tx=blend(lastX,fx,ease(0,1,settle));
          ty=blend(lastY,fy,ease(0,1,settle))-Math.min(20,Math.abs(lastX-fx)*.5)*step;
        }
      }
      tx+=-33*sway-sign*(drag*20+seat*14);
      ty-=drag*(32+17*sin(t*6+opp))+seat*19;
      ankle+=sign*(.22*drag+.19*seat);
      const swingFoot=desk*(1-work)*(.17+.83*feel)*sin(bar*.5+opp-.8);
      tx+=desk*(sign*7+5*sin(t*1.43+opp));ty+=desk*(this.seatedAnkle-9-3*cos(t*1.7+opp))-12*swingFoot;
      ankle+=desk*(-sign*.12+.05*sin(2.15*t+opp))+.11*swingFoot;
      tx+=desk*sign*this.seatDrop*.28;
      // At the low wooden footrest the right toe stays grounded while
      // the free foot can mark the beat. Keep the ankle above the sole.
      if(this.footSupport){
        const restY=r?1257:1253;
        ty=blend(ty,restY-(r?0:8*(1-work)*feel*(1+sin(bar*.5-.8))),desk*this.footSupport);
        ankle=blend(ankle,sign*.023-.02+(r?0:.07*swingFoot),desk*this.footSupport);
      }
      this.leg(side,tx,ty,ankle);
      this.points['toe'+side]=this.claude?
        at(this.matrices['shoe'+side],fx+dir*(back?-85:blend(85,-120,walk)),fy+150):
        at(this.matrices['shoe'+side],fx+dir*(back?-92:blend(41,-92,walk)),1330);
      this.points['wingTip'+side]=this.panda?at(this.matrices['shoulder'+side],r?381:665,613):at(this.matrices['fan'+side],r?196:908,r?704:691);
      const [,wristX,wristY]=this.rest['wrist'+side],wrist=this.matrices['wrist'+side];
      const key=this.keyPose[r?0:1];
      if(this.handPose(side)==='keys'){
        const u=sign*blend(25.5,1.6,key.middle),v=blend(64.5,60,key.middle)+key.bend;
        this.points['hand'+side]=at(wrist,wristX,wristY+38);
        this.points['tip'+side]=at(wrist,wristX+u,wristY+v);
      }else{
        const spread=1-desk*(1-ease(.18,.6,reach));
        this.points['hand'+side]=at(wrist,wristX+(r?-12:-3)*spread,wristY+blend(37,78,spread));
        delete this.points['tip'+side]
      }
    }
    if(local>.72)this.stop=null;
    this.points.tailTip=this.tailTip?at(this.matrices.tail3,...this.tailTip):at(this.matrices.tail3,972,654);
  }
  seatedSleeve(part,side,front){
    const {basePositions:src,deformedPositions:dst}=part;
    const [,ax,ay]=this.rest['shoulder'+side],[,wx,wy]=this.rest['wrist'+side];
    const [sx,sy]=this.points['shoulder'+side],[ex,ey]=this.points['elbow'+side];
    const [tx,ty]=this.points['wrist'+side],m=this.matrices['wrist'+side];
    if(front){
      // Clamp the ribbed section to the wrist. Only the padded cloth shortens
      // when the elbow moves towards the viewer. Its rounded end covers the joint.
      const axis=atan2(ey-ty,ex-tx),l=hypot(ex-tx,ey-ty);
      const turn=atan2(-m[0],m[1])-axis;
      const cuff=.52*atan2(sin(turn),cos(turn));
      for(let i=0;i<src.length;i+=2){
        const x=(src[i]-wx)*(side==='R'?1:-1),y=src[i+1]-wy;
        const a=axis+cuff*(1-ease(34,157,y));
        const v=y<=43?y:43+(y-43)*(l+11)/178;
        dst[i]=tx+(v-5)*cos(a)+x*sin(a);
        dst[i+1]=ty+(v-5)*sin(a)-x*cos(a)
      }
    }else{
      // Keep the shoulder behind the elbow. A folded arm must not reverse
      // the order of mesh rows or fold the printed scales onto themselves.
      const u=atan2(wy-ay,wx-ax),v=atan2(ey-sy,ex-sx);
      const len=hypot(wx-ax,wy-ay),out=hypot(ex-sx,ey-sy)+32;
      for(let i=0;i<src.length;i+=2){
        const x=src[i]-ax,y=src[i+1]-ay,t=x*cos(u)+y*sin(u);
        const f=t/len,h=t<0?t:out*f*(1+.73*(1-f));
        const flare=this.panda && side==='R'?this.wave*bell(f,.03,.24,.65,.97):0;
        const w=(x*sin(u)-y*cos(u))*(1-.26*ease(80,204,t))*(1+.38*flare);
        dst[i]=sx+h*cos(v)+w*sin(v);
        dst[i+1]=sy+h*sin(v)-w*cos(v)
      }
    }
    part.bufferDirty=true
  }
  handPose(side){
    if(this.booth<=.5||side==='R'&&this.wave>=.18)return 'free';
    if(this.desk==='work'&&this.office>.50&&(side==='L'||this.lean<.32))return 'keys';
    return 'listen'
  }
  // One rest mesh per layer. Each strip blends adjacent bones in bind space.
  skin(part){
    const {meta:{id},basePositions:src,deformedPositions:dst}=part;
    const {bone,blend:weights}=this.bindings[id],m=this.matrices[bone];
    const lid=id.endsWith('_white')||id.endsWith('_lash'),lash=id.endsWith('_lash');
    const isRight=id.startsWith('eye_R_');
    const shut=isRight?Math.max(this.shut,this.wink):this.shut;
    const mouth=id==='mouth_happy',palm=id==='hand_open';
    // Turn the wrist edge-on while the fingers unfurl. Only one silhouette at a time.
    const open=ease(.515,.88,this.wave);
    const keys=id.endsWith('_keys'),r=id.startsWith('hand_R');
    const pose=this.handPose(r?'R':'L'),seated=this.deskSleeves&&this.booth>.5;
    let opacity=1;
    const profileShoe=this.move>=.39;
    // The red panda’s low-top side view is registered to both ankles.
    const profileLeft=profileShoe&&(!this.right||this.panda),profileRight=profileShoe&&(this.right||this.panda);
    if(id==='shoe_L')opacity=+!profileLeft;
    if(id==='shoe_R'||id==='shoe_R_lining')opacity=+!profileRight;
    if(id==='shoe_L_stride'||id==='shoe_L_lining')opacity=+profileLeft;
    if(part.meta.reverseBoot)opacity=+profileRight;
    if(id==='hand_R')opacity=Number(pose==='free'&&open===0);
    if(id==='hand_L')opacity=Number(pose==='free');
    if(keys)opacity=Number(pose==='keys');
    if(id.endsWith('_listen'))opacity=Number(pose==='listen');
    if(id.startsWith('cuff_')&&seated)opacity=0;
    if(id.startsWith('forearm_'))opacity=Number(seated);
    // The auxiliary armpit patch is covered by the folded sleeve at the desk.
    if(this.panda && id.startsWith('wing_'))opacity=seated?0:1-ease(.11,.48,id==='wing_R'?this.wave:0);
    if(palm)opacity=Number(open>0);
    if(id==='mouth_line')opacity=1-ease(.09,.31,this.smile);
    if(mouth)opacity=ease(.09,.31,this.smile);
    if(lid||id.endsWith('_iris'))opacity=1-ease(.83,.99,shut);
    if(id.endsWith('_closed'))opacity=ease(.78,.98,shut);
    if(this.splitShorts){
      if(id==='shorts')opacity=+(this.move<=.01);
      if(part.meta.hem)opacity=+(this.move>.01)
    }
    part.liveOpacity=opacity;
    part.needsDeform=false;
    if(!opacity)return;
    if(seated&&(id.startsWith('arm_')||id.startsWith('forearm_'))){
      this.seatedSleeve(part,id.split('_')[1],id.startsWith('forearm_'));
      return
    }
    // A knitted cuff keeps its depth as the arm points toward the viewer.
    // Turn the last few centimetres of sleeve with the cuff, not the palm.
    const band=id.startsWith('cuff_'),sleeve=id.startsWith('arm_');
    let cuff;
    if(part.meta.hem){
      const {cx,cy,side,slope,center}=part.meta.hem;
      const [hx,hy]=this.points['thigh'+side],[kx,ky]=this.points['knee'+side];
      const [,ax,ay]=this.rest['thigh'+side],[,bx,by]=this.rest['knee'+side];
      const span=by-ay+hipRise*this.move;
      const scale=hypot(kx-hx,ky-hy)/hypot(bx-ax,span);
      const angle=atan2(hx-kx,ky-hy)-atan2(slope*scale,1);
      const [tx,ty]=at(this.matrices['thigh'+side],center,cy);
      cuff={cx,cy,tx,ty,u:cos(angle),v:sin(angle),length:scale}
    }
    let hem;
    if((band||sleeve)&&this.booth>.001){
      const side=id.split('_')[1],b='elbow'+side,f='wrist'+side;
      const [,bx,by]=this.rest[b],[,wx,wy]=this.rest[f];
      const [ex,ey]=this.points[b],[tx,ty]=this.points[f],wm=this.matrices[f];
      const rest=atan2(wy-by,wx-bx),axis=atan2(ty-ey,tx-ex);
      const delta=atan2(wm[0],-wm[1])-axis;
      const angle=axis+atan2(sin(delta),cos(delta))*.38-rest;
      const u=cos(rest),v=sin(rest),a=cos(angle),s=sin(angle);
      const over=this.jacket?7:3;
      hem={wx,wy,u,v,a,s,tx:tx+over*(u*a-v*s),ty:ty+over*(u*s+v*a)}
    }
    const farBoot=this.panda&&profileShoe&&id.startsWith('shoe_')&&(id[5]==='R')!==this.right;
    for(let i=0;i<src.length;i+=2){
      let x=src[i],y=src[i+1];
      if(farBoot){
        const pivot=this.rest[bone][1];
        x=pivot-.92*(x-pivot)
      }
      if(lid){
        const [,cx,cy]=this.rest['eye'+(isRight?'R':'L')];
        const line=this.panda?cy+(isRight?10:15)+(x-cx)*(isRight?.056:-.06):this.claude?cy+13+(isRight?1:-1)*(x-cx)*.08:this.star?cy+16-(x-cx)*.12:(isRight?442:405)-(x-(isRight?438:578))*(isRight?.04:.24);
        const k=lash?1-.32*shut:1-.98*shut;
        const center=lash?(this.panda?cy-23:this.star?cy-21:(isRight?408:371)):line;
        y=blend(center,line,shut)+(y-center)*k;
      }
      if(mouth){
        const line=this.star?this.rest.jaw[2]:473;
        y=line+(y-line)*(.21+.79*this.smile)
      }
      if(palm){
        const [,wx,wy]=this.rest.wristR;
        x=wx+(x-wx)*(.48+.52*open);
        y=wy+(y-wy)*(.735+.265*open);
      }
      if(keys){
        const [,wx,wy]=this.rest[bone],key=this.keyPose[r?0:1];
        const u=(r?1:-1)*(x-wx),v=y-wy;
        const index=ease(6,18,u)*(1-ease(32,43,u)),middle=ease(-13,-5,u)*(1-ease(8,17,u));
        y+=key.bend*ease(16,57,v)*blend(index,middle,key.middle)
      }
      let px=m[0]*x+(m[4]??-m[1])*y+m[2],py=m[1]*x+(m[5]??m[0])*y+m[3];
      if(weights){
        const h=x*weights.axis[0]+y*weights.axis[1];
        for(const [next,lo,hi] of weights.joints){
          const n=this.matrices[next],a=ease(lo,hi,h);
          px=blend(px,n[0]*x+(n[4]??-n[1])*y+n[2],a);
          py=blend(py,n[1]*x+(n[5]??n[0])*y+n[3],a);
        }
      }
      if(this.panda && (id.startsWith('lace_')||id.startsWith('bead_'))){
        // Let only the ear tips lag behind the head. Their roots stay in the hair.
        const side=id.at(-1),sign=side==='R'?1:-1;
        const a=(1-ease(75,200,y))*(1.2+2.6*this.move)*sin(3.4*this.time+this.phase*2-1.34+sign*.33);
        px+=sign*a;py+=.54*a;
      }
      if(this.panda && (sleeve||id.startsWith('wing_'))){
        // The sewn shoulder belongs to the torso. Roll the fabric into
        // the swing from the shoulder seam to the top of the elbow.
        const rise=ease(508,id==='arm_R_sleeve'?637-56*this.wave:637,y),[cx,cy]=at(this.matrices.chest,x,y);
        px=blend(cx,px,rise);py=blend(cy,py,rise);
        if(id==='arm_R_sleeve' && this.wave){
          // Keep the padded upper arm full as the elbow swings outward.
          const [,sx,sy]=this.rest.shoulderR,[,ex,ey]=this.rest.elbowR;
          const h=(y-sy)/(ey-sy),width=x-blend(sx,ex,h)+18;
          const extra=.29*width*this.wave*bell(h,-.05,.31,.65,1);
          px+=extra*m[0];py+=extra*m[1];
        }
      }
      if(part.meta.nearArm){
        // As the arm swings forward, roll the sleeve out from under the
        // vest. Keep its shoulder seam and the cuff fixed to the original.
        const side=part.meta.nearArm,sign=side==='R'?1:-1;
        const [,sx,sy]=this.rest['shoulder'+side],[,ex,ey]=this.rest['elbow'+side];
        const h=(y-sy)/(ey-sy),inner=sign*(x-blend(sx,ex,h));
        const roll=sign*(this.panda?4:34)*this.move*bell(h,-.1,.52,.78,1.22)*ease(-56,5,inner);
        px+=roll*m[0];py+=roll*m[1]
      }
      if(id.endsWith('_sock')){
        // The sock turns with the shin at the knee and follows the actual
        // shoe collar at the ankle. Keep each character's standing pose.
        const foot='shoe'+id[4],ankle=this.rest[foot][2];
        const boot=at(this.matrices[foot],x,y);
        const tucked=this.panda?ease(ankle-82,ankle+22,y)*this.move*.75:this.claude?ease(1098,1190,y)*.85:ease(ankle-110,ankle-20,y)*this.move;
        px=blend(px,boot[0],tucked);py=blend(py,boot[1],tucked)
      }
      if(cuff){
        const {cx,cy,tx,ty,u,v,length}=cuff,dx=x-cx,dy=(y-cy)*length;
        // Both panels share one waist. Keep the fit of the short-legged
        // models, with less tug at the opening of a loose pair of shorts.
        let w=ease(cy-144,cy-36,y)*ease(.015,.76,this.move);
        if(this.looseShorts){
          // A loose short has a common seat. Lock the inseam and leave only
          // a little fabric response at the side stripes and the lower edge.
          const {seam,half,waist,fork,fold}=part.meta.hem;
          const t=(x-seam)/half;
          const sideView=ease(waist,fork,y)*this.move;
          px+=sideView*half*((this.right?1:-1)*(.24-.17*t*t)-.16*t);
          // Bring the two inner edges together over the hidden upper leg.
          const close=ease(fork-20,cy-38,y)*(1-.57*ease(cy-22,cy,y));
          px+=fold*2*close*(1-ease(.05,.28,Math.abs(t)))*this.move;
          const edge=ease(.09,.65,Math.abs(t))*ease(cy-half*.58,cy,y);
          w*=edge*(.07+.025*this.run)
        }
        px=blend(px,tx+dx*u-dy*v,w);
        py=blend(py,ty+dx*v+dy*u,w)
      }
      if(hem){
        const {wx,wy,u,v,a,s,tx,ty}=hem,dx=x-wx,dy=y-wy;
        const weight=this.booth*(band?1:ease(-111,-52,dx*u+dy*v));
        px=blend(px,tx+a*dx-s*dy,weight);py=blend(py,ty+s*dx+a*dy,weight)
      }
      dst[i]=px;dst[i+1]=py;
    }
    part.bufferDirty=true;
  }
}
