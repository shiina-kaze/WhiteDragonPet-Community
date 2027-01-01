#!/bin/zsh
set -eu
cd "$0:A:h/.."
out="$PWD/验收/桌面伙伴"
id=$1
case "$id" in
  dragon) name=小白龙 ;;
  gemini) name=小基米 ;;
  deepseek) name=小肥鱼 ;;
  claude) name=小克 ;;
  *) exit 2 ;;
esac
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
"$out/桌伴小屋.build/Contents/MacOS/Dragon" --capture "$work" rooms "$id"
movie="$out/$name·听音室与办公桌.mp4"
node --input-type=module - "$work/trace.json" "$out/$name·坐姿检查.json" <<'JS'
import fs from 'node:fs';
import assert from 'node:assert/strict';
const a=JSON.parse(fs.readFileSync(process.argv[2]));
const maxMouth=Math.max(...a.map(f=>f.smile));
assert.equal(a.length,450);assert.equal(maxMouth,0);
assert(a.slice(0,225).every(f=>f.room==='listen'&&f.keys.every(k=>k===0)));
const resting=a.slice(30,225);
assert(resting.every(f=>f.hands.every(h=>h==='listen')&&!f.points.tipR&&!f.points.tipL));
assert(resting.every(f=>f.points.handR[1]<f.points.elbowR[1]-120&&f.points.handL[1]>f.points.elbowL[1]));
assert(a.slice(255).every(f=>f.hands.every(h=>h==='keys')));
assert(a.slice(225).every(f=>f.room==='work'));
assert(a.slice(387).every(f=>f.request&&f.keys.every(k=>k===0)));
const range=xs=>[Math.min(...xs),Math.max(...xs)];
const checks={frames:a.length,fps:30,maxMouth,deskAt:7.5,reviewAt:12.9,restingFrames:resting.length};
for(const [i,side] of ['R','L'].entries()){
  const writing=a.slice(255,387),hands=writing.map(f=>f.points['hand'+side]);
  const x=range(hands.map(([x])=>521.5+(x-561)*.76/1.402)),y=range(hands.map(([,y])=>511.5+(y-701)*.76/1.402));
  const taps=writing.filter((f,j)=>j && f.keys[i]>.5 && writing[j-1].keys[i]<=.5).length;
  const presses=writing.filter(f=>f.keys[i]>.85);
  const columns=[...new Set(presses.map(f=>f.keyColumns[i]))].sort();
  assert.deepEqual(columns,i===0?[3,4]:[7,8]);
  for(const f of presses){
    const [u,v]=f.points['tip'+side];
    // Keyboard and fingers must meet on the same 16 x 11 key, even mid-burst.
    const dx=521.5+(u-561)*.76/1.402-(384+21*f.keyColumns[i]);
    const dy=511.5+(v-701)*.76/1.402-618.5;
    assert(Math.abs(dx)<8&&Math.abs(dy)<5.5,side+' missed key at '+f.time)
  }
  checks[side]={x,y,taps,columns,contactFrames:presses.length};
  assert(taps>3 && x[0]>374 && x[1]<638 && y[0]>575 && y[1]<644,JSON.stringify(checks));
}
fs.writeFileSync(process.argv[3],JSON.stringify(checks,null,2)+'\n');console.log(checks)
JS
ffmpeg -v error -y -framerate 30 -i "$work/%04d.png" -c:v libx264 -crf 15 -pix_fmt yuv420p -movflags +faststart "$movie"
ffmpeg -v error -xerror -i "$movie" -f null -
