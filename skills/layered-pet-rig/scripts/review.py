#!/usr/bin/env python3
"""Render a pack in DeskMates for macOS, or audit an existing motion capture with Python 3.10+."""
import argparse
import math
from pathlib import Path
import subprocess
import tempfile
import sys
sys.dont_write_bytecode = True  # Keep the signed app bundle read-only.
from bind import read, verify, png_size
from pet import unpack, digest

def inspect_pose(f,i):
    pose=f["facing"]
    verify(pose["heads"]==["head_hood"] and not pose["mirrored"],f"{i} 帧 · 行进时换脸或镜像了全身")
    verify(sorted(x.split("_")[1] for x in pose["shoes"])==["L","R"],f"{i} 帧 · 缺鞋或重影")
    if pose["cuffs"]:
        verify(sorted(pose["cuffs"])==["shorts_L","shorts_R"],f"{i} 帧 · 裤管缺失")


def inspect_stride(frames, trailing=False):
    """Measure the passing pose against this rig's shin, independently of layer counts."""
    rest=frames[0]["points"]
    shin=sum(math.dist(rest["knee"+s],rest["shoe"+s]) for s in "LR")/2
    # Short, foreshortened legs can hide behind their shoes. A long exposed shin
    # needs extra clearance in the passing pose, measured in original rig units.
    minimum=max(.05*shin,.55*(shin-112))
    closest={}
    for i,frame in enumerate(frames):
        g,p=frame["gait"],frame["points"]
        if g["walk"]<.94: continue
        side="右" if g["right"] else "左"
        if trailing or frame.get("facing",{}).get("trailing"):
            direction=-1 if g["right"] else 1
            for joint in ("tail2","tailTip"):
                verify((p[joint][0]-p["hips"][0])*direction>0,f"{i} 帧 · 向{side}走时尾巴在身前，检查 {joint}")
        gap=math.dist(p["shoeR"],p["shoeL"])
        verify(gap>=minimum,f"{i} 帧 · 双踝过近 {gap:.1f}，检查过脚和支撑腿")
        if side not in closest or gap<closest[side]["gap"]:
            closest[side]=dict(frame=i,gap=round(gap,2))
    return closest

def inspect_support(f,i):
    p=f["points"]
    verify(set(f["facing"]["forearms"])=={"forearm_R","forearm_L"},f"{i} 帧 · 坐姿前臂缺失")
    verify(120<p["elbowR"][1]-p["wristR"][1]<219 and p["elbowR"][1]>p["shoulderR"][1],
           f"{i} 帧 · 托腮前臂未正确支撑，请复核座高和肘腕距离")
    verify(p["handR"][1]<p["head"][1]+40 and p["handL"][1]>p["elbowL"][1],
           f"{i} 帧 · 检查手背贴腮和另一只手的位置")

def inspect_turns(root,trailing=False):
    frames=read(root/"trace.json")
    verify(len(frames)==240,"需要 turns 模式 240 帧")
    switches=[]
    gap=frames[0]["points"]["shoeL"][0]-frames[0]["points"]["shoeR"][0]
    eyes=math.dist(frames[0]["points"]["eyeL"],frames[0]["points"]["eyeR"])
    for i,f in enumerate(frames):
        inspect_pose(f,i)
        verify(abs(f["time"]-i/30)<1e-5 and png_size(root/f"{i:04d}.png")== (1080,1200),f"{i} 帧 · 转向录制不完整")
        verify(abs(math.dist(f["points"]["eyeL"],f["points"]["eyeR"])-eyes)<.01,f"{i} 帧 · 眼距跳变")
        if i and f["gait"]["right"]!=frames[i-1]["gait"]["right"]:
            prev=frames[i-1]
            verify(prev["gait"]["walk"]<.06 and prev["points"]["shoeL"][0]-prev["points"]["shoeR"][0]>.7*gap,
                   f"{i} 帧 · 收步前换向")
            switches.append(i)
    verify(len(switches)==2 and 98<=switches[0]<126 and 214<=switches[1]<240,"未完成两次折返")
    for a,b,right in [(24,68,False),(126,150,True),(158,184,True)]:
        rows=frames[a:b]
        verify(all(f["gait"]["right"]==right for f in rows) and
               rows[-1]["gait"]["travel"]>rows[0]["gait"]["travel"],f"{a} 帧后未向目标方向行进")
    return switches,any(f["facing"]["cuffs"] for f in frames),inspect_stride(frames,trailing)

def inspect(root,trailing=False,sleeve=False):
    trace=read(root/"trace.json")
    verify(len(trace)==360, "需要 motion 模式 360 帧")
    for i,f in enumerate(trace):
        def require(condition,msg):
            verify(condition,f"{i:04d} 帧 · {msg}")
        require(abs(f["time"]-i/30)<1e-5,"时间轴跳帧")
        require(f["layers"]==42 and f["bones"]==33,"图层或骨骼不匹配")
        require(all(math.isfinite(v) for xy in f["points"].values() for v in xy),"坐标无效")
        require(png_size(root/f"{i:04d}.png")== (1080,1200),"实拍帧尺寸不对")
        if "facing" in f: inspect_pose(f,i)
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
    inspect_stride(trace,trailing)
    return trace

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("frames",type=Path,help="新建实拍目录，或已含 trace.json 和逐帧 PNG 的目录")
    parser.add_argument("--app",type=Path,help="桌伴小屋.app 路径，录制时使用")
    parser.add_argument("--zip",type=Path,help="录制时使用的角色包")
    parser.add_argument("--turns",action="store_true",help="另外采集或检查 240 帧双向折返，配套 2.5.1 以上播放器")
    args=parser.parse_args()
    root=args.frames.resolve()
    who="外部回放，需核对来源与版本"
    trailing=sleeve=False
    if args.app or args.zip:
        if not (args.app and args.zip): parser.error("录制时需同时指定 --app 和 --zip")
        with tempfile.TemporaryDirectory() as temp:
            card=unpack(args.zip,Path(temp))
            trailing="trailingTip" in read(Path(temp)/"skeleton.json")
            sleeve=(Path(temp)/"forearm.png").is_file()
        who=card["id"]+" "+card["version"]+" · ZIP SHA-256 "+digest(args.zip)
        root.mkdir(parents=True,exist_ok=False)
        subprocess.run([str(args.app.resolve()/"Contents/MacOS/Dragon"),"--capture",str(root),"motion",str(args.zip.resolve())],check=True)
        who+=" · 播放器 SHA-256 "+digest(args.app/"Contents/Resources/player.js")
        (root/"source.txt").write_text(who,encoding="utf-8")
        if args.turns:
            subprocess.run([str(args.app.resolve()/"Contents/MacOS/Dragon"),"--capture",str(root/"turns"),"turns",str(args.zip.resolve())],check=True)
    elif (root/"source.txt").exists():
        who=(root/"source.txt").read_text(encoding="utf-8")
    inspect(root,trailing,sleeve)
    sections=[
        ("转向与完整步态，逐格检查前后腿遮挡、裤边和鞋底",range(14,100)),
        ("坐下、听歌与抬手，确认手腕被袖口遮住",[104,119,132,144,153,164,171,180,192,199,207,222,241,254,269,286,297]),
        ("起身、触碰与恢复",[298,303,310,315,330,344,359])]
    lines=["# 动作复核", "",who,"","360 帧结构和动作数据已通过。接缝与美术仍待逐帧目检。"]
    if args.turns:
        switches,split,closest=inspect_turns(root/"turns",trailing)
        lines+=["","## 双向折返","",f"240 帧检查通过。换向帧 {switches}。"+("识别到两侧裤口。" if split else "连体衣摆。若原画为分腿短裤，请复核中央裤缝。"),""]
        for side,sample in closest.items():
            lines.append(f"向{side}最近双踝间距 {sample['gap']} 模型像素，重点看第 {sample['frame']} 帧和前后两帧。")
        passes={row["frame"]+q for row in closest.values() for q in range(-2,3) if 0<=row["frame"]+q<240}
        for n in sorted(passes|{14,16,25,41,64,68,80,113,126,148,162,184,198,235}|{n+k for n in switches for k in range(-4,7) if 0<=n+k<240}):
            lines.append(f'<a href="turns/{n:04d}.png"><img alt="折返 {n:04d}" width="210" src="turns/{n:04d}.png"></a>')
    for title,frames in sections:
        lines+=["","## "+title,""]
        for n in frames:
            lines.append(f'<a href="{n:04d}.png"><img alt="帧 {n:04d}" width="210" src="{n:04d}.png"></a>')
    lines+=["","## 人工复核记录","","逐条写下最差帧编号和处理结果。","",
            "- [ ] 头、眼睛、发梢和衣领在转头时无跳动",
            "- [ ] 腰头与中缝稳定，宽松裤边不外翻，贴腿裤脚跟同侧大腿，双鞋同向，支撑腿自然伸展",
            "- [ ] 两侧最近过脚帧可见远鞋或远腿，长尾落在运动方向的后方，转向经过背后",
            "- [ ] 听歌时肘部圆润且落在桌面，拳面贴腮，双鞋与脚踏和阴影一致",
            "- [ ] 前后手分层正确，袖口、指尖和键帽贴合，听歌时放松",
            "- [ ] 站起、翻转、拖动、点击和缩放已在目标程序复核"]
    (root/"review.md").write_text("\n".join(lines)+"\n",encoding="utf-8")
    print("600 帧" if args.turns else "360 帧","数值检查通过，待目检",root/"review.md")

if __name__=="__main__": main()
