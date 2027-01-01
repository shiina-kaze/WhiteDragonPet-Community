#!/bin/zsh
set -eu
cd "$0:A:h/.."
out="$PWD/验收/桌面伙伴"
d=$(mktemp -d)
trap 'rm -rf -- "$d"' EXIT
jobsToWait=()
for name in dragon gemini deepseek claude; do
 "$out/桌伴小屋.build/Contents/MacOS/Dragon" --capture "$d/walk-$name" motion "$name" > "$d/qa-$name.log" &
 jobsToWait+=($!)
done
for job in "${jobsToWait[@]}"; do wait "$job"; done
cat "$d"/qa-*.log
for name in dragon gemini deepseek claude;do
 model="$out/伙伴/$name"
 if [[ "$name" == dragon ]];then model="$out/小白龙.langcore/characters/white-dragon"; fi
 node 分层骨骼/check-hem.mjs "$d/walk-$name/trace.json" "$model"
done
node --input-type=module - "$d" "$out" <<'JS'
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const results={};
for(const id of ['dragon','gemini','deepseek','claude']){
  const f=JSON.parse(fs.readFileSync(path.join(process.argv[2],'walk-'+id,'trace.json')));
  assert.equal(f.length,360);
  for(const [i,v] of f.entries()){
    assert.ok(Math.abs(v.time-i/30)<.00001);
    assert.equal(v.layers,42);assert.equal(v.bones,33);
    assert.ok(Object.values(v.points).flat().every(Number.isFinite));
    if(v.seated>.01){
      assert.ok(v.gait.walk<.06 && v.mode==='idle',id+' still running at frame '+i);
      assert.ok(v.points.shoeL[0]-v.points.shoeR[0]>150,id+' crossed ankles at frame '+i);
    }
  }
  for(const mode of ['walk','run','idle'])assert.ok(f.some(v=>v.mode===mode));
  const wave=f.slice(192,298);
  const peak=Math.max(...wave.slice(1).map((v,i)=>Math.hypot(...v.points.handR.map((c,j)=>c-wave[i].points.handR[j]))));
  const [x,y]=wave.reduce((a,b)=>a.points.handR[1]<b.points.handR[1]?a:b).points.handR;
  assert.ok(y<620 && x>130 && x<340 && peak<42,id+' seated wrist trajectory');
  assert.ok(wave.every(v=>v.points.handR[1]<922),id+' hand drops below desk');
  assert.ok(wave.filter(v=>v.wave>=.018).every(v=>v.keys.every(x=>x===0)),id+' typing before the wrist settles');
  // The running smile decays exponentially. It must be the only contribution
  // and stay below the .09 threshold for displaying the open-mouth texture.
  assert.ok(f.slice(144,165).every(v=>v.seated===1 && v.room==='listen' &&
    v.smile<.09 && Math.abs(v.smile-.4*v.gait.run)<1e-9));
  assert.ok(f.slice(172,298).every(v=>v.seated===1 && v.room==='work'));
  assert.ok(f.slice(315).every(v=>v.seated===0));
  results[id]={frames:f.length,fps:30,seated:f.findIndex(x=>x.seated===1),stood:f.findIndex((x,i)=>i>298&&x.seated===0),maxWaveDisplacementRigPixels:peak};
}
console.log(results);
fs.writeFileSync(path.join(process.argv[3],'动作衔接检查.json'),JSON.stringify(results,null,2)+'\n')
JS
movie="$out/四人·走跑落座与挥手.mp4"
ffmpeg -v error -y -framerate 30 -i "$d/walk-dragon/%04d.png" -framerate 30 -i "$d/walk-gemini/%04d.png" -framerate 30 -i "$d/walk-deepseek/%04d.png" -framerate 30 -i "$d/walk-claude/%04d.png" \
 -filter_complex '[0:v]crop=1080:1080:0:60,scale=560:560:flags=lanczos[a];[1:v]crop=1080:1080:0:60,scale=560:560:flags=lanczos[b];[2:v]crop=1080:1080:0:60,scale=560:560:flags=lanczos[c];[3:v]crop=1080:1080:0:60,scale=560:560:flags=lanczos[d];[a][b][c][d]xstack=inputs=4:layout=0_0|560_0|0_560|560_560[out]' \
 -map '[out]' -frames:v 360 -c:v libx264 -crf 15 -pix_fmt yuv420p -movflags +faststart "$movie"
ffmpeg -v error -xerror -i "$movie" -f null -
