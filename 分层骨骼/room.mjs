// Background, seated character, furniture, forearms and foreground devices live in one local viewport.
// The desk surface is a WebGL sprite in the rig's draw order. It covers the hips without hiding the hands.
const pi=Math.PI, tau=pi*2;
const edge='#573452',honey='#ffbb79',bone='#fff0ce';
function canvas(w=1000,h=1000){
  const c=document.createElement('canvas');c.width=w;c.height=h;return c
}
function style(c){c.lineJoin='round';c.lineCap='round';return c}
function paint(c,p,f,b,w=4){
  if(f){c.fillStyle=f;c.fill(p)}
  if(b){c.strokeStyle=b;c.lineWidth=w;c.stroke(p)}
}
function box(c,x,y,w,h,r,f,b,l){let p=new Path2D();p.roundRect(x,y,w,h,r);paint(c,p,f,b,l)}
function oval(c,x,y,w,h,f,b,l){let p=new Path2D();p.ellipse(x,y,w,h,0,0,tau);paint(c,p,f,b,l)}
function path(c,d,f,b,l){paint(c,new Path2D(d),f,b,l)}
function line(c,d,b=edge,l=4){path(c,d,null,b,l)}
function at(c,x,y,angle,fn){c.save();c.translate(x,y);c.rotate(angle);fn();c.restore()}
function star(c,x,y,r,f=bone){at(c,x,y,0,()=>{c.scale(r,r);path(c,'M0 -1 Q.09 -.08 .86 0 Q.08 .11 0 1 Q-.09 .08 -.86 0 Q-.11 -.07 0 -1Z',f)})}
function label(c,s,x,y,size,color,limit,weight=600){
  c.font=weight+' '+size+'px -apple-system, "PingFang SC", sans-serif';c.fillStyle=color;
  if(limit&&c.measureText(s).width>limit){
    const t=Array.from(s);
    while(t.length&&c.measureText(t.join('')+'…').width>limit)t.pop();
    s=t.join('')+'…'
  }
  c.fillText(s,x,y)
}
const ivory='#fff1d3';
function shadow(c,x,y,w){
  c.save();c.translate(x,y);c.scale(1,.115);
  const g=c.createRadialGradient(0,0,2,0,0,w);
  g.addColorStop(0,'#853d48b5');g.addColorStop(1,'#7d374000');
  oval(c,0,0,w,w,g);c.restore()
}
function deck(c,sheet,img,t){
  // Elliptical label and a glint rotate about the spindle, beneath the tonearm.
  at(c,184,470,0,()=>{
    c.clip(new Path2D("M-102 -68H105V-22L39 5L37 32L65 42H103V72H-102Z"));
    c.scale(1,.635);c.rotate(t);
    star(c,-18,9,8,ivory);oval(c,20,0,3,3,ivory);
    const glint=new Path2D();glint.arc(0,0,82,.55,1.29);
    paint(c,glint,null,'#efc9ff6e',2)
  });
  // A single square sleeve rests behind the easel's two front pegs.
  // The moon painting is a substitute cover only when there is no album art.
  c.save();c.translate(820,564);c.scale(.574,.574);
  c.drawImage(sheet,738,481,359,95,-180,-1,359,95);
  c.shadowColor='rgba(49,19,46,.32)';c.shadowBlur=6;c.shadowOffsetY=3;
  box(c,-198,-393,396,395,9,'#412339','#512e49',4);
  c.shadowColor='transparent';
  c.save();c.beginPath();c.roundRect(-195,-391,390,390,6);c.clip();
  if(img?.naturalWidth){
    const d=Math.min(img.naturalWidth,img.naturalHeight);
    c.drawImage(img,(img.naturalWidth-d)/2,(img.naturalHeight-d)/2,d,d,-195,-391,390,390)
  }else c.drawImage(sheet,727,100,382,354,-195,-391,390,390);
  c.restore();
  box(c,-194,-390,388,388,5,null,'rgba(255,244,210,.46)',2.5);
  c.beginPath();
  for(const [x,w] of [[-140,35],[105,35]]){
    const lean=x<0?-10:10;
    c.moveTo(x,-24);c.lineTo(x+w,-24);c.lineTo(x+w+lean,13);
    c.lineTo(x+lean,13);c.closePath()
  }
  c.clip();c.drawImage(sheet,735,447,370,52,-183,-31,370,52);
  c.restore()
}
function monitor(c,sheet,t,p,data){
  at(c,161,482,0,()=>{
    c.scale(.86,.86);
    for(const [i,f] of ['#ff997e','#ffcc6c','#86deb2'].entries())oval(c,-82+i*16,-42,4.6,4.6,f);
    label(c,'>_',-86,9,32,'#bceeea',75,700);
    const step=Math.floor(t*4.1);
    for(let i=0;i<4;i++)for(let j=0;j<2;j++){
      const w=12+(i*17+j*9)%29;
      box(c,-31+j*52,i*16-19,w+(i===3?(step%4)*5:0),6,3,['#8cded0','#f0bb85','#a796db','#f7d0a9'][(i+j)%4])
    }
    if(data.request){box(c,-91,-40,182,86,11,'#f5cd83',edge);label(c,'待确认',-55,17,37,edge,146)}
  });
  shadow(c,819,608,96);
  c.drawImage(sheet,661,694,523,456,728,462,179,156);
  for(let i=0;i<3;i++){
    const x=791+i*16,a=Math.sin(t*1.7+i)*9;
    line(c,'M'+x+' 479 q'+a+' -16 0 -31 t0 -28','#fff3dbac',4)
  }
}
function keyboard(){
  const s=canvas(1200,306),c=style(s.getContext('2d'));
  c.scale(1.2,1.2);c.translate(0,-550);
  shadow(c,504,640,155);shadow(c,411,614,81);shadow(c,589,614,81);
  c.translate(-9,-9);
  box(c,375,591,268,61,10,'#8c604b',edge,5);
  box(c,375,584,268,58,10,'#ffddaf',edge,4);
  for(let j=0;j<3;j++)for(let i=0;i<12;i++){
    box(c,385+i*21,592+j*15,16,11,2,(i===11?'#e38362':'#fff9dc'),edge,2)
  }
  return s.toDataURL()
}
function plaque(c,p,d){
  const work=d.kind==='work';
  c.save();c.translate(0,-25);
  const app=d.station??'Codex';
  const title=work?(d.request?app+' · 等你确认':d.count?app+'  ·  '+d.count+' 项任务':app+' 工作台'):(d.name||'听音室');
  const subtitle=work?(d.request?'点屏幕回到会话':d.count?'正在工作':d.open?'正在运行 · 点屏幕切换':'动作预览'):[d.artist,d.album].filter(Boolean).join('  ·  ')||'Apple Music';
  label(c,title,98,725,33,ivory,552);label(c,subtitle,99,758,26,'#f7bf8e',552,450);
  if(work){
    for(let j=0;j<9;j++){
      const h=10+Math.abs(Math.sin(p.time*3+j*2.81))*28*(.25+.75*p.typing);
      box(c,674+j*14,732-h/2,8,h,4,'#93e4c9')
    }
    if(d.playing){oval(c,853,731,29,29,'#130e24','#e7b096',3);oval(c,853,731,12,12,honey);oval(c,853,731,4,4,edge)}
    else line(c,'M825 747L865 712M836 712H865V741',ivory,7)
  }else{
    for(const sign of [-1,1])at(c,782+sign*87,731,0,()=>{
      c.scale(sign,1);path(c,'M-17 -17L10 0L-17 17Z M10 -17H17V17H10Z',bone,bone,3)
    });
    oval(c,782,731,33,33,honey);
    if(d.playing){box(c,769,716,9,30,2,edge);box(c,786,716,9,30,2,edge)}
    else path(c,'M774 715L796 731L774 747Z',edge,edge,3)
  }
  c.restore();oval(c,912,294,24,24,edge,ivory,2);
  line(c,'M903 285L921 303M921 285L903 303',ivory,5)
}
export class Room {
  constructor(stage,player,rig){
    this.stage=stage;this.p=player;this.data={kind:'none'};this.angle=0;this.last=0;
    this.back=canvas();this.front=canvas();stage.before(this.back);stage.after(this.front);
    for(const c of [this.back,this.front])c.style.display='none';
    this.rig=rig;
  }
  async load(){
    const [background,props]=await Promise.all(ROOM_ART.map(async url=>{
      const i=new Image();i.src=url;await i.decode();return i
    }));
    this.props=props;
    const ctx=style(this.back.getContext('2d'));
    // All three paintings register the rear edge and the strip at the same height.
    ctx.drawImage(background,12,0,976,1008);
    const floor=window.persona==='gemini'?845:window.persona==='deepseek'?856:872;
    const footing=this.p.footSupport;
    for(const x of [443+footing,563-11*footing])shadow(ctx,x,floor+(873-floor)*footing,84);
    const mask=canvas(200,200).getContext('2d');
    mask.drawImage(this.back,0,0,200,200);
    this.alpha=mask.getImageData(0,0,200,200).data;
    // Move the desk into the rig between body and hands. The rear wall,
    // seat and footwell remain behind every piece of the character.
    const surface=canvas(1000,255),top=style(surface.getContext('2d'));
    top.drawImage(this.back,0,550,1000,255,0,0,1000,255);
    top.clearRect(0,0,1000,13);top.clearRect(0,216,1000,39);
    ctx.clearRect(0,563,1000,203);
    // In the listening room the right elbow rests behind the flat left hand.
    const support=canvas(1000,255),contactShade=style(support.getContext('2d'));
    if(this.p.deskSleeves && this.p.bare.R){
      shadow(contactShade,437,30,48);shadow(contactShade,548,55,71);
    }else{
      shadow(contactShade,410,51,63);shadow(contactShade,551,67,93);
    }
    // A raised hand passes in front of the monitor and turntable.
    const device=work=>{
      const layer=canvas(420,372),c=style(layer.getContext('2d'));
      c.scale(1.1,1.1);c.translate(0,-320);
      if(work){
        shadow(c,161,618,116);c.drawImage(props,58,649,561,533,31,384,261,248)
      }else{
        shadow(c,186,619,155);c.drawImage(props,55,116,562,446,48,390,305,241)
      }
      return layer.toDataURL()
    };
    const rig=this.rig;
    const pressed=canvas(54,39),key=pressed.getContext('2d');
    key.scale(3,3);box(key,1,2,16,10,2,'#f0b275',edge,2);
    const contact=pressed.toDataURL();
    for(const [id,src,w,h] of [['desk',surface.toDataURL(),1000,255],
      ['deskSupport',support.toDataURL(),1000,255],['deskKeys',keyboard(),1000,255],
      ['deskFingerR',contact,18,13],['deskFingerL',contact,18,13],
      ['deskPC',device(true),382,338],['deskLP',device(false),382,338]]){
      rig.parts.push({...rig.parts[0],id,name:id,group:'body',zIndex:100,opacity:1,src,
        bounds:{x:0,y:0,w,h},pivot:[w/2,h/2],meshCols:2,meshRows:2})
    }
  }
  update(data){
    this.p.desk=data.kind;this.p.request=!!data.request;
    if(data.kind!=='none'){
      this.data=data;
      if(this.src!==data.art){
        this.src=data.art;this.img=null;
        if(data.art){
          const i=new Image();i.onload=()=>{if(this.src===data.art)this.img=i};i.src=data.art
        }
      }
    }
  }
  position(opts){
    const k=this.p.booth;
    opts.zoom=.828-.068*k;opts.panX=.015+.028*k;opts.panY=-.128+.105*k
  }
  skin(part,opts){
    const {basePositions:src,deformedPositions:dst}=part;
    const k=this.p.booth,scale=1.402/opts.zoom;
    const id=part.meta.id,work=this.data.kind==='work';
    let x=0,y=(id==='deskPC'||id==='deskLP')?320:550;
    part.liveOpacity=id==='deskKeys'?(work?this.p.office:0):id==='deskPC'&&!work||id==='deskLP'&&work?0:k;
    if(id==='deskSupport')part.liveOpacity=work?0:k;
    if(k<.002){part.liveOpacity=0;return}
    if(id==='deskFingerR'||id==='deskFingerL'){
      const i=id==='deskFingerR'?0:1;
      part.liveOpacity=work&&this.p.office>.97?Math.max(0,(this.p.tapKeys[i]-.4)/.6):0;
      if(!part.liveOpacity)return;
      x=375+21*this.p.keyPose[i].column;y=612
    }
    for(let i=0;i<src.length;i+=2){
      dst[i]=561+(x+src[i]-500*(1+opts.panX))*scale;
      dst[i+1]=701+(y+src[i+1]-500*(1-opts.panY))*scale
    }
    part.bufferDirty=true;part.needsDeform=false
  }
  draw(){
    const k=this.p.booth;
    if(k<.004){
      if(this.visible){this.back.style.display=this.front.style.display='none';this.visible=false}
      this.last=this.p.time;
      return
    }
    if(!this.visible){this.back.style.display=this.front.style.display='block';this.visible=true}
    const a=k>.998?1:k;
    this.back.style.opacity=this.front.style.opacity=String(a);
    if(this.front.width!==this.stage.width)this.front.width=this.front.height=this.stage.width;
    const c=style(this.front.getContext('2d')),t=this.p.time,d=this.data;
    c.setTransform(this.front.width/1000,0,0,this.front.width/1000,0,0);
    c.clearRect(0,0,1000,1000);
    if(d.playing)this.angle=(this.angle+Math.min(.1,t-this.last)*tau*33.333/60)%tau;
    this.last=t;
    if(d.kind==='work')monitor(c,this.props,t,this.p,d);
    else deck(c,this.props,this.img,this.angle);
    c.globalAlpha=Math.min(1,Math.max(0,(k-.54)/.4));
    plaque(c,this.p,d);c.globalAlpha=1
  }
  composite(){
    const s=this.stage,out=this.merged??=canvas();
    if(out.width!==s.width)out.width=out.height=s.width;
    const c=out.getContext('2d');c.clearRect(0,0,s.width,s.height);
    c.globalAlpha=this.p.booth;c.drawImage(this.back,0,0,s.width,s.height);
    c.globalAlpha=1;c.drawImage(s,0,0);
    c.globalAlpha=this.p.booth;c.drawImage(this.front,0,0,s.width,s.height);c.globalAlpha=1;return out
  }
  contains(x,y){
    if(this.p.booth<.3)return false;
    const u=x/innerWidth*1000,v=y/innerHeight*1000;
    return this.alpha[4*(Math.floor(v/5)*200+Math.floor(u/5))+3]>80
  }
  hit(x,y){
    if(this.p.booth<.76||this.p.desk==='none')return;
    const u=x/innerWidth*1000,v=y/innerHeight*1000,d=this.data;
    if(Math.hypot(u-912,v-294)<41)return 'close';
    if(d.kind==='work'){
      if(v>654&&v<758&&u>805&&d.playing)return 'listen';
      if((u>24&&u<300&&v>382&&v<630)||(v>654&&v<758))return 'station'
    }else{
      if(v>654&&v<758)return u<648?'info':u<739?'prev':u<826?'toggle':'next';
      if(u>689&&v>351&&v<631)return 'info';
      if(u>44&&u<351&&v>392&&v<638)return 'toggle'
    }
  }
}
