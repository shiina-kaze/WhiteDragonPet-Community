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
const simulation={enabled:true,hairStiffness:1.05,hairDamping:1,eyeJellyIntensity:0,clothIntensity:.84,
  earBounce:0,bustIntensity:0,bustSoftness:1,breathEnabled:true,breathSpeed:.91,breathAmp:.98,
  autoBlink:false,blinkInterval:3.2,ledPulse:false};
const playlist=[[0,'idle'],[1.45,'wave'],[5.25,'pat'],[7.6,'walk'],[12.2,'run'],[16.1,'fly'],[22.05,'idle']];
export const duration=24.5;
// Three-quarter gait. One unit of phase is one full cycle of a single foot.
// The virtual camera tracks the pelvis. During support, the sole moves opposite
// the camera at the same speed. Its return arc has matching horizontal velocity.
function stride(u,run){
  const stance=.606-.218*run, span=174+53*run;
  const swing=clamp((u-stance)/(1-stance));
  const along=span*((u-ease(0,1,swing))/stance-.5);
  const push=bell(u,stance*.73,stance+.015,stance+.075,stance+.245);
  const heel=1-ease(0,.081,u)+ease(.866,1,u);
  const high=bell(swing,0,.344,.386,1);
  const roll=(.126+.06*run)*heel-(.30+.265*run)*push+.075*high;
  // The heel rises around a planted toe. The next contact rocks from heel to sole.
  const rock=Math.max(-roll*98,roll*62,0);
  const lift=(40+53*run)*high+rock;
  return {along,lift,roll,stance,swing,forward:-cos(tau*(u-.048))};
}
export class Player {
  constructor(skeleton,persona){
    this.jacket=persona==='gemini'||persona==='deepseek';
    this.star=persona==='gemini';
    this.offset=persona==='gemini'?1.7:persona==='deepseek'?3.1:0;
    this.tailRate=persona==='gemini'?2.42:persona==='deepseek'?1.49:2.08;
    this.tilt=persona==='gemini'?.031:persona==='deepseek'?.012:.018;
    // The observatory has a low brass ledge, the hull a recessed rail.
    this.seatedAnkle=persona==='gemini'?16:persona==='deepseek'?34:31;
    this.rest=skeleton.bones;
    // Register the shoulders to the shared seated pose. Longer-legged designs
    // lower the pelvis further instead of stretching their forearms to the desk.
    const {shoulderR,shoulderL}=this.rest;
    this.seatDrop=Math.max(0,612-(shoulderR[2]+shoulderL[2])/2);
    this.footSupport=clamp(this.seatDrop/68);
    this.tailTip=skeleton.trailingTip;
    this.bindings={...skeleton.bindings};
    // Only short sleeves opt in. Measure each side in the approved rest pose.
    this.bare={};
    for(const side of ['R','L']){
      if(this.bindings['arm_'+side+'_sleeve'].bareForearm){
        const [,ex,ey]=this.rest['elbow'+side],[,wx,wy]=this.rest['wrist'+side];
        this.bare[side]=hypot(ex-wx,ey-wy);
      }
    }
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
  cheek(){
    return at(this.matrices.head,this.rest.jaw[1]-116,this.rest.jaw[2]+68);
  }
  // Aim each segment from its own rest axis. A standing greeting has no
  // desk target and preserves both lengths, including during the lift.
  standingWave(arm,elbow,wrist,reach,dx,dy){
    const [,sx,sy]=this.rest.shoulderR,[,ex,ey]=this.rest.elbowR,[,wx,wy]=this.rest.wristR;
    const phase=this.time*6.8,rest=atan2(wy-ey,wx-ex);
    const upper=2.99+.056*sin(phase)-atan2(ey-sy,ex-sx);
    const fore=4.60+.20*sin(phase-.65)-rest;
    this.bone('shoulderR',blend(arm,upper,reach),dx,dy);
    this.bone('elbowR',blend(elbow,fore-upper,ease(.10,.98,reach)));
    // The painted hand points down in bind space. Let it follow the
    // shaft, then lag a little at each change of direction.
    this.bone('wristR',blend(wrist,rest-PI/2+.11*sin(phase-1.19),ease(.32,.47,reach)));
  }
  get raisedArm(){
    return this.deskSleeves && !!this.bare.R && this.booth<=.5 && this.wave>.40;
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
    if(this.deskSleeves && this.bare[side]){
      // In the seated pose the wrists follow the cheek, desk and keycaps.
      // Solve back from those targets in polar coordinates, using the actual
      // elbow-to-wrist span. Interpolate angles, never stretch a forearm.
      const span=this.bare[side],swing=sin(this.time*6.8-.65);
      const [cx,cy]=this.cheek();
      const restAngle=r?-1.27:2.86,keyAngle=r ? .62 : PI-.545;
      const weight=office*(1-prop);
      const handX=blend(r?blend(409,cx,rest):650+2*roll,key.wx,weight);
      const handY=blend(r?blend(841,cy,rest):846+roll,key.wy,weight);
      const resting=r?blend(1,restAngle,rest):restAngle;
      const down=blend(resting,keyAngle,weight);
      const angle=blend(down,-1.68+.19*swing,reach);
      const contactSpan=span*blend(.94,.95,weight);
      const length=blend(contactSpan,span,reach);
      // Keep the elbow close to its support as the hand swings clear of the keys.
      const elbowX=blend(handX-cos(down)*contactSpan,x-110+4*swing,reach);
      const elbowY=blend(handY-sin(down)*contactSpan,y+65+4*swing,reach);
      const dx=blend(oldX,elbowX,amount)-x,dy=blend(oldY,elbowY,amount)-y;
      const scale=Math.min(1,hypot(bx-ax,by-ay)/hypot(dx,dy));
      const kx=x+dx*scale,ky=y+dy*scale;
      const initial=atan2(oldV-oldY,oldU-oldX);
      const axis=initial+atan2(sin(angle-initial),cos(angle-initial))*amount;
      const projected=blend(span,length,amount);
      const tx=kx+projected*cos(axis),ty=ky+projected*sin(axis);
      this.segment(a,ax,ay,bx,by,x,y,kx,ky);
      this.segment(b,bx,by,fx,fy,kx,ky,tx,ty);
      const pitch=blend(blend(r?-.55:1.43,r?-2.84:1.43,rest),key.angle,weight);
      const target=blend(pitch,-3.13+.30*sin(this.time*6.8-1.19),reach);
      const turn=axis-PI/2+clamp(atan2(sin(target-angle+PI/2),cos(target-angle+PI/2)),-.83,.83)*amount;
      const size=1-amount*(.035+.015*reach)*(1-office*(1-reach));
      this.matrices[f]=rotate([size,0,tx-size*fx,ty-size*fy],fx,fy,turn);
      this.points[f]=[tx,ty];
      return;
    }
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
    const [,ax,ay]=this.rest[a],[,bx,by]=this.rest[b],[,fx,fy]=this.rest[f];
    const m=this.matrices.hips,[x,y]=at(m,ax+(side==='R'?38:-38)*this.move,ay);
    const r1=hypot(bx-ax,by-ay),r2=hypot(fx-bx,fy-by);
    const dist=clamp(hypot(tx-x,ty-y),Math.abs(r1-r2)+.01,r1+r2-.001);
    // Most knee flexion is toward the camera in this front view. Solve the actual
    // 3-D triangle and project each segment onto the image, keeping its width.
    const along=(dist*dist+r1*r1-r2*r2)/(2*dist);
    const radius=sqrt(Math.max(0,r1*r1-along*along));
    const bend=side==='R'?1:-1, sideways=radius*blend(bend*(.14+.078*this.fly),.83+.11*this.run,this.move);
    const ux=(tx-x)/hypot(tx-x,ty-y),uy=(ty-y)/hypot(tx-x,ty-y);
    const kx=x+ux*along-uy*sideways,ky=y+uy*along+ux*sideways;
    this.depth[b]=sqrt(Math.max(0,radius*radius-sideways*sideways));
    this.segment(a,ax,ay,bx,by,x,y,kx,ky);
    this.segment(b,bx,by,fx,fy,kx,ky,tx,ty);
    // Perspective at the feet. The far sneaker sits on a slightly higher ground line.
    const size=1-this.move*(side==='R'?.086:.035)-.08*this.booth;
    this.matrices[f]=rotate([size,0,tx-size*fx,ty-size*fy],fx,fy,roll);
    this.points[f]=[tx,ty];
  }
  step(dt){
    this.time+=dt;
    const t=this.time, cycle=(t-this.epoch)%duration, demo=this.mode==='demo';
    const command=demo?playlist.findLast(([start])=>cycle>=start)[1]:this.mode;
    const requested=this.seatTime>0 && command!=='idle'?'idle':command;
    const stopping=(this.current==='walk'||this.current==='run')&&requested!=='walk'&&requested!=='run';
    // Finish the current stride before turning the hips back toward the viewer.
    // A crossed silhouette is valid in profile, but twisting to frontal here knots the legs.
    const mode=stopping && this.points.shoeL[0]-this.points.shoeR[0]<120 ? this.current : requested;
    if(this.current!==mode){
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
    const bounce=react('body')*(.55-.45*cos(age*10)),wink=action==='cheek'?bell(age,0,.09,.44,.55):0,jingle=react('charm')*sin(14*age);
    // The head follows the expression more slowly than the eyelid.
    const cheek=action==='cheek'?bell(age,0,.19,.38,.65):0;
    if(age>(action==='cheek'?.65:3.5))this.gesture=null;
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
    this.move=smooth(this.move,Number(mode==='walk'||mode==='run'),6.5);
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
    const u=phase/tau%1;
    const left=stride(u,run),right=stride((u+.5)%1,run);
    this.travel+=dt*walk*(174+53*run)*(.815+.55*run)/left.stance;
    this.gait={phase:u,walk,run,travel:this.travel,stance:left.stance};
    const beat=4.1*t,flap=12.3*t;
    const mood=t+this.offset;
    const actionLook=demo?sin(t*1.7)*.43-.42*wave:.12*sin(mood*2.35)+.15*sin(mood*.89);
    // The pupils find the pointer first. The neck follows a smaller, slower, rate-limited arc.
    const focus=this.cursor?1-ease(1.05,2.65,t-this.cursor.t):0;
    const lookX=blend(actionLook,-.64+.045*sin(t*1.2),walk);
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
    const blink=action==='cheek'?0:this.blinkTimes.reduce((k,bt)=>Math.max(k,bell(mood%duration,bt,bt+.066,bt+.094,bt+.211)),0);
    this.shut=Math.max(blink,ease(.33,.92,pat),sleep);this.wink=wink;
    this.smile=clamp(this.talk*.82+cheek+.85*bounce+.45*Math.abs(wing)+.94*wave+.74*pat+.49*fly+.4*run);
    const p=this.p;
    p.ParamEyeLOpen=1-this.shut;p.ParamEyeROpen=1-Math.max(this.shut,this.wink);
    p.ParamEyeBallX=this.gx;p.ParamEyeBallY=-this.gy;
    p.ParamAngleX=17*this.hx;p.ParamAngleY=-10*this.hy+pat*5;
    p.ParamAngleZ=5.2*this.hx+wave*5.4-pat*8+walk*pace*.55;
    p.ParamBodyAngleX=walk*(pace*2-9);p.ParamBodyAngleY=fly*7;
    p.ParamBodyAngleZ=.71*pace*walk-3*wave;
    const phys=this.physics.update(dt,p,simulation,false);
    this.params=phys;
    const breath=phys.ParamBreath-.5;
    const feet=[{side:'R',...right},{side:'L',...left}];
    let x=8*rock+walk*7*pace+fly*31*sin(t*2.11)+wave*12+sin(t*1.34)*4*(1-walk);
    if(this.stop)x=blend(this.stop.center,x,ease(0,mode==='fly'?.65:.53,local));
    const up=fly*(161+18*sin(beat-.5)+5*sin(flap-.6));
    // A short compression after heel strike, then the pelvis vaults over the planted leg.
    const load=.5+.5*cos(phase*2-.82);
    const jump=run*18*(1-load);
    const compression=4+15*load+run*(5+9*load);
    const y=2+2.4*breath+pre*32+land*26+walk*compression-jump-up+pat*11+15*bounce+4*loadBeat+70*seat+this.seatDrop*desk+25*sleep;
    this.ground={x,up:up+jump};
    const hipAngle=.016*walk*pace+.009*sin(t*1.25)+.021*fly*sin(beat);
    this.bone('hips',hipAngle+.052*sway,x+17*sway,y);
    const leanIn=this.deskSleeves && this.bare.R?desk*ease(0,1,this.lean)*(1-wave):0;
    this.bone('chest',-.013*sin(t*1.25)-.04*wave-.06*bounce-.013*rock-.06*seat+.046*desk+walk*(.041+.052*run-.021*pace)+.035*fly*sin(beat-.54),
      -9*walk,-7*breath+3*pat+29*leanIn-(this.bare.R && this.deskSleeves ? 9*desk*(1-leanIn):0));
    this.bone('neck',.029*this.hx+.018*pat,5*this.hx,1+5*this.hy+4*pat);
    this.bone('head',-.054*leanIn-.102*ease(0,1,this.lean)*(1-wave)+.054*this.hx+this.tilt*sin(mood*2.05)+.117*wave-.127*pat+.065*cheek+.092*shake+.016*nod+.015*rock+.117*sleep-.05*sway+walk*(-.012-.034*run+.009*sin(phase-.53))
      +.024*fly*sin(beat-.9),2*this.hx+5*shake,3*this.hy+8.5*nod+work*(6*writing+2.4*sin(t*3.1)-read*13)+11*sleep+2*pat*sin(7*t)+3.4*run*cos(2*phase-.6));
    if(leanIn){
      // Bring the cheek to the hand. Knees and feet stay at the original height.
      const target=801-.94*this.bare.R*sin(1.27);
      const shift=clamp(.88*leanIn*(target-this.cheek()[1]),-24,24);
      this.matrices.head[3]+=shift;
      this.points.head[1]+=shift;
    }
    const forelock=.25*shake+.15*phys.ParamAhoge+.045*sin(3.35*t)+.062*walk*sin(2*phase-.94)+.095*fly*sin(beat-1);
    this.bone('curl',forelock);
    this.bone('jaw',0,0,1.4*this.smile);
    this.bone('gaze',0,6.8*this.gx,4.4*this.gy);
    this.bone('charm',.48*jingle+.08*sin(2.3*t)+walk*(-.18+.15*sin(phase-1))+.15*fly*sin(beat-.79)+phys.ParamRibbonSway*.12);
    const tail=.038*after+.077*sin(this.tailRate*mood)+.045*phys.ParamTailSway;
    const weight=this.tailTip?.56:1;
    this.bone('tail1',weight*(tail+.08*walk*sin(phase-.56)+.093*fly*sin(beat-1.1)-.077*wave-.14*pat+.32*flick));
    this.bone('tail2',weight*(.043*feel*sin(.5*bar-2.2)+.126*sin(this.tailRate*mood-.74)+.10*walk*sin(phase-1.37)+.107*fly*sin(beat-1.78)+.42*flick));
    this.bone('tail3',weight*(.052*feel*sin(.5*bar-2.9)+.165*sin(this.tailRate*mood-1.42)+.12*walk*sin(phase-2)+.17*fly*sin(beat-2.45)+.4*flick));
    for(const {side,along,lift,roll,forward} of feet){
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
      const arm=blend(relaxed,(r?-.36:.215)-.091-.16*run+forward*(.37+.27*run),walk);
      // Bend at the elbow rather than sliding the hand across the tabletop.
      const keyPhase=23*t+1.14*sin(4.5*t)+opp;
      const beatKey=.5+.5*cos(keyPhase);
      const strike=this.typing*beatKey**2;
      this.tapKeys[r?0:1]=strike;
      this.keyPose[r?0:1]=desk>.001?this.keyStroke(r,keyPhase,strike):null;
      const resting=sign*(r?.19:.07)+sign*.026*sin(t*1.8+opp);
      const upper=blend(arm,resting+sign*(.12*work+.05*strike),desk);
      const elbow=blend(sign*(.02+.033*sin(t*2.37+.2*opp)+.08*fly),
        .27+.112*forward+run*(.58+.14*forward),walk);
      const rollHand=sign*(.032*sin(2.39*t)+.12*fly*sin(beat-1.62))
        +sign*desk*(1-reach)*(.11-.12*strike+.05*nod)+walk*(-.07+.14*sin(phase+opp-.64));
      if(reach>0 && this.deskSleeves && this.bare.R && desk===0){
        this.standingWave(upper,elbow,rollHand,reach,walk*(13-12*forward),-6*walk);
      }else{
        const raise=this.jacket?.855:1.055;
        this.bone('shoulder'+side,blend(upper,raise+.074*sin(t*6.8),reach),
          walk*((r?13:-29)-12*forward),walk*(r?-6:-4));
        this.bone('elbow'+side,blend(blend(elbow,-sign*((r?1.21:1.08)+.36*work-.095*strike+.033*sin(t*2+opp)),desk),(this.jacket?1.82:1.61)+.193*sin(t*6.8-.65),ease(.10,.98,reach)));
        this.bone('wrist'+side,rollHand+reach*(.19+.285*sin(t*6.8-1.19)));
      }
      if(desk>.001)this.seatedArm(side,desk,rock,reach);
      const [,fx,fy]=this.rest['shoe'+side];
      const kick=.5+.5*sin(beat-1.22+opp);
      let tx=blend(fx,(r?510:549)+along,walk)+fly*(x-sign*(23+kick*24));
      let ty=fy-walk*(lift+(r?16:0))-up-fly*(13+33*kick);
      let ankle=sign*fly*(.13+.19*kick)+walk*roll;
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
      this.points['toe'+side]=at(this.matrices['shoe'+side],r?347:blend(682,549,walk),1330);
      this.points['wingTip'+side]=at(this.matrices['fan'+side],r?196:908,r?704:691);
      const [,wristX,wristY]=this.rest['wrist'+side],wrist=this.matrices['wrist'+side];
      const key=this.keyPose[r?0:1];
      if(this.handPose(side)==='keys'){
        const u=sign*blend(25.5,1.6,key.middle),v=blend(64.5,60,key.middle)+key.bend;
        this.points['hand'+side]=at(wrist,wristX,wristY+38);
        this.points['tip'+side]=at(wrist,wristX+u,wristY+v);
      }else{
        const spread=this.deskSleeves && this.bare[side] && this.handPose(side)==='listen'
          ?0:1-desk*(1-ease(.18,.6,reach));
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
    const bare=this.bare[side];
    if(front && bare){
      // Wrist centre and elbow centre in the half-size, upright forearm art.
      // Only foreshorten the shaft. The end cap stays round and the hand
      // rotates independently of the line between wrist and elbow.
      const axis=atan2(ey-ty,ex-tx),u=cos(axis),v=sin(axis),length=hypot(ex-tx,ey-ty);
      const standing=side==='R' && this.raisedArm;
      const pose=this.handPose(side),spread=ease(.40,.83,this.wave);
      // Half widths at the cut through the key, open, fist and resting sprites.
      const width=pose==='keys'?26.5:pose==='free'?27*(.72+.28*spread):side==='R'?26:22.5;
      for(let i=0;i<src.length;i+=2){
        const x=(src[i]-wx)*(side==='R'?1:-1),y=src[i+1]-wy;
        const h=y<0?(standing ? .36*y : y):y<=185?y*length/185:length+y-185;
        // The last cross-section follows the hand opening. Preserve its tilt
        // without bending the shaft or shearing the fingers on the keys.
        const t=clamp(1-h/length);
        // Inset the overlapped edge by one outline pixel to avoid a dark lip.
        const scale=standing?this.waveWidths[x<0?0:1]*(.72+.28*spread)*.95:width/23;
        dst[i]=tx+h*u+x*blend(v,-m[0]*scale,t);
        dst[i+1]=ty+h*v+x*blend(-u,-m[1]*scale,t)
      }
    }else if(front){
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
    }else if(bare){
      // The painted hem crosses the sleeve about 103 pixels from the shoulder.
      // Project cloth and exposed upper arm separately, keeping the hem clear
      // of the elbow. Centre each biceps before hiding the standing wrist.
      const [,bx,by]=this.rest['elbow'+side];
      const a=atan2(by-ay,bx-ax),b=atan2(ey-sy,ex-sx);
      const out=hypot(ex-sx,ey-sy),r=side==='R';
      const raised=r && this.raisedArm;
      const hem=raised?Math.min(out*.74,blend(96,64,ease(.40,.78,this.wave))):Math.min(57,out*.48);
      for(let i=0;i<src.length;i+=2){
        const x=src[i]-ax,y=src[i+1]-ay,t=x*cos(a)+y*sin(a);
        const offset=r?10*ease(112,157,t):4*ease(80,125,t)-3*ease(157,188,t);
        // Leave enough mesh area for the hidden wrist rows under the cap.
        // A collapsed strip pulls distant ink into the mipmap at the elbow.
        const tuck=raised ? .53*ease(151,209,t) : .64*ease(162,192,t);
        const w=(x*sin(a)-y*cos(a)+offset)*(1-(r ? .14 : .19)*ease(125,153,t)-tuck);
        const h=t<=0?t:t<=103?hem*t/103:blend(hem,out,clamp((t-103)/64))+(raised ? .30 : .08)*Math.max(0,t-167);
        dst[i]=sx+h*cos(b)+w*sin(b);
        dst[i+1]=sy+h*sin(b)-w*cos(b)
      }
    }else{
      // Keep the shoulder behind the elbow. A folded arm must not reverse
      // the order of mesh rows or fold the printed scales onto themselves.
      const u=atan2(wy-ay,wx-ax),v=atan2(ey-sy,ex-sx);
      const len=hypot(wx-ax,wy-ay),out=hypot(ex-sx,ey-sy)+32;
      for(let i=0;i<src.length;i+=2){
        const x=src[i]-ax,y=src[i+1]-ay,t=x*cos(u)+y*sin(u);
        const f=t/len,h=t<0?t:out*f*(1+.73*(1-f));
        const w=(x*sin(u)-y*cos(u))*(1-.26*ease(80,204,t));
        dst[i]=sx+h*cos(v)+w*sin(v);
        dst[i+1]=sy+h*sin(v)-w*cos(v)
      }
    }
    part.bufferDirty=true
  }
  handPose(side){
    const bare=this.deskSleeves && this.bare[side];
    if(this.booth<=.5||side==='R'&&this.wave>=(bare ? .40 : .18))return 'free';
    if(bare){
      if(side==='R' && this.wave>.12)return 'listen';
      if(this.desk==='none' && this.office>.2 && !this.lean)return 'keys';
    }
    if(this.desk==='work'&&this.office>.50&&(side==='L'||this.lean<.32))return 'keys';
    return 'listen'
  }
  // Blend the proximal half of the elbow into the upper arm. Its outside
  // silhouette stays inked. A folded forearm in front of the biceps keeps
  // its own contour (e.g. when propping the cheek).
  elbowSkin(part,side){
    part.needsDeform=false;
    if(this.booth<=.5 && !(side==='R' && this.raisedArm)){part.liveOpacity=0;return}
    const {basePositions:src,deformedPositions:dst,meta:{bounds:box}}=part;
    const [sx,sy]=this.points['shoulder'+side],[ex,ey]=this.points['elbow'+side];
    const [tx,ty]=this.points['wrist'+side];
    const length=hypot(sx-ex,sy-ey),u=(sx-ex)/length,v=(sy-ey)/length;
    const dx=tx-ex,dy=ty-ey,dir=u*dy>=v*dx?1:-1;
    const angle=Math.abs(atan2(u*dy-v*dx,u*dx+v*dy));
    part.liveOpacity=ease(.48,1.11,angle);
    if(!part.liveOpacity)return;
    part.bufferDirty=true;
    const distance=Math.min(49,length*.52-2);
    for(let i=0;i<src.length;i+=2){
      const x=(src[i]-box.x-32)*dir*(this.raisedArm ? .95 : 1),y=(src[i+1]-box.y-10)*distance/49;
      dst[i]=ex+x*v+y*u;dst[i+1]=ey-x*u+y*v;
    }
  }
  // One rest mesh per layer. Each strip blends adjacent bones in bind space.
  skin(part){
    const {meta:{id},basePositions:src,deformedPositions:dst}=part;
    if(id.endsWith('_joint'))return this.elbowSkin(part,id[4]);
    const {bone,blend:weights}=this.bindings[id],m=this.matrices[bone];
    const lid=id.endsWith('_white')||id.endsWith('_lash'),lash=id.endsWith('_lash');
    const isRight=id.startsWith('eye_R_');
    const shut=isRight?Math.max(this.shut,this.wink):this.shut;
    const mouth=id==='mouth_happy',palm=id==='hand_open';
    // Turn the wrist edge-on while the fingers unfurl. Only one silhouette at a time.
    const raised=this.raisedArm;
    const short=this.deskSleeves && this.bare.R;
    const open=short?ease(.40,.83,this.wave):ease(.515,.88,this.wave);
    const keys=id.endsWith('_keys'),r=id.startsWith('hand_R');
    const pose=this.handPose(r?'R':'L'),seated=this.deskSleeves&&this.booth>.5;
    let opacity=1;
    if(id==='shoe_L')opacity=Number(this.move<.39);
    if(id==='shoe_L_stride'||id==='shoe_L_lining')opacity=Number(this.move>=.39);
    if(id==='hand_R')opacity=Number(pose==='free'&&open===0);
    if(id==='hand_L')opacity=Number(pose==='free');
    if(keys)opacity=Number(pose==='keys');
    if(id.endsWith('_listen'))opacity=Number(pose==='listen');
    if(id.startsWith('cuff_')&&(seated || raised && id==='cuff_R'))opacity=0;
    if(id.startsWith('forearm_'))opacity=Number(seated || raised && id==='forearm_R');
    if(palm)opacity=Number(open>0);
    if(id==='mouth_line')opacity=1-ease(.09,.31,this.smile);
    if(mouth)opacity=ease(.09,.31,this.smile);
    if(id.endsWith('_white')||id.endsWith('_iris'))opacity=1-ease(.78,.86,shut);
    if(lash)opacity=1-ease(.89,.95,shut);
    if(id.endsWith('_closed'))opacity=ease(.85,.91,shut);
    part.liveOpacity=opacity;
    part.needsDeform=false;
    if(!opacity)return;
    if(seated && (id.startsWith('arm_')||id.startsWith('forearm_')) ||
       raised && (id==='arm_R_sleeve'||id==='forearm_R')){
      this.seatedSleeve(part,id.split('_')[1],id.startsWith('forearm_'));
      return
    }
    // A knitted cuff keeps its depth as the arm points toward the viewer.
    // Turn the last few centimetres of sleeve with the cuff, not the palm.
    const band=id.startsWith('cuff_'),sleeve=id.startsWith('arm_');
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
    for(let i=0;i<src.length;i+=2){
      let x=src[i],y=src[i+1];
      if(lid && shut>0){
        const {closed,open}=this.lids[isRight?'R':'L'];
        // Match corresponding columns of the painted arcs in head space.
        const u=lash?(x-open.x)/open.w:(x-closed.x)/closed.w;
        const line=closed.center(u);
        if(lash){
          const fold=blend(shut,1,ease(.68,.86,shut));
          x=blend(x,closed.x+u*closed.w,fold);
          y=blend(y,line+.84*(y-open.center(u)),fold);
        }else y=blend(y,line,shut);
      }
      if(mouth){
        const line=this.star?this.rest.jaw[2]:473;
        y=line+(y-line)*(.21+.79*this.smile)
      }
      if(palm){
        const [,wx,wy]=this.rest.wristR;
        x=wx+(x-wx)*(short ? .72+.28*open : .48+.52*open);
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
      // Tuck only the hidden back of each hand into the forearm. The knuckles
      // and fingers retain the original paint and their own keying motion.
      if((seated && (keys||palm||id.endsWith('_listen')) || raised && palm) && this.bare[bone.slice(-1)]){
        const [,wx,wy]=this.rest[bone],v=y-wy;
        if(v<0){
          const side=bone.slice(-1),[ex,ey]=this.points['elbow'+side],[tx,ty]=this.points[bone];
          const axis=atan2(ty-ey,tx-ex),dx=(x-wx)*(1-.38*ease(0,12,-v));
          px=tx+dx*m[0]+v*cos(axis);
          py=ty+dx*m[1]+v*sin(axis);
        }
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
