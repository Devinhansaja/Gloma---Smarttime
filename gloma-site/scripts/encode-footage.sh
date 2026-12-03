#!/usr/bin/env bash
# Encodes licensed Pexels source clips (see docs/ASSET_LICENSES.md) into web-ready,
# seamlessly looping background videos and WebP posters.
#
#   bash scripts/encode-footage.sh <folder with <pexelsId>.mp4 sources>
#
# Each loop is L seconds long: the last F seconds cross-fade into the first F seconds,
# so the end frame equals the start frame and the loop has no visible cut.
set -euo pipefail
SRC="${1:?source folder}"
OUT_V="$(dirname "$0")/../public/videos"
OUT_P="$(dirname "$0")/../public/posters"
mkdir -p "$OUT_V" "$OUT_P"

# loop <id> <name> <start> <L> <F> <grade> <width> <portrait:0|1> <av1:0|1> [extra CRF for busy clips]
loop() {
  local id=$1 name=$2 ss=$3 L=$4 F=$5 grade=$6 W=$7 portrait=$8 av1=$9 q=${10:-0}
  # ONLY="name1 name2" limits a run to some clips
  if [ -n "${ONLY:-}" ] && [[ " $ONLY " != *" $name "* ]]; then return 0; fi
  local tmp="$OUT_V/.$name.master.mkv"
  local total; total=$(python -c "print($L+$F)")
  local off; off=$(python -c "print($L-$F)")
  ffmpeg -v error -y -ss "$ss" -t "$total" -i "$SRC/$id.mp4" -an -filter_complex \
    "[0]fps=30,${grade},setpts=PTS-STARTPTS,split[a][b];\
     [a]trim=$F:$total,setpts=PTS-STARTPTS[main];\
     [b]trim=0:$F,setpts=PTS-STARTPTS[head];\
     [main][head]xfade=transition=fade:duration=$F:offset=$off,format=yuv420p[v]" \
    -map "[v]" -c:v ffv1 "$tmp"

  local H=$(( W * 9 / 16 ))
  local vf="scale=$W:$H:flags=lanczos"
  ffmpeg -v error -y -i "$tmp" -vf "$vf" -c:v libx264 -preset slow -crf $((27 + q)) -profile:v high -pix_fmt yuv420p -movflags +faststart "$OUT_V/$name.mp4"
  ffmpeg -v error -y -i "$tmp" -vf "$vf" -c:v libvpx-vp9 -b:v 0 -crf $((38 + q + q)) -row-mt 1 -deadline good -cpu-used 2 "$OUT_V/$name.webm"
  if [ "$av1" = 1 ]; then
    ffmpeg -v error -y -i "$tmp" -vf "$vf" -c:v libsvtav1 -crf 40 -preset 6 -pix_fmt yuv420p "$OUT_V/$name.av1.webm"
  fi
  ffmpeg -v error -y -i "$tmp" -frames:v 1 -vf "$vf" -c:v libwebp -quality 72 "$OUT_P/${name%-1080}.webp"

  if [ "$portrait" = 1 ]; then
    local pv="crop=ih*9/16:ih,scale=720:1280:flags=lanczos"
    local pname="${name%-1080}-portrait"
    ffmpeg -v error -y -i "$tmp" -vf "$pv" -c:v libx264 -preset slow -crf 28 -pix_fmt yuv420p -movflags +faststart "$OUT_V/$pname.mp4"
    ffmpeg -v error -y -i "$tmp" -vf "$pv" -c:v libvpx-vp9 -b:v 0 -crf 39 -row-mt 1 -deadline good -cpu-used 2 "$OUT_V/$pname.webm"
    ffmpeg -v error -y -i "$tmp" -frames:v 1 -vf "$pv" -c:v libwebp -quality 72 "$OUT_P/$pname.webp"
  fi
  rm -f "$tmp"
  echo "encoded $name"
}

COOL="colorbalance=bs=.06:bm=.03:rs=-.03"
loop 34645139 hero-1080      0 14 1.5 "$COOL,eq=brightness=-.02:contrast=1.06"                 1920 1 1
loop 11016395 horizon-1080   2 14 1.5 "colorbalance=bs=.05:rs=-.02,eq=saturation=.9"           1920 1 0
loop 40055307 sol-ai         0  8 1.5 "hue=h=185:s=.9,eq=contrast=1.05"                       1280 0 0 4
loop 33646557 sol-commerce   0 10 1.5 "eq=saturation=.85:brightness=-.03"                       1280 0 0
loop 27980029 sol-systems    0  8 1.5 "eq=contrast=1.08"                                        1280 0 0
loop 38711532 sol-marketing  2 12 1.5 "$COOL,eq=brightness=-.18:contrast=1.15:saturation=.9"   1280 0 0
loop 30064791 innovation     0 10 1.5 "hue=h=25:s=.8,eq=brightness=-.06:contrast=1.08,gblur=sigma=.8"  960 0 0 5
