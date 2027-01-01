#!/usr/bin/env python3
"""Render a pack in DeskMates for macOS, or audit an existing motion capture with Python 3.10+."""
import argparse
import math
from pathlib import Path
import subprocess
import tempfile
from bind import read, verify, png_size
from pet import unpack, digest

def inspect(root):
    trace=read(root/"trace.json")
    verify(len(trace)==360, "需要 motion 模式 360 帧")
    for i,f in enumerate(trace):
        def require(condition,msg):
            verify(condition,f"{i:04d} 帧 · {msg}")
        require(abs(f["time"]-i/30)<1e-5,"时间轴跳帧")
        require(f["layers"]==42 and f["bones"]==33,"图层或骨骼不匹配")
        require(all(math.isfinite(v) for xy in f["points"].values() for v in xy),"坐标无效")
        require(png_size(root/f"{i:04d}.png")== (1080,1200),"实拍帧尺寸不对")
        if 15<=i<99:
            require(f["mode"]==("walk" if i<64 else "run"),"步态未切换")
            for side in "RL":
                for a,b in [("thigh","knee"),("knee","shoe")]:
                    require(math.dist(f["points"][a+side],f["points"][b+side])>4,"腿部关节重合")
        if f["seated"]>.01:
            require(f["gait"]["walk"]<.06 and f["mode"]=="idle","坐下时仍在跑步")
            require(f["points"]["shoeL"][0]>f["points"]["shoeR"][0],"坐姿双脚交叉")
        if 144<=i<165:
            require(f["room"]=="listen" and f["seated"]==1 and f["hands"]==["listen","listen"]
                    and not any(f["keys"]),"听歌还在打字或手势不对")
        if 175<=i<298:
            require(f["room"]=="work" and f["seated"]==1,"办公桌落座异常")
            if f["wave"]>=.018: require(not any(f["keys"]),"挥手时仍触键")
        if i>=315: require(f["seated"]==0,"起身未完成")
    verify(max(f["wave"] for f in trace[192:298])>.9,"缺少完整的挥手")
    verify(any(any(f["keys"]) for f in trace[175:298]),"未检测到按键")
    return trace

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("frames",type=Path,help="新建实拍目录，或已含 trace.json 和逐帧 PNG 的目录")
    parser.add_argument("--app",type=Path,help="桌伴小屋.app 路径，录制时使用")
    parser.add_argument("--zip",type=Path,help="录制时使用的角色包")
    args=parser.parse_args()
    root=args.frames.resolve()
    who="外部回放，需核对来源与版本"
    if args.app or args.zip:
        if not (args.app and args.zip): parser.error("录制时需同时指定 --app 和 --zip")
        with tempfile.TemporaryDirectory() as temp:
            card=unpack(args.zip,Path(temp))
        who=card["id"]+" "+card["version"]+" · ZIP SHA-256 "+digest(args.zip)
        root.mkdir(parents=True,exist_ok=False)
        subprocess.run([str(args.app.resolve()/"Contents/MacOS/Dragon"),"--capture",str(root),"motion",str(args.zip.resolve())],check=True)
        (root/"source.txt").write_text(who,encoding="utf-8")
    elif (root/"source.txt").exists():
        who=(root/"source.txt").read_text(encoding="utf-8")
    inspect(root)
    sections=[
        ("转向与完整步态，逐格检查前后腿遮挡、裤边和鞋底",range(14,100)),
        ("坐下、听歌与抬手，确认手腕被袖口遮住",[104,119,132,144,153,164,171,180,192,199,207,222,241,254,269,286,297]),
        ("起身、触碰与恢复",[298,303,310,315,330,344,359])]
    lines=["# 动作复核", "",who,"","360 帧结构和动作数据已通过。接缝与美术仍待逐帧目检。"]
    for title,frames in sections:
        lines+=["","## "+title,""]
        for n in frames:
            lines.append(f'<a href="{n:04d}.png"><img alt="帧 {n:04d}" width="210" src="{n:04d}.png"></a>')
    lines+=["","## 人工复核记录","","逐条写下最差帧编号和处理结果。","",
            "- [ ] 头、眼睛、发梢和衣领在转头时无跳动",
            "- [ ] 左右裤脚跟各自大腿，膝部与袜口无遮挡断裂，脚底承重稳定",
            "- [ ] 前后手分层正确，袖口、指尖和键帽贴合，听歌时放松",
            "- [ ] 站起、翻转、拖动、点击和缩放已在目标程序复核"]
    (root/"review.md").write_text("\n".join(lines)+"\n",encoding="utf-8")
    print("360 帧数值检查通过，待目检",root/"review.md")

if __name__=="__main__": main()
