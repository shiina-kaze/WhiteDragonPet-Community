#!/bin/zsh
set -eu
cd "$0:A:h/.."
out=$PWD/验收/桌面伙伴
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
"$out/桌伴小屋.build/Contents/MacOS/Dragon" --capture "$work" listen
node --input-type=module - "$work/trace.json" "$out/听歌检查.json" <<'JS'
import fs from 'node:fs';
import assert from 'node:assert/strict';
const a=JSON.parse(fs.readFileSync(process.argv[2]));
const maxOpen=Math.max(...a.map(f=>f.smile));
assert.equal(a.length,840);
assert.equal(maxOpen,0);
assert(a.every(f=>f.mode==='idle'));
assert(a.slice(0,90).every(f=>f.listening===0));
assert(a.slice(180,690).every(f=>f.listening>.99));
assert(a.slice(750).every(f=>f.listening<.002));
const summary={frames:a.length,fps:30,start:3,stop:23,bpm:108,maxOpen,
  samples:a.filter((f,i)=>i%15===0).map(f=>({seconds:f.time,weight:f.listening,head:f.points.head}))};
fs.writeFileSync(process.argv[3],JSON.stringify(summary,null,2)+'\n')
JS
ffmpeg -v error -y -framerate 30 -i "$work/%04d.png" -c:v libx264 -crf 15 -pix_fmt yuv420p -movflags +faststart "$out/小白龙·听歌与休息.mp4"
ffmpeg -v error -xerror -i "$out/小白龙·听歌与休息.mp4" -f null -
