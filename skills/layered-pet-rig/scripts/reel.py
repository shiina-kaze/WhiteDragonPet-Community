#!/usr/bin/env python3
"""Build an offline four-character gait review from a recipe, a rig or a finished pack."""
import argparse
import base64
import gzip
import json
import math
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True  # Keep the signed app bundle read-only.
from bind import build, png_size, read, verify, write
from pet import ASSETS, approval, digest, unpack, validate_model
from review import inspect_pose, inspect_stride

HERE = Path(__file__).resolve().parent
N = 480

def render_input(root, identity, name):
    validate_model(root)
    rig = read(root/"rig.json")
    verify(rig["modelName"] in ("gemini","dragon","deepseek"), "模型动作配置应为 gemini、dragon 或 deepseek")
    verify(re.fullmatch("[a-z][a-z0-9-]{2,39}",identity) and name.strip() and name.isprintable() and len(name)<=24, "请核对角色 ID 和显示名")
    for layer in rig["parts"]:
        layer["src"]="data:image/png;base64,"+base64.b64encode((root/layer["src"]).read_bytes()).decode()
    return dict(id=identity,name=name,rig=rig,skin=read(root/"skeleton.json"))

def load_zip(file):
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp)
        card=unpack(file,root)
        item=render_input(root,card["id"],card["name"])
        item["rig"]["modelName"]=card["rigProfile"]
        return item

def character(args,tmp):
    root=args.model
    if root.is_file():
        verify(not any([args.design,args.id,args.name]),"已有 ZIP 直接读取原身份，不换图或改名")
        unpack(root,tmp/"built")
        root=tmp/"built"
    card=read(root/"manifest.json") if (root/"manifest.json").exists() else {}
    identity=card.get("id",args.id)
    name=card.get("name",args.name)
    verify(identity and name,"裸模型请提供 --id 和 --name")
    if args.id: verify(identity==args.id,"角色 ID 与已有清单不同")
    if args.name: verify(name==args.name,"角色名与已有清单不同")
    record=root/".design"
    state=approval(record) if record.is_dir() else None
    if args.design:
        selected=approval(args.design)
        verify(not state or state["sha256"]==selected["sha256"],"工程与本次选定的立绘不一致")
        state=selected
    verify(state or card,"新建裸模型请用 --design 指定已确认的立绘")
    if (root/"recipe.json").is_file():
        recipe=read(root/"recipe.json")
        if card: recipe.update(name=card["rigProfile"],version=card["version"])
        build(recipe,root,tmp/"model")
        root=tmp/"model"
    if state:
        old=state.get("starterImages",{}).get("parts/head_hood.png")
        verify(digest(root/"parts/head_hood.png")!=old,"请先替换示例角色头部，按本人定稿重新拆层")
    item=render_input(root,identity,name)
    if card: item["rig"]["modelName"]=card["rigProfile"]
    return item,root,state

def inspect(rows,people):
    verify(len(rows)==N,"录制需要 480 帧")
    report=[]
    for k,item in enumerate(people):
        key=item['id']
        initial=rows[0]["states"][k]["points"]
        eye=math.dist(initial["eyeL"],initial["eyeR"])
        span=initial["shoeL"][0]-initial["shoeR"][0]
        verify(span>0 and eye>0,key+" · 请检查角色本人的左右脚及双眼标定")
        switches,slips,seen=[],[],set()
        split=False
        for i,row in enumerate(rows):
            frame=row["states"][k]
            points,g=frame["points"],frame["gait"]
            def check(value,why):
                verify(value,f"{key} · 第 {i} 帧 · {why}")
            check(row["i"]==i and abs(frame["time"]-i/30)<.00001,"时间轴跳帧")
            check(frame["layers"]==42 and frame["bones"]==33,"层数或骨架不完整")
            check(all(math.isfinite(v) for xy in points.values() for v in xy),"关节坐标无效")
            check(abs(math.dist(points["eyeL"],points["eyeR"])-eye)<.01,"眼距跳变")
            inspect_pose(frame,f"{key} · {i}")
            if frame["facing"]["cuffs"]: split=True
            if g["walk"]>.99 and (g["run"]<.02 or g["run"]>.98):
                seen.add(("右" if g["right"] else "左")+("跑" if g["run"]>.5 else "走"))
            if i==0: continue
            before=rows[i-1]["states"][k]
            prev=before["gait"]
            if g["right"]!=prev["right"]:
                q=before["points"]
                check(prev["walk"]<.06 and q["shoeL"][0]-q["shoeR"][0]>.7*span,"收步前换向")
                switches.append(i)
            # Only the flat part of support has a stationary ankle. Exclude roll and speed ramps.
            if min(g["walk"],prev["walk"])>.99995 and g["right"]==prev["right"]==row["right"] and row["mode"]!="idle" and (g["run"]>.99995 or g["run"]<.00005):
                for side,shift in (("L",0),("R",.5)):
                    if .12<(g["phase"]+shift)%1<g["stance"]*.72:
                        dx=points["shoe"+side][0]-before["points"]["shoe"+side][0]
                        slips.append(abs(dx+row["travel"]-rows[i-1]["travel"]))
        verify(len(switches)==2 and 121<switches[0]<192 and 292<switches[1]<372,key+" · 未完成步行和跑步中的两次折返")
        verify(len(seen)==4 and rows[-1]["states"][k]["gait"]["walk"]<.01,key+" · 未覆盖双向走跑及回稳")
        verify(slips and max(slips)<.05,key+" · 请复查匀速支撑段的脚踝位置及镜头位移")
        passes=inspect_stride([row["states"][k] for row in rows],"trailingTip" in item["skin"])
        report.append(dict(id=key,closestAnkles=passes,name=item["name"],frames=N,turns=switches,gaits=sorted(seen),splitHems=split,
                           supportIntervals=len(slips),maxAnkleDrift=round(max(slips),6)))
    return report

def record(dest,people,model,args):
    verify(sys.platform=="darwin" and shutil.which("swiftc") and shutil.which("ffmpeg") and shutil.which("node"),
           "录像使用 macOS、Node.js、Swift 编译器和 FFmpeg。其他环境可先在浏览器中打开 reel.html。")
    with tempfile.TemporaryDirectory() as tmp:
        tool=Path(tmp)/"record"
        subprocess.run(["swiftc","-parse-as-library","-O",str(HERE/"Record.swift"),"-o",str(tool)],check=True)
        subprocess.run([str(tool),"film","frames",str(N)],cwd=dest,check=True)
    frames=dest/"frames"
    rows=read(frames/"trace.json")
    report=inspect(rows,people)
    if report[-1]["splitHems"]:
        actor=people[-1]
        subprocess.run(["node",str(args.engine/"hem.cjs"),str(frames/"trace.json"),str(model),actor["id"],
                        actor["rig"]["modelName"],str(dest/"hems.json")],check=True)
    for track,size in [("four",(2160,940)),("solo",(1728,1080))]:
        for i in range(N):
            verify(png_size(frames/f"{track}-{i:04d}.png")==size,f"{track} · {i} 帧尺寸不正确")
        movie=dest/(track+".mp4")
        subprocess.run(["ffmpeg","-n","-v","error","-framerate","30","-i",str(frames/(track+"-%04d.png")),
                        "-an","-vf","scale=out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int",
                        "-c:v","libx264","-crf","15","-preset","fast","-pix_fmt","yuv420p","-color_primaries","bt709",
                        "-color_trc","bt709","-colorspace","bt709","-movflags","+faststart",str(movie)],check=True)
        subprocess.run(["ffmpeg","-v","error","-xerror","-i",str(movie),"-f","null","-"],check=True)
    write(dest/"metrics.json",report)
    (dest/"trace.json.gz").write_bytes(gzip.compress((frames/"trace.json").read_bytes(),mtime=0))
    for i in [0,53,215,260]+[t+d for t in report[-1]["turns"] for d in (-8,0,8)]:
        shutil.copyfile(frames/f"solo-{i:04d}.png",dest/f"solo-{i:04d}.png")
    if not args.keep_frames: shutil.rmtree(frames)
    print("四人各 480 帧，数据与解码检查通过。请看实际接缝、鞋底、裤脚和袖口。",report[-1])

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model",type=Path,help="含 recipe.json 的工程、已绑定的模型目录或成品角色 ZIP")
    parser.add_argument("output",type=Path,help="未使用过的输出目录")
    parser.add_argument("--design",type=Path,help="已确认的立绘目录。init 工程自动读取 .design")
    parser.add_argument("--name",help="无 manifest 的角色显示名")
    parser.add_argument("--id",help="无 manifest 的角色 ID")
    parser.add_argument("--peers",nargs=3,type=Path,help="用三个指定的完整 ZIP 替换默认对照组")
    parser.add_argument("--engine",type=Path,default=ASSETS,help="build-reel.mjs 生成的本地渲染器目录")
    parser.add_argument("--psd",action="store_true",help="通过 Node.js 导出 42 层 PSD 与透明静态合成")
    parser.add_argument("--record",action="store_true",help="用 macOS WebKit 录制同场和单人 MP4，检查轨迹")
    parser.add_argument("--keep-frames",action="store_true",help="录制后保留全部逐帧 PNG")
    args=parser.parse_args()
    if args.keep_frames and not args.record: parser.error("--keep-frames 需要 --record")
    dest=args.output.resolve()
    with tempfile.TemporaryDirectory() as temp:
        actor,model,state=character(args,Path(temp))
        peers=[load_zip(f) for f in args.peers] if args.peers else read(ASSETS/"peers.json")
        people=peers+[actor]
        verify(len(set(p["id"] for p in people))==4,"对照角色与主角不能重复，请用 --peers 选另三位")
        engine=args.engine/"gait.js"
        # Portrait, chat, attribution and design replies stay out of the HTML.
        data=json.dumps(people,ensure_ascii=True,separators=(",",":")).replace("<",r"\u003c")
        html=(ASSETS/"reel.html").read_text(encoding="utf-8").replace("/*PACKS*/",data).replace(
            "/*ENGINE*/",engine.read_text(encoding="utf-8").replace("</script",r"<\/script"))
        dest.mkdir(parents=True,exist_ok=False)
        (dest/"reel.html").write_text(html,encoding="utf-8")
        write(dest/"review.json",dict(subject=actor["id"],portraitSHA256=state["sha256"] if state else None,
            engineSHA256=digest(engine),previewSHA256=digest(dest/"reel.html"),roles=[p["id"] for p in people],
            fps=30,frames=N))
        print(actor["name"],"· 动作配置",actor["rig"]["modelName"],"· 42 层 · 33 节点 →",dest/"reel.html",flush=True)
        if args.psd:
            subprocess.run(["node",str(args.engine/"compose.cjs"),str(model),str(dest)],check=True)
        if args.record: record(dest,people,model,args)

if __name__=="__main__": main()
