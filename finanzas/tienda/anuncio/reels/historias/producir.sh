#!/bin/bash
# Produce una historia.  Uso: producir.sh <h6> <carpeta de salida> [audio]   (sin audio sale muda, lista para montar la voz; con audio, el .wav ya mezclado por voces.py)
set -e; cd "$(dirname "$0")"; t=$(mktemp -d); mkdir -p "$2"
read -r D N <<<"$(node render.cjs $1 info | python3 -c "import json,sys;j=json.load(sys.stdin);print(j['DUR'],j['archivo'])")"
p=(); for i in 0 1 2 3; do node render.cjs $1 $t $i 4 & p+=($!); done; for x in "${p[@]}"; do wait $x; done
A=(-an -sn); [ -n "$3" ] && A=(-i "$3" -map 1:a -af apad -c:a aac -b:a 192k -ar 48000)
ffmpeg -y -v error -framerate 30 -i $t/%04d.jpg "${A[@]:0:2}" -map 0:v "${A[@]:2}" -vf "noise=alls=3:allf=t,scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p" -t $D -r 30 -c:v libx264 -preset fast -crf 19 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -map_metadata -1 -movflags +faststart "$2/finalegre-historia-$N.mp4"
ffmpeg -y -v error -ss 1 -i "$2/finalegre-historia-$N.mp4" -frames:v 1 -q:v 2 "$2/portada-historia-$N.jpg"; rm -rf "$t"; echo listo
