#!/usr/bin/env python3
"""Overlay the series skeleton and check a full-body PNG. Requires Pillow 10.1+."""
import argparse
from pathlib import Path
import sys
import re
sys.dont_write_bytecode = True
from PIL import Image, ImageDraw, ImageFont, ImageChops
from pet import SPEC, proportions, read, verify

W,H=SPEC["canvas"]

def silhouette(image):
    """Register the whole figure once. Locate the neck, hem and shoe collar by width changes."""
    alpha=image.getchannel("A")
    if alpha.getextrema()==(255,255):
        # For flat backgrounds keep colour detail inside the figure.
        bg=Image.new("RGB",image.size,image.getpixel((0,0))[:3])
        alpha=ImageChops.difference(image.convert("RGB"),bg).convert("L").point(lambda n:255 if n>12 else 0)
    box=alpha.point(lambda n:255 if n>=48 else 0).getbbox()
    verify(box,"图中没有可见人物")
    x,y,r,b=box
    scale=min((W-24)/(r-x),1322/(b-y))
    size=round((r-x)*scale),round((b-y)*scale)
    offset=((W-size[0])//2,1346-size[1])
    result=Image.new("RGBA",(W,H))
    result.paste(image.crop(box).resize(size,Image.Resampling.LANCZOS),offset)
    mask=Image.new("L",(W,H))
    mask.paste(alpha.crop(box).resize(size),offset)
    rows=mask.point(lambda n:255 if n>=128 else 0).tobytes()
    # Ignore the tail and straps. The two widest runs at sock height locate the feet.
    def spans(y):
        return sorted((m.span() for m in re.finditer(b"\xff{16,}",rows[y*W:(y+1)*W])),
                      key=lambda pair: pair[1]-pair[0],reverse=True)
    feet=spans(1130)[:2]
    verify(feet,"没有找到双腿，请使用完整站姿或配套骨架")
    center=round(sum((a+b)/2 for a,b in feet)/len(feet))
    widths=[rows[y*W+max(0,center-175):y*W+min(W,center+175)].count(255) if y>850
            else rows[y*W:(y+1)*W].count(255) for y in range(H)]
    def width(y):
        return sum(widths[y-4:y+5])/9
    neck=min(range(385,605),key=width)+28
    hem=max(range(890,1110),key=lambda y:width(y-10)-width(y+10))
    collar=max(range(1110,1250),key=lambda y:width(y+11)-width(y-11))
    # Concealed joints are estimates from clothing boundaries, never rig measurements.
    bones={"neck":[None,0,neck],"hips":[None,0,hem-86]}
    for side in "RL":
        for name,value in (("shoulder",neck+62),("thigh",hem-56),("knee",hem+55),("shoe",collar+46)):
            bones[name+side]=[None,0,value]
    widths=[b-a for y in range(collar,1346) for a,b in spans(y)]
    verify(widths,"未找到鞋底，请使用完整站姿")
    return result,bones,offset[1],1346,max(widths),1346-collar

def measure(path,skeleton):
    im=Image.open(path).convert("RGBA")
    verify(im.getbbox(),"立绘全透明")
    if not skeleton and path.name=="avatar.png" and path.with_name("skeleton.json").is_file():
        skeleton=path.with_name("skeleton.json")
    if not skeleton:
        return (*silhouette(im),"Silhouette estimate")
    verify(im.size==(W,H),"骨架实测需要已配准的 1122×1402 原图")
    bones=read(skeleton)["bones"]
    rig=skeleton.with_name("rig.json")
    if rig.is_file():
        parts={p["id"]:p["bounds"] for p in read(rig)["parts"]}
        # Use the profile view, so a foreshortened front shoe doesn't lower the measured width.
        shoe=parts["shoe_L_stride"]
        floor=max(parts[k]["y"]+parts[k]["h"] for k in ("shoe_L","shoe_R"))
        return im,bones,im.getbbox()[1],floor,shoe["w"],shoe["h"],"Rig + profile shoe"
    return im,bones,im.getbbox()[1],im.getbbox()[3],None,None,"Rig"

def guide(path,output,skeleton=None):
    image,bones,top,floor,sw,sh,source=measure(path,skeleton)
    def mean(name):
        return sum(bones[name+s][2] for s in "RL")/2
    chin=bones["neck"][2]
    verify(chin>top,"请检查头顶和颈根位置")
    lines=[("Crown",top),("Chin",chin),("Shoulder",mean("shoulder")),("Hips",bones["hips"][2]),
           ("Knee",mean("knee")),("Ankle",mean("shoe")),("Sole",floor)]
    checks=[("Heads",(floor-top)/(chin-top),2.3,2.6),*proportions(bones)]
    if sw is not None: checks.extend([("Shoe W",sw,195,240),("Shoe H",sh,170,210)])
    passed=all(lo<=v<=hi for _,v,lo,hi in checks)
    print(path,source,"·","PASS" if passed else "FAIL",f"· {len(checks)}/16 项" + ("，待补侧鞋宽高" if sw is None else ""))
    print("  ".join(f"{label} {y:.2f}" for label,y in lines))
    canvas=Image.new("RGB",(W+480,H),"#fcfaf5")
    canvas.paste(image,(0,0),image)
    d=ImageDraw.Draw(canvas,"RGBA")
    def font(size): return ImageFont.load_default(size=size)
    ink="#203146"
    d.rectangle((W,0,W+480,H),fill="#f0eee7")
    d.text((W+32,42),"RIG GUIDE",font=font(36),fill=ink)
    d.text((W+34,104),source,font=font(24),fill=ink)
    d.text((W+34,149),("PASS" if passed else "FAIL")+f"   {len(checks)}/16",font=font(34),fill="#03776d" if passed else "#bf3325")
    d.text((W+34,231),"Measure                 Value         Range",font=font(21),fill=ink)
    for i,(label,v,lo,hi) in enumerate(checks):
        ok=lo<=v<=hi
        print(f'{"PASS" if ok else "FAIL"}  {label:14} {v:7.2f}  [{lo}, {hi}]')
        y=285+i*55
        color=ink if ok else "#bf3325"
        d.line((W+32,y-10,W+447,y-10),fill="#d1d4cc")
        for x,text in [(32,label.replace("→","-")),(215,f"{v:.2f}"),(331,f"{lo}-{hi}")]:
            d.text((W+x,y),text,fill=color,font=font(21))
    d.text((W+32,1220),"Dragon skeleton",fill="#047b78",font=font(24))
    d.text((W+32,1268),"Candidate landmarks",fill="#ad4417",font=font(24))
    d.text((W+32,1330),"1122 x 1402   /   px",font=font(20),fill=ink)
    ref=SPEC["bones"]
    d.line((W//2,0,W//2,H),fill="#117772a0",width=2)
    for name,(parent,x,y) in ref.items():
        if parent:
            d.line((*ref[parent][1:],x,y),fill="#008c86bc",width=5)
        d.ellipse((x-6,y-6,x+6,y+6),fill="#008c86",outline="white",width=2)
    for name,y in lines:
        d.line((0,y,W,y),fill="#da501ac0",width=2)
        label=f"{name}  {y:.0f}"
        yy=max(17,min(H-17,y))
        d.rectangle((0,yy-16,172,yy+16),fill="#fff4dfeb")
        d.text((9,yy-12),label,font=font(20),fill="#92350f")
    output.parent.mkdir(parents=True,exist_ok=True)
    canvas.save(output,"PNG")
    print(output)
    return passed

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("png",type=Path)
    parser.add_argument("output",type=Path,nargs="?")
    parser.add_argument("--skeleton",type=Path,help="与原图同坐标的 skeleton.json 或 recipe.json")
    args=parser.parse_args()
    target=args.output or args.png.with_name(args.png.stem+"-guide.png")
    verify(target.resolve()!=args.png.resolve(),"输出文件不能覆盖原图")
    sys.exit(0 if guide(args.png,target,args.skeleton) else 1)
