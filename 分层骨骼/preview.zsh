#!/bin/zsh
set -eu
cd "${0:A:h}/.."
out="$PWD/验收/桌面伙伴"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
"$out/桌伴小屋.build/Contents/MacOS/Dragon" --capture "$work" film
node 分层骨骼/check.mjs "$work/trace.json"
cp "$work/trace.json" "$out/骨骼轨迹.json"
ffmpeg -v error -y -framerate 30 -i "$work/%04d.png" -c:v libx264 -crf 15 -pix_fmt yuv420p -movflags +faststart "$out/小白龙·动作演示.mp4"
ffmpeg -v error -xerror -i "$out/小白龙·动作演示.mp4" -f null -
