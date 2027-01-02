// Pick the frontmost visible texel in the *current* triangulated skin, including a raised palm.
const maps = new Map();
export async function prepareTouch(rig) {
  await Promise.all(rig.parts.map(async p => {
    const img=new Image(); img.src=p.src; await img.decode();
    const canvas=document.createElement('canvas');
    canvas.width=img.width;canvas.height=img.height;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(img,0,0);
    const {data}=ctx.getImageData(0,0,img.width,img.height);
    maps.set(p.id,{width:img.width,height:img.height,data});
  }));
}
// Signed distances from the wrist pivot to the two painted edges.
// The atlas and the open palm can have different pixel densities.
export function wristEdges({id,bounds:{x,y,w,h}},[,wx,wy]){
  const {data,width,height}=maps.get(id);
  const row=Math.floor((wy-y)*height/h);
  let left=width,right=-1;
  for(let i=0;i<width;i++){
    if(data[4*(row*width+i)+3]>=128){left=Math.min(left,i);right=i}
  }
  if(right<left)throw Error(id+' has no ink at the wrist');
  return [x-wx+w*left/width,x-wx+w*(right+1)/width];
}
// Reuse the decoded hit maps. Alpha-weighted column centres follow the
// actual lash curve even when the PNG has padding or a tilted outer corner.
export function lidCurve({id,bounds:{x,y,w,h}}){
  const {data,width,height}=maps.get(id);
  const centers=[];
  for(let i=0;i<width;i++){
    let mass=0,moment=0;
    for(let j=0;j<height;j++){
      const a=data[4*(j*width+i)+3];
      mass+=a;moment+=a*(j+.5);
    }
    if(mass)centers.push([i,y+h*moment/(mass*height)]);
  }
  if(!centers.length)throw Error(id+' is transparent');
  const first=centers[0][0],span=centers.at(-1)[0]-first+1;
  const curve=Array.from({length:span},(_,i)=>{
    const samples=centers.filter(([col])=>Math.abs(col-first-i)<=2);
    if(!samples.length)return centers.find(([col])=>col>first+i)[1];
    return samples.reduce((sum,[,v])=>sum+v,0)/samples.length;
  });
  return {x:x+w*first/width,w:w*span/width,center:u=>curve[Math.max(0,Math.min(span-1,Math.floor(u*span)))]};
}
function intersect(part,x,y){
  const {deformedPositions:v,uvs,grid:{rows,cols}}=part;
  const tex=maps.get(part.meta.id);
  function triangle(a,b,c){
    const ax=v[a],ay=v[a+1],bx=v[b]-ax,by=v[b+1]-ay,cx=v[c]-ax,cy=v[c+1]-ay;
    const det=bx*cy-by*cx;
    if(Math.abs(det)<1e-7)return;
    const s=((x-ax)*cy-(y-ay)*cx)/det,t=(bx*(y-ay)-by*(x-ax))/det;
    if(s<0||t<0||s+t>1)return;
    const uv=n=>uvs[a+n]*(1-s-t)+uvs[b+n]*s+uvs[c+n]*t;
    const u=Math.floor(uv(0)*tex.width),w=Math.floor(uv(1)*tex.height);
    if(tex.data[4*(w*tex.width+u)+3]*part.liveOpacity>=40){
      const b=part.meta.bounds;
      return [b.x+b.w*uv(0),b.y+b.h*uv(1)];
    }
  }
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
    const a=2*(row*(cols+1)+col),b=a+2*(cols+1);
    const p=triangle(a,b,a+2)||triangle(a+2,b,b+2);
    if(p)return p;
  }
}
export function pick(parts,bones,bindings,x,y){
  for(let i=parts.length-1;i>=0;i--){
    const p=parts[i],id=p.meta.id;
    if(id.startsWith('desk')||!p.meta.visible||p.liveOpacity<.15)continue;
    const point=intersect(p,x,y);
    if(!point)continue;
    const [u,v]=point;
    if(id.startsWith('tail'))return 'tail';
    const bone=bindings[id].bone;
    if(/^(lace|bead)_/.test(id))return bone==='head'?'horn':'charm';
    if(id.startsWith('wing_'))return bone==='chest'?'hand':'wing';
    if(id.startsWith('arm_')){
      const side=id[4],shoulder=bones['shoulder'+side][2];
      if(bindings['wing_'+side].bone==='shoulder'+side && v<shoulder+.45*(bones['elbow'+side][2]-shoulder))return 'wing';
    }
    if(id.startsWith('shoe'))return 'shoe';
    if(/^(hand|arm|forearm|cuff)/.test(id))return 'hand';
    if(/^(eye|mouth)/.test(id))return 'cheek';
    if(id==='head_hood'){
      const {x,y,w,h}=p.meta.bounds;
      const offset=Math.abs((u-x)/w-.5),height=(v-y)/h;
      if((height<.33 && offset>.15)||(height<.8 && offset>.32))return 'horn';
      const eyes=(bones.eyeL[2]+bones.eyeR[2])/2;
      if(offset<.29 && v>eyes-.12*h && v<bones.jaw[2]+.09*h)return 'cheek';
      return 'head';
    }
    if(id==='hair_curl')return 'head';
    if(id==='pendant')return 'charm';
    return 'body';
  }
  return null;
}
