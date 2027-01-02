#!/usr/bin/env python3
"""Turn measured layers and pivots into a LangCore rig, or audit an existing build."""
import argparse
from pathlib import Path
import json
import math
import shutil
import struct
import unicodedata

def read(path):
    return json.loads(path.read_text(encoding="utf-8"))

def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

def verify(value, message):
    if not value:
        raise ValueError(message)

def pair(point, name):
    verify(len(point) == 2 and all(math.isfinite(v) for v in point), "invalid coordinates: " + name)

def png_size(path):
    with path.open("rb") as fp:
        header = fp.read(26)
    verify(header[:8] == b"\x89PNG\r\n\x1a\n" and header[12:16] == b"IHDR", f"not a PNG: {path}")
    return struct.unpack(">II", header[16:24])

def layers_from(folder):
    rig = read(folder / "rig.json")
    skin = read(folder / "skeleton.json")
    verify(rig["schema"] == 2 and skin["schema"] == 1, "expected rig schema 2 and skeleton schema 1")
    verify({p["id"] for p in rig["parts"]} == set(skin["bindings"]), "layer and binding IDs differ")
    recipe = dict(name=rig["modelName"], version=rig["version"],
                  canvas=[rig["canvasWidth"], rig["canvasHeight"]],
                  face={k:rig[k] for k in ("headPivot","neckPivot","eyeLCenter","eyeRCenter","mouthCenter")},
                  bones=skin["bones"], layers=[])
    if "trailingTip" in skin: recipe["trailingTip"]=skin["trailingTip"]
    for p in sorted(rig["parts"],key=lambda x:x["zIndex"]):
        b = p["bounds"]
        owner=skin["bindings"][p["id"]]["bone"]
        verify(p["pivot"] == skin["bones"][owner][1:], "pivot differs from binding: " + p["id"])
        verify(png_size(folder / p["src"]) == (b["w"], b["h"]), "wrong crop: " + p["id"])
        item = dict(id=p["id"], name=p.get("nameZh",p["id"]), src=p["src"],
                    at=[b["x"], b["y"]], group=p["group"], grid=[p["meshCols"],p["meshRows"]],
                    **skin["bindings"][p["id"]])
        if p.get("clipBy"):
            item["clipBy"] = p["clipBy"]
        if p["opacity"] != 1:
            item["opacity"] = p["opacity"]
        recipe["layers"].append(item)
    return recipe

def build(spec, source, output=None):
    w,h = spec["canvas"]
    verify(w > 0 and h > 0,"empty canvas")
    bones = spec["bones"]
    roots = [b for b in bones if bones[b][0] is None]
    verify(len(roots) == 1, "expected one root bone")
    ordered = {}
    def visit(bone, chain):
        verify(bone in bones, f"missing parent: {bone}")
        verify(bone not in chain, "parent cycle: " + " > ".join(chain+[bone]))
        if bone in ordered:
            return
        parent,x,y = bones[bone]
        pair([x,y], bone)
        if parent is not None:
            visit(parent,chain+[bone])
        ordered[bone] = bones[bone]
    for bone in bones:
        visit(bone,[])
    rig = dict(schema=2, modelName=spec["name"], version=spec.get("version","1.0.0"),
               canvasWidth=w,canvasHeight=h,parts=[])
    for field in ("headPivot","neckPivot","eyeLCenter","eyeRCenter","mouthCenter"):
        pair(spec["face"][field],field)
        rig[field] = spec["face"][field]
    bindings = {}
    copies = []
    filenames = set()
    verify(spec["layers"],"no layers")
    LAYER_KEYS = {"id","name","src","at","group","grid","bone","blend","bareForearm","clipBy","opacity"}
    for z,layer in enumerate(spec["layers"]):
        unknown = sorted(set(layer) - LAYER_KEYS)
        verify(not unknown, f"未知图层字段 {layer.get('id','?')}: {', '.join(unknown)}")
        name = layer["id"]
        verify(name and name.isidentifier() and name not in bindings,"invalid or duplicate id: " + name)
        filename=unicodedata.normalize("NFD",name).casefold()
        verify(filename not in filenames,"texture filename collision: " + name)
        filenames.add(filename)
        bone = layer["bone"]
        verify(bone in bones,f"unknown bone: {name} -> {bone}")
        file = (source / layer["src"]).resolve()
        verify(file.is_relative_to(source.resolve()),f"texture not in source root: {name}")
        width,height = png_size(file)
        x,y = layer["at"]
        pair([x,y],name)
        verify(x>=0 and y>=0 and x+width<=w and y+height<=h,"crop outside canvas: " + name)
        group=layer.get("group","body")
        verify(group in {"head","body","hair","face","accessory"},"unknown group: "+group)
        grid=layer.get("grid",[8,8])
        verify(len(grid)==2 and all(isinstance(n,int) and n>=1 for n in grid), "invalid grid: " + name)
        part=dict(id=name,name=name,nameZh=layer.get("name",name),group=group,zIndex=z,
                  pivot=bones[bone][1:],meshCols=grid[0],meshRows=grid[1],src=f"parts/{name}.png",
                  bounds=dict(x=x,y=y,w=width,h=height),visible=True,opacity=layer.get("opacity",1))
        if "clipBy" in layer:
            verify(layer["clipBy"] in bindings,"mask must precede layer: "+name)
            part["clipBy"]=layer["clipBy"]
        bindings[name]={"bone":bone}
        if "blend" in layer:
            value=layer["blend"]
            pair(value["axis"],name)
            verify(math.hypot(*value["axis"])>0,"zero blend axis: "+name)
            for b,lo,hi in value["joints"]:
                verify(b in bones and math.isfinite(lo) and math.isfinite(hi) and hi>lo,"bad weight span: "+name)
            bindings[name]["blend"]=value
        if "bareForearm" in layer:
            palette=layer["bareForearm"]
            verify(name in ("arm_L_sleeve","arm_R_sleeve") and isinstance(palette,list) and len(palette)==3 and
                   all(isinstance(rgb,list) and len(rgb)==3 and all(type(n) is int and 0<=n<=255 for n in rgb) for rgb in palette),
                   "bareForearm 需要轮廓、阴影和肤色三组 RGB 值")
            bindings[name]["bareForearm"]=palette
        copies.append((file,part["src"]))
        rig["parts"].append(part)
    skin=dict(schema=1,bones=ordered,bindings=bindings)
    if "trailingTip" in spec:
        tip=spec["trailingTip"]
        pair(tip,"trailingTip")
        verify(0<=tip[0]<=w and 0<=tip[1]<=h,"尾尖在画布外")
        skin["trailingTip"]=tip
    if output is not None:
        output.mkdir(parents=True, exist_ok=False)
        (output/"parts").mkdir()
        for file,target in copies:
            shutil.copyfile(file,output/target)
        write(output/"rig.json",rig)
        write(output/"skeleton.json",skin)
    return f'动作配置 {spec["name"]} · {w}×{h} · {len(bindings)} 层 · {len(bones)} 骨骼节点'

if __name__ == "__main__":
    args=argparse.ArgumentParser(description=__doc__)
    sub=args.add_subparsers(dest="mode",required=True)
    make=sub.add_parser("build")
    make.add_argument("recipe",type=Path)
    make.add_argument("source",type=Path)
    make.add_argument("output",type=Path)
    check=sub.add_parser("check")
    check.add_argument("model",type=Path)
    check.add_argument("--recipe",type=Path)
    job=args.parse_args()
    if job.mode=="build":
        print(build(read(job.recipe),job.source,job.output))
    else:
        recipe=layers_from(job.model)
        print(build(recipe,job.model))
        if job.recipe:
            write(job.recipe,recipe)
