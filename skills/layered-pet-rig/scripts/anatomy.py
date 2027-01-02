#!/usr/bin/env python3
"""Native-pixel anatomy boards for PetStudio. Python 3.10+, Pillow 10.1+."""
import argparse
import json
import math
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageOps

PAPER = "#20242b"
RED = "#e63539"
FONT = ImageFont.load_default(size=19)


def enlarged(im, box):
    tile = im.crop(box)
    return tile.resize((round(tile.width*2.5), round(tile.height*2.5)), Image.Resampling.LANCZOS)


def layout(rows, left=None):
    """Keep every cut at the same scale. Labels stay outside the inspected pixels."""
    margin = 12
    x0 = left.width + margin if left else 0
    width = max(sum(im.width+margin for _, im in row) for row in rows)
    heights = [max(im.height for _, im in row) + 46 for row in rows]
    sheet = Image.new("RGB", (x0+width+margin, max(sum(heights), left.height if left else 0)+margin), PAPER)
    if left:
        sheet.paste(left, (margin, 0))
    draw = ImageDraw.Draw(sheet)
    top = 0
    for row, height in zip(rows, heights):
        x = x0 + margin
        for label, tile in row:
            draw.text((x, top+8), label, font=FONT, fill="#fdd68e")
            sheet.paste(tile, (x, top+34))
            x += tile.width + margin
        top += height
    return sheet


def regions(im):
    # Morphology on a small working mask only. Crop the untouched source below.
    small = im.copy()
    small.thumbnail((768, 768))
    hue, sat, val = small.convert("HSV").split()
    mask = hue.point(lambda h: 255 if h <= 29 or h >= 241 else 0)
    for channel, lo, hi in ((sat, 20, 160), (val, 110, 255), (small.getchannel("A"), 128, 255)):
        mask = ImageChops.darker(mask, channel.point(lambda v: 255 if lo <= v <= hi else 0))
    for op in (ImageFilter.MinFilter(3), ImageFilter.MaxFilter(3), ImageFilter.MaxFilter(7), ImageFilter.MinFilter(7)):
        mask = mask.filter(op)
    # Padded 8-neighbour flood fill. Erase each visited pixel once.
    data = bytearray(ImageOps.expand(mask, 1).tobytes())
    stride = mask.width + 2
    offsets = (-1, 1, -stride-1, -stride, -stride+1, stride-1, stride, stride+1)
    result = []
    start = data.find(255)
    while start >= 0:
        stack = [start]
        data[start] = 0
        x0, y0, x1, y1, area = stride, mask.height+2, 0, 0, 0
        while stack:
            index = stack.pop()
            y, x = divmod(index, stride)
            x0, y0, x1, y1 = min(x0,x-1), min(y0,y-1), max(x1,x), max(y1,y)
            area += 1
            for step in offsets:
                if data[index+step]:
                    data[index+step] = 0
                    stack.append(index+step)
        if area >= mask.width*mask.height*.0012:
            kx, ky = im.width/mask.width, im.height/mask.height
            result.append((area, (int(x0*kx), int(y0*ky), round(x1*kx), round(y1*ky))))
        start = data.find(255, start+1)
    return [box for _, box in sorted(result, reverse=True)[:8]]


def art(path, extra):
    with Image.open(path) as src:
        im = src.convert("RGBA")
    alpha = im.getchannel("A")
    opaque = alpha.getextrema()[0] == 255
    if opaque:
        # An RGB screenshot has no alpha. Separate its connected background
        # at high-contrast edges and label the reconstructed mask.
        rgb = im.convert("RGB")
        edges = ImageChops.difference(rgb.filter(ImageFilter.MaxFilter(3)),rgb.filter(ImageFilter.MinFilter(3)))
        dr,dg,db = edges.split()
        mask = ImageChops.lighter(ImageChops.lighter(dr,dg),db).point(lambda v: 255 if v>21 else 0)
        mask = mask.filter(ImageFilter.MaxFilter(3))
        for corner in ((0,0), (im.width-1,0), (0,im.height-1), (im.width-1,im.height-1)):
            if not mask.getpixel(corner):
                ImageDraw.floodfill(mask,corner,128)
        alpha = mask.point(lambda v: 0 if v == 128 else 255).filter(ImageFilter.MinFilter(5))
    else:
        rgb = Image.new("RGB", im.size, "#888888")
        rgb.paste(im, mask=alpha)
    bounds = alpha.getbbox()
    if not bounds:
        raise ValueError("原图没有可见像素")
    boxes = regions(im)
    x, y, right, bottom = bounds
    w, h = right-x, bottom-y
    # Socks and shoes rarely match the skin filter. Include both lower limbs.
    if h > w*1.18:
        mid = x+w//2
        boxes.extend([(x, bottom-round(h*.29), mid, bottom), (mid, bottom-round(h*.29), right, bottom)])
    if not boxes or (w >= h*.78 and len(boxes)==1):
        boxes = [bounds]
    boxes.extend(extra)
    tiles = []
    for i, (a,b,c,d) in enumerate(boxes, 1):
        if not (0 <= a < c <= im.width and 0 <= b < d <= im.height):
            raise ValueError(f"审查框 {i} 超过原图范围")
        pad = max(12, round(min(c-a,d-b)*.26))
        box = (max(0,a-pad), max(0,b-pad), min(im.width,c+pad), min(im.height,d+pad))
        tiles.append((f"#{i}   2.5x", enlarged(rgb, box)))
    rows = [tiles[i:i+2] for i in range(0,len(tiles),2)]
    k = min(780/im.width, 920/im.height, 2.5, max(1,(sum(max(c.height for _,c in row)+46 for row in rows)-78)/(2*im.height)))
    size = (round(im.width*k), round(im.height*k))
    view = Image.new("RGB",im.size,"#888888")
    view.paste(rgb,mask=alpha if opaque else None)
    view = view.resize(size, Image.Resampling.LANCZOS)
    draw = ImageDraw.Draw(view)
    for i, box in enumerate(boxes, 1):
        rect = tuple(round(v*k) for v in box)
        draw.rectangle(rect, outline=RED, width=3)
        a, b = rect[:2]
        draw.rectangle((a,b,a+26,b+25), fill=RED)
        draw.text((a+3,b+1), str(i), font=FONT, fill="white")
    silhouette = alpha.point(lambda v: 0 if v>128 else 255).resize(size, Image.Resampling.NEAREST)
    left = Image.new("RGB", (view.width, view.height*2+78), PAPER)
    label = ImageDraw.Draw(left)
    label.text((0,7), f"{im.width} x {im.height}", font=FONT, fill="white")
    left.paste(view, (0,34))
    label.text((0,view.height+42), "RGB contour" if opaque else "Alpha", font=FONT, fill="white")
    left.paste(silhouette, (0,view.height+70))
    return layout(rows, left)


def project(frame, point):
    x, y, sx, sy = frame["projection"]
    return x+point[0]*sx, y+point[1]*sy


def wave_peaks(frames):
    active = [i for i, f in enumerate(frames) if f["wave"] >= .95]
    if not active:
        raise ValueError("缺少站立挥手高位帧")
    def hand(i):
        return frames[i]["points"]["handR"]
    return [min(active, key=lambda i: hand(i)[1]), min(active, key=lambda i: hand(i)[0]),
            max(active, key=lambda i: hand(i)[0])]


def motion(root, frames, wave):
    def cut(i, name, sides, legs=False, standing=False):
        frame = (wave if standing else frames)[i]
        folder = root/"wave" if standing else root
        joints = ("thigh","knee","shoe","toe") if legs else ("shoulder","elbow","wrist","hand")
        points = [project(frame,frame["points"][joint+side]) for side in sides for joint in joints]
        xs, ys = zip(*points)
        pad = math.ceil(abs(frame["projection"][3]) * (135 if legs else 94))
        with Image.open(folder/f"{i:04d}.png") as im:
            box = (max(0,int(min(xs))-pad), max(0,int(min(ys))-pad),
                   min(im.width,math.ceil(max(xs))+pad), min(im.height,math.ceil(max(ys))+pad))
            return (f"{name}   {i:04d}   {sides}   2.5x", enlarged(im.convert("RGB"), box))

    rows = [[cut(i,name,"R",standing=True) for i,name in zip(wave_peaks(wave),("Wave peak","Wave left","Wave right"))]]
    rows.append([cut(0,"Idle",s) for s in "RL"])
    for mode in ("walk","run"):
        steps = [(math.dist(f["points"]["shoeL"],f["points"]["shoeR"]),i) for i,f in enumerate(frames)
                 if f["mode"] == mode and f["gait"]["walk"]>.99 and
                 (f["gait"]["run"]>.95 if mode=="run" else f["gait"]["run"]<.05)]
        rows.append([cut(min(steps)[1], mode+" pass", "RL", legs=True),
                     cut(max(steps)[1], mode+" stride", "RL", legs=True)])
    for i,name in ((153,"Listen"),(295,"Type"),(222,"Seated wave")):
        rows.append([cut(i,name,s) for s in "RL"])
    return layout(rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["art","motion"])
    parser.add_argument("source", type=Path, help="原图或含 trace.json 和 wave/ 的实拍目录")
    parser.add_argument("--out", type=Path, help="输出目录")
    parser.add_argument("--box", nargs=4, type=int, action="append", default=[], metavar=("X0","Y0","X1","Y1"))
    args = parser.parse_args()
    root = args.source
    if args.mode == "art":
        board = art(root,args.box)
        dest = (args.out or root.parent)/"anatomy-art.png"
    else:
        if args.box:
            parser.error("--box 只用于原画")
        def read(folder):
            return json.loads((folder/"trace.json").read_text(encoding="utf-8"))
        board = motion(root,read(root),read(root/"wave"))
        dest = (args.out or root)/"anatomy-board.png"
    dest.parent.mkdir(parents=True,exist_ok=True)
    board.save(dest)
    print(dest)


if __name__ == "__main__":
    main()
