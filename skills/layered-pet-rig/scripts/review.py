#!/usr/bin/env python3
"""Render a pack in PetStudio for macOS, or audit an existing motion capture with Python 3.10+."""
import argparse
import math
from pathlib import Path
import subprocess
import tempfile
import sys
sys.dont_write_bytecode = True  # Keep the signed app bundle read-only.
from bind import read, verify, png_size
from pet import unpack, digest, custom_flag
from anatomy import arm_swings, gait_samples, motion as anatomy_board, project, wave_peaks

def inspect_pose(f,i):
    pose=f["facing"]
    verify(pose["heads"]==["head_hood"] and pose["mirrored"]==f["gait"]["right"],f"{i} 帧 · 整体朝向不一致")
    verify(not (f["seated"]>.004 and pose["mirrored"]),f"{i} 帧 · 入座时仍在镜像")
    verify(sorted(x.split("_")[1] for x in pose["shoes"])==["L","R"],f"{i} 帧 · 缺鞋或重影")
    verify("ink" in pose and "order" in pose,f"{i} 帧 · 缺少绘制顺序或透明边界，请使用配套播放器复拍")
    left,top,right,bottom=pose["ink"]
    verify(left<right and top<bottom,f"{i} 帧 · 角色全透明")
    verify(0<left and right<1 and 0<top and bottom<1,f"{i} 帧 · 角色裁切越界 {pose['ink']}")
    verify([layer for layer in pose["order"] if layer.startswith("shorts")]==["shorts"],f"{i} 帧 · 短裤应整张随髋")
    shoe="shoe_L_stride" if f["gait"]["walk"]>=.39 else "shoe_L"
    verify(shoe in pose["shoes"] and "shoe_R" in pose["shoes"],f"{i} 帧 · 迈步鞋切换错误")


def inspect_wink(frames):
    values=[f["wink"] for f in frames]
    verify(values[0]<.01 and values[-1]<.01 and max(values)==1,"缺少完整的睁眼、单眼闭合和恢复")
    peak=values.index(1)
    verify(all(a<=b for a,b in zip(values[:peak],values[1:])) and
           all(a>=b for a,b in zip(values[peak:],values[peak+1:])),"单眼闭合或睁开时反弹")
    hold=[f["time"] for f in frames if f["wink"]==1]
    verify(.30<=hold[-1]-hold[0]<=.36,"单眼闭合保持时长异常")
    for f in frames:
        w,e=f["wink"],f["facing"]["eyes"]
        if w<=0: continue
        verify(e["eye_L_closed"]==0 and e["eye_L_lash"]==1,"眨眼时另一只眼跟着闭合")
        verify(e["eye_R_white"]==e["eye_R_iris"],"虹膜与眼白未同步")
        if w>=.86: verify(e["eye_R_white"]==0,"闭眼仍有眼白")
        if w>=.95: verify(e["eye_R_lash"]==0 and e["eye_R_closed"]==1,"闭眼睫毛重影")
        if w<=.85: verify(e["eye_R_closed"]==0,"过早出现笑眼")
    return len(frames)


def inspect_gait(frames):
    initial=frames[0]["points"]
    eyes=math.dist(initial["eyeL"],initial["eyeR"])
    span=initial["shoeL"][0]-initial["shoeR"][0]
    verify(eyes>0 and span>0,"请检查双眼和左右脚标定")
    switches,slips=[],[]
    for i,f in enumerate(frames):
        p,g,pose=f["points"],f["gait"],f["facing"]
        verify(abs(math.dist(p["eyeL"],p["eyeR"])-eyes)<.01,f"{i} 帧 · 眼距跳变")
        if not i: continue
        prev=frames[i-1]["gait"]
        q=frames[i-1]["points"]
        if g["right"]!=prev["right"]:
            verify(prev["walk"]<.06 and q["shoeL"][0]-q["shoeR"][0]>.7*span,f"{i} 帧 · 收步前换向")
            switches.append(i)
        if g["walk"]<=.16: continue
        far,near="RL"
        order=pose["order"]
        def ordered(*layers):
            verify(all(layer in order for layer in layers) and
                   all(order.index(a)<order.index(b) for a,b in zip(layers,layers[1:])),
                   f"{i} 帧 · 遮挡顺序错误 {' < '.join(layers)}")
        for wing in ("wing_L","wing_R"):
            for limb in ("arm_"+far+"_sleeve","hand_"+far,"cuff_"+far):
                ordered(wing,limb,"hoodie")
        for limb in ("arm_"+near+"_sleeve","hand_"+near,"cuff_"+near):
            ordered("hoodie",limb,"head_hood")
        ordered("leg_R_upper","leg_L_upper","shorts")
        # These are rigid links while travelling, including through the speed ramp.
        for side in "RL":
            joints = [name+side for name in ("shoulder","elbow","wrist","hand")]
            for a,b in zip(joints,joints[1:]):
                verify(abs(math.dist(p[a],p[b])-math.dist(initial[a],initial[b])) < .01,
                       f"{i} 帧 · 走跑 {a}→{b} 骨长跳变")
            for a,b,c,limit in zip(joints,joints[1:],joints[2:],(65,90)):
                u,v=math.dist(p[a],p[b]),math.dist(p[b],p[c])
                verify(u*v>0 and math.dist(p[a],p[c])**2 >= u*u+v*v-2*u*v*math.cos(math.radians(limit)),
                       f"{i} 帧 · 走跑 {b} 反折，夹角小于 {limit}°")
        if g["walk"]<.94: continue
        # All trace coordinates are in the native, left-facing rig.
        for side,shift in (("L",0),("R",.5)):
            (x,y),(a,b),(c,d)=[p[n+side] for n in ("thigh","knee","shoe")]
            verify((a-x)*(d-y)-(b-y)*(c-x)<0,f"{i} 帧 · {side} 膝关节反向或折叠")
            # A flat sole needs two consecutive samples outside heel roll, toe-off and speed ramps.
            def flat(step):
                return (step["walk"]>.99995 and (step["run"]<.00005 or step["run"]>.99995)
                        and .082<(step["phase"]+shift)%1<step["stance"]*.72)
            if flat(g) and flat(prev) and f["mode"] in ("walk","run"):
                dx=prev["travel"]-g["travel"]
                drift=max(math.dist((p[k+side][0]+dx,p[k+side][1]),q[k+side]) for k in ("shoe","toe"))
                verify(drift<.05,f"{i} 帧 · {side} 鞋底漂移 {drift:.3f} px")
                slips.append(drift)
    verify(slips,"缺少匀速支撑帧")
    return switches,slips

def inspect_stride(frames, trailing=False):
    """Measure the passing pose against this rig's shin, independently of layer counts."""
    rest=frames[0]["points"]
    shin=sum(math.dist(rest["knee"+s],rest["shoe"+s]) for s in "LR")/2
    minimum=.05*shin
    closest={}
    for i,frame in enumerate(frames):
        g,p=frame["gait"],frame["points"]
        if g["walk"]<.94: continue
        side="右" if g["right"] else "左"
        if trailing or frame.get("facing",{}).get("trailing"):
            for joint in ("tail2","tailTip"):
                verify((p[joint][0]-p["hips"][0])>0,f"{i} 帧 · 向{side}走时尾巴在身前，检查 {joint}")
        gap=math.dist(p["shoeR"],p["shoeL"])
        verify(gap>=minimum,f"{i} 帧 · 双踝过近 {gap:.1f}，检查过脚和支撑腿")
        if side not in closest or gap<closest[side]["gap"]:
            closest[side]=dict(frame=i,gap=round(gap,2))
    return closest

def inspect_bare_arms(frames,sides):
    # Use the standing frame as the length reference. Perspective can shorten
    # an exposed arm, but it cannot add reach to either bone.
    if not sides: return
    ref=frames[0]["points"]
    for i,f in enumerate(frames):
        if f["seated"]<=.5: continue
        pose=f["facing"]
        p=f["points"]
        for side in sides:
            verify("forearm_"+side in pose["forearms"],f"{i} 帧 · {side} 前臂缺失")
            for a,b,minimum in [("elbow","wrist",.70),("shoulder","elbow",.20)]:
                length=math.dist(p[a+side],p[b+side])
                original=math.dist(ref[a+side],ref[b+side])
                verify(minimum*original<=length<=original+.01,
                       f"{i} 帧 · {side} {a}→{b} 投影长度 {length:.2f}，站姿 {original:.2f}，检查关节拉伸或折叠")


def inspect_arm_pixels(path,frame):
    """Measure flesh inside the rendered outline, in capture pixels."""
    from PIL import Image
    shoulder,elbow,wrist=[project(frame,frame["points"][key+"R"]) for key in ("shoulder","elbow","wrist")]
    upper,lower=math.dist(shoulder,elbow),math.dist(elbow,wrist)
    ex,ey=elbow
    wx,wy=wrist
    u,v=(ex-wx)/lower,(ey-wy)/lower
    a,b=(shoulder[0]-ex)/upper,(shoulder[1]-ey)/upper
    angle=math.degrees(math.atan2(abs(u*b-v*a),-u*a-v*b))
    verify(angle>=65,f"{path.name} · 站姿肘弯折叠 {angle:.1f}°")
    with Image.open(path) as source:
        image=source.convert("RGB")
    # Use this frame's own forearm as the reference, independent of skin tone.
    ref=image.getpixel((int((wx+ex)/2),int((wy+ey)/2)))
    def inside(x,y):
        return math.dist(ref,image.getpixel((int(x),int(y))))<100
    radius=round(min(upper,lower)*.22)
    for n in range(24):
        t=n*math.pi/12
        verify(all(inside(ex+r*math.cos(t),ey+r*math.sin(t)) for r in range(radius+1)),
               f"{path.name} · 圆肘压扁或有横切线，检查肘心半径 {radius} px")
    verify(all(inside(ex+r*a,ey+r*b) for r in range(round(upper*.28))),
           f"{path.name} · 袖口遮住上臂或肘弯断开")
    # Scan both edges through the join. A central sample misses a jutting cuff.
    worst=0
    for side in (-1,1):
        widths=[]
        for h in range(-3,5):
            width=0
            while width<.60*lower and inside(wx+h*u+side*width*v,wy+h*v-side*width*u):
                width+=1
            verify(.13*lower<=width<.60*lower,f"{path.name} · 腕口中断或重叠，侧 {side} 半宽 {width} px")
            widths.append(width)
        worst=max(worst,max(abs(x-y) for x,y in zip(widths,widths[1:])))
    verify(worst<=4,f"{path.name} · 腕口轮廓突变 {worst} px")
    return angle,radius,worst


def inspect_wave(root,motion):
    trace=root/"trace.json"
    verify(trace.is_file(),"缺少站立挥手 wave/trace.json，请用新版宿主复拍")
    frames=read(trace)
    verify(len(frames)==120,"需要 wave 模式 120 帧")
    ref=motion[0]["points"]
    bare=motion[0]["facing"]["bareForearms"]
    metrics=[]
    for i,f in enumerate(frames):
        file=root/f"{i:04d}.png"
        inspect_pose(f,i)
        verify(abs(f["time"]-i/30)<1e-5 and png_size(file)==(1080,1200),f"wave {i} · 时间或画幅不符")
        verify(f["room"]=="none" and f["seated"]==0 and f["gait"]["walk"]==0,f"wave {i} · 非原地站姿")
        order=f["facing"]["order"]
        verify(f["facing"]["bareForearms"]==bare and "projection" in f,f"wave {i} · 配方或相机记录不匹配")
        verify(("hand_open" in order) != ("hand_R" in order),f"wave {i} · 右手缺失或重影")
        for side in bare:
            for a,b in (("shoulder","elbow"),("elbow","wrist")):
                length=math.dist(f["points"][a+side],f["points"][b+side])
                original=math.dist(ref[a+side],ref[b+side])
                verify(abs(length-original)<.01,f"wave {i} · {side} {a}→{b} 偏离站立骨长")
        if f["wave"]>.95:
            verify("hand_open" in order and f["points"]["handR"][1]<f["points"]["elbowR"][1],
                   f"wave {i} · 高位未张掌或手掌低于肘")
        if "R" in bare and f["wave"]>.40:
            verify("cuff_R" not in order and "forearm_R" in order and "hand_open" in order and
                   order.index("hand_open")<order.index("forearm_R"),f"wave {i} · 张掌与裸臂遮挡顺序错误")
            metrics.append(inspect_arm_pixels(file,f))
    wave=[f["wave"] for f in frames]
    verify(wave[0]<.01 and wave[-1]<.01 and max(wave)>.99,"站立挥手未完整抬起和落下")
    xs=[f["points"]["handR"][0] for f in frames if f["wave"]>.95]
    turns=sum((x-y)*(z-y)>0 for x,y,z in zip(xs,xs[1:],xs[2:]))
    verify(turns>=2 and max(xs)-min(xs)>20,"站立挥手未完成左右摆动")
    print("站立挥手 · 120 帧，最高、最左、最右",wave_peaks(frames))
    if metrics:
        print(f"裸臂张掌 {len(metrics)} 帧 · 最小肘角 {min(m[0] for m in metrics):.2f}°，"
              f"肘心实色半径 ≥ {min(m[1] for m in metrics)} px，腕口相邻截面最大变化 {max(m[2] for m in metrics)} px")
    return frames


def inspect_support(f,i):
    p=f["points"]
    verify(set(f["facing"]["forearms"])=={"forearm_R","forearm_L"},f"{i} 帧 · 坐姿前臂缺失")
    rise=p["elbowR"][1]-p["wristR"][1]
    dist=math.dist(p["elbowR"],p["wristR"])
    if "R" in f["facing"].get("bareForearms",[]):
        supported=rise>.8*dist and 787<=p["elbowR"][1]<=827
        detail=f"elbowR.y={p['elbowR'][1]:.1f}（需 787–827），rise/dist={rise/max(dist,1e-6):.2f}（需 >0.80），请调 elbowR→wristR 骨长或 jaw 骨点"
    else:
        supported=120<rise<219
        detail=f"rise={rise:.1f}（需 120–219），请复核座高和肘腕距离"
    verify(supported and p["elbowR"][1]>p["shoulderR"][1],
           f"{i} 帧 · 托腮前臂未正确支撑（{detail}）")
    verify(p["handR"][1]<p["head"][1]+40 and p["handL"][1]>p["elbowL"][1],
           f"{i} 帧 · 检查手背贴腮和另一只手的位置")

def inspect_turns(root,trailing=False):
    frames=read(root/"trace.json")
    verify(len(frames)==240,"需要 turns 模式 240 帧")
    for i,f in enumerate(frames):
        inspect_pose(f,i)
        verify(abs(f["time"]-i/30)<1e-5 and png_size(root/f"{i:04d}.png")== (1080,1200),f"{i} 帧 · 转向录制不完整")
        verify(.05<f["facing"]["ink"][0] and f["facing"]["ink"][2]<.95,f"{i} 帧 · 折返画面横向裁切")
    switches,slips=inspect_gait(frames)
    print("折返 · 支撑段",len(slips),"最大鞋底漂移",round(max(slips),6),"px")
    verify(len(switches)==2 and 98<=switches[0]<126 and 214<=switches[1]<240,"未完成两次折返")
    for a,b,right in [(24,68,False),(126,150,True),(158,184,True)]:
        rows=frames[a:b]
        verify(all(f["gait"]["right"]==right for f in rows) and
               rows[-1]["gait"]["travel"]>rows[0]["gait"]["travel"],f"{a} 帧后未向目标方向行进")
    return frames,switches,inspect_stride(frames,trailing)

def inspect(root,trailing=False,sleeve=False,bare=None):
    trace=read(root/"trace.json")
    verify(len(trace)==360, "需要 motion 模式 360 帧")
    if bare is not None: verify(trace[0]["facing"]["bareForearms"]==bare,"实拍与角色包裸臂标记不一致")
    inspect_bare_arms(trace,trace[0]["facing"].get("bareForearms",[]) if bare is None else bare)
    for i,f in enumerate(trace):
        def require(condition,msg):
            verify(condition,f"{i:04d} 帧 · {msg}")
        require(abs(f["time"]-i/30)<1e-5,"时间轴跳帧")
        require(f["layers"]==42 and f["bones"]==33,"图层或骨骼不匹配")
        require(all(math.isfinite(v) for xy in f["points"].values() for v in xy),"坐标无效")
        require(png_size(root/f"{i:04d}.png")== (1080,1200),"实拍帧尺寸不对")
        inspect_pose(f,i)
        if 15<=i<99:
            require(f["mode"]==("walk" if i<64 else "run"),"步态未切换")
            for side in "RL":
                for a,b in [("thigh","knee"),("knee","shoe")]:
                    require(math.dist(f["points"][a+side],f["points"][b+side])>4,"腿部关节重合")
        if f["seated"]>.01:
            require(f["gait"]["walk"]<.06 and f["mode"]=="idle","坐下时仍在跑步")
            require(f["points"]["shoeL"][0]>f["points"]["shoeR"][0],"坐姿双脚交叉")
        if 144<=i<165:
            if sleeve or f.get("facing",{}).get("forearms"): inspect_support(f,i)
            require(f["room"]=="listen" and f["seated"]==1 and f["hands"]==["listen","listen"]
                    and not any(f["keys"]),"听歌还在打字或手势不对")
        if 175<=i<298:
            require(f["room"]=="work" and f["seated"]==1,"办公桌落座异常")
            if f["wave"]>=.018: require(not any(f["keys"]),"挥手时仍触键")
        if i>=315: require(f["seated"]==0,"起身未完成")
    verify(max(f["wave"] for f in trace[192:298])>.9,"缺少完整的挥手")
    verify(any(any(f["keys"]) for f in trace[175:298]),"未检测到按键")
    _,slips=inspect_gait(trace)
    print("常规 · 支撑段",len(slips),"最大鞋底漂移",round(max(slips),6),"px")
    inspect_stride(trace,trailing)
    inspect_wink(trace[329:348])
    verify((root/"wink"/"trace.json").is_file(),"缺少 wink/trace.json，请复拍单眼眨眼")
    closeup=read(root/"wink"/"trace.json")
    verify(len(closeup)==61 and all(abs(f["time"]-i/100)<1e-5 and
           png_size(root/"wink"/f"{i:04d}.png")== (1080,1200) for i,f in enumerate(closeup)),"眨眼实拍丢帧")
    print("单眼眨眼 ·",inspect_wink(closeup),"帧")
    return trace

def gait_sheet(dest,sources):
    """Select passing and extended poses from actual ankle separation in each direction."""
    from PIL import Image,ImageDraw,ImageFont
    groups={key:[] for key in ("left-walk","right-walk","left-run","right-run")}
    for tag,frames,path,project in sources:
        for i,f in enumerate(frames):
            g,p=f["gait"],f["points"]
            if g["walk"]<.99 or .05<g["run"]<.95 or f["mode"] not in ("walk","run"): continue
            key=("right-" if g["right"] else "left-")+("run" if g["run"]>.5 else "walk")
            groups[key].append((math.dist(p["shoeL"],p["shoeR"]),tag,i,path(i),project(i,p["shoulderL"]),project(i,p["hips"])))
    sheet=Image.new("RGB",(4*370,2*470+336),"#eeeae3")
    draw=ImageDraw.Draw(sheet)
    font=ImageFont.load_default(size=18)
    for col,(key,items) in enumerate(groups.items()):
        verify(items,"缺少关键帧 "+key)
        for row,sample in enumerate((min(items),max(items))):
            _,tag,i,file,shoulder,hips=sample
            with Image.open(file) as image:
                x,y=hips
                height=image.height
                width=round(height*360/430)
                left=max(0,min(x-width//2,image.width-width))
                tile=image.crop((left,0,left+width,height)).resize((360,430),Image.Resampling.LANCZOS)
                sheet.paste(tile,(col*370+5,row*470+32))
                draw.text((col*370+10,row*470+7),f"{key}  /  {tag} {i:04d}",fill="#332c3c",font=font)
                if key=="right-walk" and not row:
                    image.save(dest/"right-pass.png")
                    x,y=shoulder
                    image.crop((x-125,y-110,x+215,y+200)).save(dest/"left-shoulder.png")
                    x,y=hips
                    image.crop((x-190,y-120,x+190,y+190)).save(dest/"crossing.png")
                    print("向右过脚",tag,i,"· 左肩及双腿特写",dest)
    for col,name in enumerate(("left-shoulder","crossing")):
        with Image.open(dest/(name+".png")) as detail:
            sheet.paste(detail,(col*370+5,952))
    for col,step in enumerate((-1,1),2):
        _,tag,i,file,shoulder,hips=min(groups["right-walk"])
        track=next(src for src in sources if src[0]==tag)
        index=i+step
        if 0<=index<len(track[1]):
            x,y=track[3](index,track[1][index]["points"]["hips"])
            with Image.open(track[2](index)) as image:
                sheet.paste(image.crop((x-180,y-120,x+180,y+190)),(col*370+5,952))
            draw.text((col*370+10,960),f"{tag} {index:04d}",font=font,fill="#332c3c")
    sheet.save(dest/"gait.png")
    print("左右走跑拼图",dest/"gait.png")

def wink_sheet(dest,frames):
    """Crop zoomed right-eye frames across closure, hold and reopen so any twitch is obvious."""
    from PIL import Image,ImageDraw,ImageFont
    picks=[0,3,5,7,8,9,44,46,47,50,55]
    picks=[i for i in picks if i<len(frames)]
    tile=180
    sheet=Image.new("RGB",(len(picks)*(tile+6)+6,tile+40),"#f7f3eb")
    draw=ImageDraw.Draw(sheet)
    font=ImageFont.load_default(size=14)
    for col,idx in enumerate(picks):
        f=frames[idx]
        px,py=map(round,project(f,f["points"]["eyeR"]))
        with Image.open(dest/"wink"/f"{idx:04d}.png") as im:
            crop=im.crop((px-75,py-75,px+75,py+75)).resize((tile,tile),Image.Resampling.LANCZOS)
        x0=col*(tile+6)+6
        sheet.paste(crop,(x0,6))
        draw.text((x0+4,tile+12),f"{idx*10}ms  {f['wink']:.2f}",fill="#332c3c",font=font)
    sheet.save(dest/"wink-strip.png")
    print("单眼眨眼特写拼图",dest/"wink-strip.png")

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("frames",type=Path,help="新建实拍目录，或已含 trace.json 和逐帧 PNG 的目录")
    parser.add_argument("--app",type=Path,help="桌伴工坊.app 路径，录制时使用")
    parser.add_argument("--zip",type=Path,help="录制时使用的角色包")
    parser.add_argument("--turns",action="store_true",help="兼容原命令，所有实拍均检查 240 帧双向折返")
    custom_flag(parser)
    args=parser.parse_args()
    root=args.frames.resolve()
    who="本地录制"
    trailing=sleeve=False
    bare=None
    if args.app or args.zip:
        if not (args.app and args.zip): parser.error("录制时需同时指定 --app 和 --zip")
        with tempfile.TemporaryDirectory() as temp:
            card=unpack(args.zip,Path(temp),args.allow_custom_proportions)
            skin=read(Path(temp)/"skeleton.json")
            trailing="trailingTip" in skin
            sleeve=(Path(temp)/"forearm.png").is_file()
            bare=[s for s in "RL" if sleeve and "bareForearm" in skin["bindings"]["arm_"+s+"_sleeve"]]
        who=card["id"]+" "+card["version"]+" · ZIP SHA-256 "+digest(args.zip)
        root.mkdir(parents=True,exist_ok=False)
        subprocess.run([str(args.app.resolve()/"Contents/MacOS/Dragon"),"--capture",str(root),"motion",str(args.zip.resolve())],check=True)
        for mode in ("wave","wink","turns"):
            subprocess.run([str(args.app.resolve()/"Contents/MacOS/Dragon"),"--capture",str(root/mode),mode,str(args.zip.resolve())],check=True)
        who+=" · 播放器 SHA-256 "+digest(args.app/"Contents/Resources/player.js")
        (root/"source.txt").write_text(who,encoding="utf-8")
    elif (root/"source.txt").exists():
        who=(root/"source.txt").read_text(encoding="utf-8")
    motion=inspect(root,trailing,sleeve,bare)
    verify("projection" in motion[0],"缺少相机投影，请用新版宿主复拍")
    wave=inspect_wave(root/"wave",motion)
    verify((root/"turns"/"trace.json").is_file(),"缺少 turns/trace.json，无法审核镜像走跑，请复拍")
    turns,switches,closest=inspect_turns(root/"turns",trailing)
    anatomy_board(root,motion,wave,turns).save(root/"anatomy-board.png")
    has_bare=bool(bare if bare is not None else motion[0]["facing"].get("bareForearms",[]))
    seated_title="坐下、听歌与抬手，检查裸臂前臂长度和腕口衔接" if has_bare else "坐下、听歌与抬手，检查手腕被袖口遮住和前臂衔接"
    sections=[
        ("转向与完整步态，逐格检查前后腿遮挡、裤边和鞋底",range(14,100)),
        (seated_title,[104,119,132,144,153,164,171,180,192,199,207,222,241,254,269,286,295,297]),
        ("起身、触碰与恢复",[298,303,310,315,330,344,359])]
    lines=["# 动作复核","",who,"","![2.5 倍肢体追踪](anatomy-board.png)","",
           "常规 360 帧、站立挥手 120 帧、折返 240 帧、单眼眨眼 61 帧数值检查通过。打开原尺寸图，逐项记录帧号。","",
           "- [ ] 站姿双臂及挥手最高点、左右极值均沿肩→肘→腕→手追到指尖，张掌五指，拇指方向正确",
           "- [ ] 短袖下上臂有余量，外肘圆润，内肘有厚度，腕口两侧无台阶、断线或横切线",
           "- [ ] hand_L / hand_R 紧凑圆润，手背朝外，拇指轻贴内侧，四指微收，无成人比例大张口 C 形钳口或掌心翻出暗影，裸腕转动不露方角",
           "- [ ] 在 anatomy-board.png 逐格看左走、右走（turns/ 镜像）、左跑和右跑的双臂前摆与后摆，追踪肩线、肘弯、腕口、拇指朝向和手背正反面",
           "- [ ] 走跑过脚与跨步沿髋→膝→踝→脚追踪，核对双脚朝向",
           "- [ ] 坐姿 0153 听歌、0295 打字、0222 挥手分别核对双侧肘腕、掌面与接触点",
           "", "## 站立挥手", ""]
    for i in sorted({0,9,10,12,16,*wave_peaks(wave),88,93,94,100,119}):
        lines.append(f'<a href="wave/{i:04d}.png"><img alt="挥手 {i:04d}" width="210" src="wave/{i:04d}.png"></a>')
    lines+=["","## 走跑双臂 · 前后摆极值",""]
    for mode in ("walk","run"):
        for right,frames,prefix in ((False,motion,""),(True,turns,"turns/")):
            samples=gait_samples(frames,mode,right)
            picks=arm_swings(frames,samples)
            label=("向右镜像" if right else "向左")+("走" if mode=="walk" else "跑")
            lines.append(label+"　"+"　".join(f"[{' / '.join(names)} {i:04d}]({prefix}{i:04d}.png)" for i,names in picks.items())+"  ")
    lines.append("")
    def source(folder,tag,frames):
        def position(i,point):
            return tuple(map(round,project(frames[i],point)))
        return tag,frames,lambda i:folder/f"{i:04d}.png",position
    gait_sheet(root,[source(root,"motion",motion),source(root/"turns","turns",turns)])
    lines+=["","![左右走跑](gait.png)","![右走过脚](right-pass.png)","![左肩](left-shoulder.png)","![双腿](crossing.png)"]
    lines+=["","## 双向折返","",f"240 帧检查通过。整人镜像换向帧 {switches}，短裤始终为完整单层。",""]
    for side,sample in closest.items():
        lines.append(f"向{side}最近双踝间距 {sample['gap']} 模型像素，重点看第 {sample['frame']} 帧和前后两帧。")
    passes={row["frame"]+q for row in closest.values() for q in range(-2,3) if 0<=row["frame"]+q<240}
    for n in sorted(passes|{14,16,25,41,64,68,80,198,235}|set(range(98,185))|{n+k for n in switches for k in range(-4,7) if 0<=n+k<240}):
        lines.append(f'<a href="turns/{n:04d}.png"><img alt="折返 {n:04d}" width="210" src="turns/{n:04d}.png"></a>')
    wink_sheet(root,read(root/"wink"/"trace.json"))
    lines+=["","## 单眼眨眼 · 每帧 10 毫秒","","![单眼眨眼特写](wink-strip.png)",""]
    for i in range(61):
        lines.append(f'<a href="wink/{i:04d}.png"><img alt="眨眼 {i}" width="210" src="wink/{i:04d}.png"></a>')
    for title,frames in sections:
        lines+=["","## "+title,""]
        for n in frames:
            lines.append(f'<a href="{n:04d}.png"><img alt="帧 {n:04d}" width="210" src="{n:04d}.png"></a>')
    arm_checks=[
        "- [ ] 短袖露臂时能看清袖口下的上臂，圆肘外轮廓连续，内侧折痕没有贯穿手臂",
        "- [ ] 手腕两侧轮廓不断开，手背和小臂没有横切线，按键时指尖贴合键帽"] if has_bare else [
        "- [ ] 前后手分层正确，手腕被袖口自然遮住，指尖和键帽贴合"]
    lines+=["","## 人工复核记录","","逐条写下最差帧编号和处理结果。","",
            "- [ ] 头、眼睛、发梢和衣领在转头时无跳动",
            "- [ ] 腰头与中缝稳定，整张短裤跟随髋部，双鞋同向，支撑腿自然伸展",
            "- [ ] 两侧最近过脚帧可见远鞋或远腿，长尾落在运动方向的后方，随整人镜像转向",
            "- [ ] 听歌时肘部圆润且落在桌面，拳面贴腮，双鞋与脚踏和阴影一致",
            *arm_checks,
            "- [ ] 站起、翻转、拖动、点击和缩放已在目标程序复核"]
    (root/"review.md").write_text("\n".join(lines)+"\n",encoding="utf-8")
    print("常规、挥手、折返与单眼眨眼数值检查通过",root/"review.md")

if __name__=="__main__": main()
