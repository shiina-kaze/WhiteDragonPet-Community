// Both the app capture and creator reel sample the painted edge in its
// deformed WebGL triangle. Neither a bone angle nor a layer count sees a flare.
import assert from 'node:assert/strict';
import {measureHems} from './trousers.mjs';

export function hemProbe(p,rig,img){
  const {meshCols:w,meshRows:h,bounds:b}=rig.parts.find(x=>x.id==='shorts');
  const fit=measureHems(img,b,p.rest);
  assert.ok(fit,'missing central inseam');
  p.splitShorts=true;
  p.looseShorts=fit.loose;
  return fit.panels.map(measure);

  function measure(hem){
    const {side,col,r}=hem,id='shorts_'+side;
    const leg=rig.parts.find(x=>x.id==='leg_'+side+'_upper').bounds;
    hem.center=leg.x+leg.w/2;
    p.bindings[id]=p.bindings.shorts;
    const pos=[];
    for(let j=0;j<=h;j++)for(let i=0;i<=w;i++)pos.push(b.x+i*b.w/w,b.y+j*b.h/h);
    const dst=new Float32Array(pos.length);
    const part={meta:{id,hem},basePositions:new Float32Array(pos),deformedPositions:dst};
    function point(x){
      const col=x-b.x;
      let row=b.h-1;
      while(row>=0&&img.data[(row*img.width+col)*4+3]<130)row--;
      assert.ok(row>0);
      const u=(col+.5)*w/b.w,v=(row+.5)*h/b.h;
      const i=Math.floor(u),j=Math.floor(v),a=u-i,d=v-j;
      return [0,1].map(k=>{
        const tl=(j*(w+1)+i)*2+k,bl=tl+2*(w+1);
        return a+d<1?dst[tl]*(1-a-d)+dst[tl+2]*a+dst[bl]*d:
          dst[bl+2]*(a+d-1)+dst[bl]*(1-a)+dst[tl+2]*(1-d)
      })
    }
    const outside=side==='R'?-1:1;
    let stripe=col+outside*Math.round(img.width*.22);
    if(fit.loose){
      const painted=x=>{
        if(x<0||x>=img.width)return false;
        for(let y=img.height-1;y>=0;y--)if(img.data[4*(img.width*y+x)+3]>=130)return true;
        return false
      };
      while(stripe!==col && !painted(stripe))stripe-=outside;
    }
    const ranges=new Map();
    return frame=>{
      p.skin(part);
      assert.ok(part.liveOpacity);
      const [x0,y0]=point(b.x+col-r),[x1,y1]=point(b.x+col+r);
      const [hx,hy]=frame.points['thigh'+side],[kx,ky]=frame.points['knee'+side];
      assert.ok(Math.hypot(hx-p.points['thigh'+side][0],hy-p.points['thigh'+side][1])<.01,'capture and replay differ');
      const dx=x1-x0,dy=y1-y0;
      if(!fit.loose){
        const angle=Math.asin(Math.abs(dx*(kx-hx)+dy*(ky-hy))/(Math.hypot(dx,dy)*Math.hypot(kx-hx,ky-hy)));
        return {side,degrees:angle*180/Math.PI}
      }
      // Compare to the garment's own cut, in pelvis coordinates. Track the
      // outer stripe over repeated steps, apart from the change of heading.
      const [u,v,tx,ty]=p.matrices.hips;
      const angle=Math.atan2(u*dy-v*dx,u*dx+v*dy)-Math.atan(hem.slope);
      const [x,y]=point(b.x+stripe);
      const horizontal=u*(x-tx)+v*(y-ty),vertical=u*(y-ty)-v*(x-tx);
      const key=(p.right?'R':'L')+(p.run>.5?'run':'walk');
      const range=ranges.get(key)??[horizontal,horizontal,vertical,vertical];
      if(p.move>.98){
        range[0]=Math.min(range[0],horizontal);range[1]=Math.max(range[1],horizontal);
        range[2]=Math.min(range[2],vertical);range[3]=Math.max(range[3],vertical);
        ranges.set(key,range)
      }
      return {side,degrees:Math.abs(angle)*180/Math.PI,excursion:Math.hypot(range[1]-range[0],range[3]-range[2])/b.w}
    }
  }
}
