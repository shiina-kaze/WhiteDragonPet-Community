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
export function pick(parts,x,y){
  for(let i=parts.length-1;i>=0;i--){
    const p=parts[i],id=p.meta.id;
    if(id.startsWith('desk')||!p.meta.visible||p.liveOpacity<.15)continue;
    const point=intersect(p,x,y);
    if(!point)continue;
    const [u,v]=point;
    if(id.startsWith('tail'))return 'tail';
    if((window.payload.id??window.payload.card?.id)==='claude' && window.payload.rig.version.startsWith('2.')){
      if(/^(lace|bead)_/.test(id))return 'horn';
      if(id.startsWith('wing_') || (id.startsWith('arm_') && v<615))return 'wing';
    }
    if(id.startsWith('wing'))return window.persona==='gemini'?'hand':'wing';
    if(id.startsWith('shoe'))return 'shoe';
    if(/^(hand|arm|forearm|cuff)/.test(id))return 'hand';
    if(/^(eye|mouth)/.test(id))return 'cheek';
    if(id==='head_hood'){
      if(window.persona==='deepseek'){
        if(v>226 && v<479 && (u<355 || u>695))return 'horn'
      }else if(window.persona==='gemini'){
        if(v<290 && (u<377 || u>651))return 'horn'
      }else if(v<201 && ((u<436&&u>287)||(u>605&&u<778)))return 'horn';
      if(u>380 && u<697 && v>352 && v<516)return 'cheek';
      return 'head';
    }
    if(id==='hair_curl')return 'head';
    if(/^(bead|pendant|lace)/.test(id))return 'charm';
    return 'body';
  }
  return null;
}
