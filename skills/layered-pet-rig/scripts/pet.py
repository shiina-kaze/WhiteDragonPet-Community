#!/usr/bin/env python3
"""DeskMates character workspace, packer and offline preview. Python 3.10+."""
import argparse, base64, hashlib, shutil, json, math, re, tempfile, zipfile
from pathlib import Path
import sys
sys.dont_write_bytecode = True  # Keep the signed app bundle read-only.
from bind import read, write, verify, build, layers_from, png_size

ASSETS = Path(__file__).resolve().parents[1] / "assets"
SPEC = read(ASSETS / "dragon.json")
PARTS = {"parts/" + item["id"] + ".png" for item in SPEC["layers"]}
FILES = PARTS | {"manifest.json", "rig.json", "skeleton.json", "avatar.png", "room.png", "props.png"}
EVENTS = set("head horn cheek hand wing tail charm body shoe repeat landing work music third meet reply walk run fly idle wave sleep park quiet remember finish review song idea picture time".split())
MB = 1024 * 1024

def valid_card(card):
    verify(isinstance(card,dict) and set(card) == {"id","name","author","platform","rigProfile","version","identity","greeting","lines","schema"}
           and card["schema"] == 1, "manifest.json 字段或格式不匹配")
    for key, limit in {"name":24,"author":48,"platform":24,"identity":600,"greeting":160}.items():
        text = card[key]
        verify(isinstance(text,str) and text.strip() and len(text)<=limit and text.isprintable(), "请检查 "+key)
    verify(re.fullmatch("[a-z][a-z0-9-]{2,39}", card["id"]), "id 使用 3 至 40 个小写英文字母、数字和短横线")
    verify(re.fullmatch(r"[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}", card["version"]), "version 使用 1.0.0 形式")
    verify(card["rigProfile"] in ("dragon","gemini","deepseek"), "未知动作模板")
    verify(set(card["lines"]) == EVENTS, "台词字段不匹配 "+repr(EVENTS ^ set(card["lines"])))
    for event, lines in card["lines"].items():
        verify(isinstance(lines,list) and 1<=len(lines)<=12 and all(isinstance(s,str) and s.strip() and s.isprintable() and len(s)<=120 for s in lines), "请检查台词 "+event)
    for key, variable in [("time","{time}"),("meet","{name}")]:
        verify(all(variable in s for s in card["lines"][key]), key+" 需要 "+variable)

def artwork(path, size=None):
    verify(not path.is_symlink() and path.is_file() and path.stat().st_size<=8*MB, "图片无效或过大 "+str(path))
    w,h = png_size(path)
    verify(0<w<=2048 and 0<h<=2048 and (size is None or (w,h)==size), "请核对 PNG 尺寸 "+str(path))
    return w*h

def pack_files(folder):
    return FILES | {"forearm.png"} if (folder/"forearm.png").is_file() else FILES

def validate(folder):
    card = read(folder/"manifest.json")
    valid_card(card)
    files=pack_files(folder)
    for f in files:
        p=folder/f
        verify(p.is_file() and not p.is_symlink() and p.resolve().is_relative_to(folder.resolve()), "缺失或引用外部文件 "+f)
    validate_model(folder)
    artwork(folder/"avatar.png",(1122,1402))
    for file in ("room.png","props.png"): artwork(folder/file,(1254,1254))
    if "forearm.png" in files: artwork(folder/"forearm.png",(312,492))
    verify(sum((folder/f).stat().st_size for f in files)<=32*MB, "文件总量超过 32 MiB")
    return card

def validate_model(folder):
    """Same geometry contract before and after the room and dialogue are made."""
    rig = read(folder/"rig.json")
    verify({p["id"] for p in rig["parts"]}=={x["id"] for x in SPEC["layers"]} and all(p["zIndex"]==i for i,p in enumerate(rig["parts"])), "图层顺序不符")
    verify(len(rig["parts"])==len(PARTS) and all(p["src"]=="parts/"+p["id"]+".png" and p["src"] in PARTS for p in rig["parts"]), "图层名和文件名应与模板对应")
    spec=layers_from(folder)
    verify(spec["canvas"] == [1122,1402] and len(spec["layers"])==len(PARTS), "画布或图层数不匹配")
    verify({k:v[0] for k,v in spec["bones"].items()}=={k:v[0] for k,v in SPEC["bones"].items()}, "请保留动作模板骨骼拓扑")
    verify(sum(artwork(folder/f) for f in PARTS)<=12_000_000, "裁图面积过大")
    for k,(_,x,y) in spec["bones"].items():
        verify(0<=x<=1122 and 0<=y<=1402,"骨骼越界 "+k)
        if k.startswith(("elbow","wrist","knee","shoe")):
            verify(math.dist([x,y],spec["bones"][spec["bones"][k][0]][1:])>=5, "关节重合 "+k)
    for layer in spec["layers"]:
        verify(max(layer["grid"])<=48,"网格过密 "+layer["id"])
        verify(all(isinstance(x,int) for x in layer["at"]) and 0<=layer.get("opacity",1)<=1,"裁图须为整数坐标，透明度范围为 0 至 1")
        if "blend" in layer: verify(1<=len(layer["blend"]["joints"])<=33, "混合关节数不符")
    for xy in spec["face"].values(): verify(0<=xy[0]<=1122 and 0<=xy[1]<=1402, "脸部坐标超出画布")
    build(spec,folder)

def unpack(file, folder):
    verify(file.stat().st_size<=32*MB,"ZIP 超过 32 MiB")
    with zipfile.ZipFile(file) as z:
        entries=z.infolist()
        names=set(z.namelist())
        verify(len(entries)==len(names) and names in (FILES,FILES | {"forearm.png"}), "只接受由制作工具导出的完整角色 ZIP")
        verify(sum(f.file_size for f in entries)<=32*MB,"展开后超限")
        for f in entries:
            verify((f.external_attr >> 16) & 0o170000 in (0,0o100000) and f.file_size <= (8*MB if f.filename.endswith(".png") else 256*1024), "只接受普通图片和配置文件")
            dest=folder/f.filename
            dest.parent.mkdir(exist_ok=True,parents=True)
            dest.write_bytes(z.read(f))
    return validate(folder)

def export(folder, out):
    card=validate(folder)
    with zipfile.ZipFile(out,"x",zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for f in sorted(pack_files(folder)):
            info=zipfile.ZipInfo(f)
            info.compress_type=zipfile.ZIP_DEFLATED
            info.external_attr=0o100644<<16
            z.writestr(info,(folder/f).read_bytes())
    with tempfile.TemporaryDirectory() as temp: unpack(out,Path(temp))
    print(card["name"],"→",out)

def materialize(root, dest, card, recipe):
    valid_card(card)
    recipe.update(name=card["rigProfile"],version=card["version"])
    build(recipe,root,dest)
    write(dest/"manifest.json",card)
    for f in ("avatar.png","room.png","props.png","forearm.png"):
        if f=="forearm.png" and not (root/f).exists(): continue
        path=root/f
        verify(not path.is_symlink() and path.resolve().is_relative_to(root.resolve()),"不能使用外部链接")
        (dest/f).write_bytes(path.read_bytes())

def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()

def reviewed(folder):
    state=read(folder/"design.json")
    verify(digest(folder/"portrait.png")==state["sha256"],"立绘发生变化。请另存新版样稿并重新确认。")
    return state

def approval(folder):
    state=reviewed(folder)
    verify((state.get("reply") or "").strip(),"立绘待用户确认。请先展示该版样稿，收到明确回复后才可开始制作。")
    if "review" in state:
        source=folder/state["review"]
        if source.is_dir():
            current=reviewed(source)
            verify(current.get("reply") and current["sha256"]==state["sha256"], "此工程与当前定稿不符，请从新定稿建立独立工程")
    return state

def check_design(folder):
    record=folder/".design"
    if not record.is_dir(): return  # Existing workspaces from earlier releases
    state=approval(record)
    card=read(folder/"manifest.json")
    for name,old in state["starterImages"].items():
        verify(digest(folder/name)!=old,"仍在使用示例图，请换成已确认的角色 "+name)
    for key,old in state["starterText"].items():
        verify(card[key]!=old,"请改写示例设定 "+key)
    unchanged=[event for event,lines in state["starterLines"].items() if card["lines"].get(event)==lines]
    verify(not unchanged,"请改写示例台词 "+", ".join(unchanged))

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    sub=parser.add_subparsers(dest="action",required=True)
    match=sub.add_parser("match",help="按重发原图内容查找同一角色的已有评审稿，不改变确认状态")
    match.add_argument("folder",type=Path)
    match.add_argument("portrait",type=Path)
    draft=sub.add_parser("draft",help="保存带参考来源的立绘样稿，等待用户评审")
    draft.add_argument("folder",type=Path)
    draft.add_argument("portrait",type=Path)
    draft.add_argument("--source",action="append",required=True,help="来源链接或用户提供的文件名及提炼元素，可重复传入")
    approve=sub.add_parser("approve",help="仅在用户明确同意这一版立绘后记录用户原话")
    approve.add_argument("folder",type=Path)
    approve.add_argument("--reply",required=True)
    approve.add_argument("--replaces",type=Path,help="用户明确改选时，指定这名角色原先已确认的样稿目录")
    new=sub.add_parser("init",help="从已确认的样稿建立新角色工程")
    new.add_argument("--design",type=Path,required=True)
    edit=sub.add_parser("edit",help="从已有角色包恢复工程，保留原 ID 和立绘，供维护使用")
    edit.add_argument("folder",type=Path)
    edit.add_argument("template",type=Path)
    new.add_argument("folder",type=Path)
    new.add_argument("--template",type=Path,default=ASSETS/"starter.zip")
    for arg in ["id","name","author"]: new.add_argument("--"+arg,required=True)
    pack=sub.add_parser("pack",help="按配方重建、检查并打包")
    pack.add_argument("folder",type=Path)
    pack.add_argument("zip",type=Path)
    sub.add_parser("check").add_argument("zip",type=Path)
    view=sub.add_parser("preview",help="导出可离线打开的播放器")
    view.add_argument("zip",type=Path)
    view.add_argument("html",type=Path)
    args=parser.parse_args()
    if args.action=="match":
        target=digest(args.portrait)
        found=[]
        for entry in sorted(args.folder.glob("*/design.json")):
            if read(entry)["sha256"]==target:
                state=reviewed(entry.parent)
                found.append(entry.parent)
                print(entry.parent, "已确认" if state.get("reply") else "未确认")
        if not found: print("没有逐字节相同的历史稿。请核对画面，保留新附件原件。")
        return
    if args.action=="draft":
        w,h=png_size(args.portrait)
        verify(w>0 and h>0 and all(src.strip() for src in args.source),"需要有效立绘及参考来源")
        args.folder.mkdir(exist_ok=False,parents=True)
        portrait=args.folder/"portrait.png"
        shutil.copyfile(args.portrait,portrait)
        write(args.folder/"design.json",dict(size=[w,h],sources=args.source,sha256=digest(portrait),reply=None))
        print("待用户确认，先展示这一版立绘",portrait)
        return
    if args.action=="approve":
        state=reviewed(args.folder)
        verify(not state["reply"] and args.reply.strip(),"请核对样稿版本与用户确认原话")
        if args.replaces:
            old=approval(args.replaces)
            verify(old["sha256"]!=state["sha256"],"两次立绘相同，无需改选")
            old.setdefault("history",[]).append(dict(reply=old["reply"],replacedBy=state["sha256"]))
            old["reply"]=None
            write(args.replaces/"design.json",old)
        state["reply"]=args.reply.strip()
        write(args.folder/"design.json",state)
        print("已记录用户对本版立绘的确认",args.folder)
        return
    with tempfile.TemporaryDirectory() as tmp:
        folder=Path(tmp)/"model"
        if args.action in ("init","edit"):
            if args.action=="init":
                state=approval(args.design)
                verify(args.id not in ("dragon","gemini","deepseek","claude","white-dragon"),"请为新角色选择独立 id")
            card=unpack(args.template,folder)
            if args.action=="init":
                verify(args.id!=card["id"],"新角色不能沿用模板 ID")
                state.update(starterText={k:card[k] for k in ("identity","greeting")},starterLines=card["lines"],
                             starterImages={k:digest(folder/k) for k in ("avatar.png","parts/head_hood.png")})
                card.update(id=args.id,name=args.name,author=args.author,version="1.0.0",platform="自制伙伴")
                valid_card(card)
            args.folder.mkdir(exist_ok=False,parents=True)
            if args.action=="init":
                design=args.folder/".design"
                design.mkdir()
                shutil.copyfile(args.design/"portrait.png",design/"portrait.png")
                # Track an adjacent local review so a later selection retires its old workspace.
                state["review"]=str(args.design.resolve())
                write(design/"design.json",state)
            write(args.folder/"manifest.json",card)
            write(args.folder/"recipe.json",layers_from(folder))
            for f in pack_files(folder):
                if f.endswith(".png"):
                    file=args.folder/f
                    file.parent.mkdir(exist_ok=True)
                    file.write_bytes((folder/f).read_bytes())
            print("已建新工程，请按确认稿替换原画和台词。" if args.action=="init" else "已还原原角色工程。",args.folder)
        elif args.action=="pack":
            for f in ["manifest.json","recipe.json"]:
                verify(not (args.folder/f).is_symlink(),"配置不能引用外部文件")
            check_design(args.folder)
            materialize(args.folder,folder,read(args.folder/"manifest.json"),read(args.folder/"recipe.json"))
            export(folder,args.zip)
        else:
            card=unpack(args.zip,folder)
            if args.action=="check": print(card["name"],card["version"],"OK"); return
            def png(f):
                return "data:image/png;base64,"+base64.b64encode((folder/f).read_bytes()).decode()
            rig=read(folder/"rig.json")
            for p in rig["parts"]: p["src"]=png(p["src"])
            payload=dict(rig=rig,skin=read(folder/"skeleton.json"),art=[png("room.png"),png("props.png")],profile=card["rigProfile"],card=card)
            if (folder/"forearm.png").is_file(): payload["forearm"]=png("forearm.png")
            encoded=base64.b64encode(json.dumps(payload,ensure_ascii=True).encode()).decode()
            template=(ASSETS/"preview.html").read_text()
            with args.html.open("x",encoding="utf-8") as stream:
                stream.write(template.replace("PACK_BASE64",encoded).replace("/*PLAYER*/",(ASSETS/"player.js").read_text()))
            print(args.html)

if __name__=="__main__": main()
