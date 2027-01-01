// Find the inseam in the supplied front texture. One-piece garments retain
// their original binding. Coordinates are in rig pixels, as in the skin.
export function measureHems({data,width:w,height:h},bounds,bones){
  const edge=i=>{
    let j=h-1;
    while(j>=0 && data[4*(j*w+i)+3]<130)j--;
    return j
  };
  let split=Math.round(w/2);
  for(let i=Math.ceil(.4*w);i<.6*w;i++)if(edge(i)<edge(split))split=i;
  const height=edge(split),span=Math.round(w*.18),r=Math.max(1,Math.round(w*.052));
  const sx=bounds.w/w,sy=bounds.h/h;
  const panels=[];
  for(const side of ['R','L']){
    const col=split+(side==='R'?-span:span),a=edge(col-r),b=edge(col+r);
    if(Math.min(a,b)-height<h*.09 || height<0)return null;
    panels.push({side,cx:bounds.x+(col+.5)*sx,cy:bounds.y+((a+b)/2+.5)*sy,
      slope:(b-a)*sy/(2*r*sx),col,r});
  }
  // Long, loose shorts cover the thigh down to the knee. Both panels must
  // stay in front of the legs. Measure the opening in the painted texture.
  const loose=panels.every(({side,cy})=>{
    const knee=bones['knee'+side][2];
    return knee-cy<(bones['shoe'+side][2]-knee)/3
  });
  if(loose){
    const row=Math.floor((height+h-1)/2);
    let left=split,right=split;
    while(left>split-span && edge(left)<row)left--;
    while(right<split+span && edge(right)<row)right++;
    for(const hem of panels)Object.assign(hem,{half:bounds.w/2,waist:bounds.y,
      seam:bounds.x+(split+.5)*sx,fork:bounds.y+height*sy,
      fold:(hem.side==='R'?split-left:split-right)*sx})
  }
  return {split,panels,loose}
}

// Keep a single source layer in the pack. Both cuffs use its own pixels,
// including the straps, and a common waist above the fork.
export async function fitTrousers(manifest,player){
  const shorts=manifest.parts.find(p=>p.id==='shorts');
  const img=new Image();img.src=shorts.src;await img.decode();
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  const w=canvas.width=img.width,h=canvas.height=img.height;
  ctx.drawImage(img,0,0);
  const fit=measureHems(ctx.getImageData(0,0,w,h),shorts.bounds,player.rest);
  if(!fit)return;
  for(const hem of fit.panels){
    const far=hem.side==='R',id='shorts_'+hem.side;
    ctx.clearRect(0,0,w,h);
    ctx.drawImage(img,0,0);
    // Center the cuff on the skin actually painted under it. A pocket
    // or strap can shift the apparent center away from the bone pivot.
    const leg=manifest.parts.find(p=>p.id==='leg_'+hem.side+'_upper').bounds;
    hem.center=leg.x+leg.w/2;
    ctx.clearRect(far?fit.split+1:0,0,far?w:fit.split-1,h);
    manifest.parts.push({...shorts,id,name:id,src:canvas.toDataURL(),hem});
    player.bindings[id]=player.bindings.shorts
  }
  player.looseShorts=fit.loose;
  player.splitShorts=true
}
