#!/bin/sh
# Rebuilds reel.mp4 from the live free calculator. Usage: sh build.sh <empty work dir>
# 1. cap.cjs photographs marketslap.com/bonus-bet-calculator in each step (nothing typed in by hand).
# 2. frames.cjs draws page.html at 30 frames a second; the timeline is T in page.html.
# 3. sound.py makes the backing track (original, no samples), timed to the same steps.
set -e
SRC=$(cd "$(dirname "$0")" && pwd); cd "$1"
node "$SRC/cap.cjs"
for i in 0 1 2 3; do node "$SRC/frames.cjs" full $(echo "$i*5.5" | bc) $(echo "($i+1)*5.5" | bc) q$i.mp4 & done; wait
for i in 0 1 2 3; do echo "file 'q$i.mp4'"; done > list.txt
python3 -I "$SRC/sound.py"
ffmpeg -y -loglevel error -f concat -safe 0 -i list.txt -i sound.wav -c:v copy -af loudnorm=I=-16:TP=-1.5:LRA=7 -ar 44100 -c:a aac -b:a 160k -shortest -movflags +faststart reel.mp4
