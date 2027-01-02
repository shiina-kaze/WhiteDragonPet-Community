// Export only. No backdrop is drawn in the transparent desktop window.
export function capture(stage,joints,dragon,opts) {
  const n=1200;
  for(const el of [stage,joints])el.style.width=el.style.height=n/Math.min(2,devicePixelRatio)+'px';
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  canvas.width=1080;canvas.height=n;
  const bg=ctx.createLinearGradient(110,0,980,n);
  bg.addColorStop(0,'#fff8ed');bg.addColorStop(.62,'#e4dfee');bg.addColorStop(1,'#c2c1da');
  dragon.frame=(t,film,motion)=>{
    const trace=dragon.seek(t,!film&&t===3.21);
    ctx.fillStyle=film?bg:t%2<1?'#eeeaf3':'#303144';
    ctx.fillRect(0,0,1080,n);
    // drawImage reads the untransformed WebGL buffer, not its CSS mirror.
    ctx.save();
    if(trace.facing.mirrored){ctx.translate(canvas.width,0);ctx.scale(-1,1)}
    const k=n*.828/1402,scale=1-trace.ground.up/405;
    ctx.save();
    if(motion){ctx.translate(54,60);ctx.scale(.9,.9)}
    ctx.translate(525+trace.ground.x*k,1127);
    ctx.scale(scale,.139*scale);
    const shade=ctx.createRadialGradient(0,0,0,0,0,243);
    shade.addColorStop(0,'rgba(55,31,79,'+.27*scale+')');
    shade.addColorStop(1,'rgba(55,31,79,0)');
    ctx.fillStyle=shade;ctx.fillRect(-245,-245,490,490);ctx.restore();
    if(motion || trace.room!=='none')ctx.drawImage(dragon.composited(),0,60,1080,1080);
    else ctx.drawImage(stage,-60,0,n,n);
    ctx.drawImage(joints,-60,0,n,n);
    ctx.restore();
    // Record the actual camera after desk zoom, canvas crop and mirror.
    const side=motion || trace.room!=='none'?1080:n,sign=trace.facing.mirrored?-1:1;
    const unit=opts.zoom*side/1402;
    trace.projection=[540+sign*(opts.panX*side/2-561*unit),600-opts.panY*side/2-701*unit,sign*unit,unit];
    return {trace,image:canvas.toDataURL('image/png').split(',')[1]};
  };
}
