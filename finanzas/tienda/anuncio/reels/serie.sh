#!/bin/bash
# Produce un video de la serie 06-11.  Uso: serie.sh <número> <carpeta de salida> [voz.mp3]
# Sin voz sale con música y subtítulos. Con voz, primero mide las frases y anótalas en serie-tiempos.js.
set -e; cd "$(dirname "$0")"; v=$1; out=$2; voz=$3; t=$(mktemp -d)
declare -A N=([06]=06-cinco-fugas [07]=07-ahorra-un-millon [08]=08-salario-minimo-2027 [09]=09-el-tinto [10]=10-las-cuotas [11]=11-anotar-gastos) TONO=([06]=0 [07]=2 [08]=-2 [09]=3 [10]=-1 [11]=1)
read -r D C M <<<"$(node serie-render.cjs $v info | python3 -c "import json,sys;j=json.load(sys.stdin);print(j['DUR'],j['CIE'],{'10':j['CIE']*.7,'08':j['CIE']*.75}.get(j['id'],j['CIE']*.3))")"
p=(); for i in 0 1 2 3; do node serie-render.cjs $v $t $i 4 & p+=($!); done; for x in "${p[@]}"; do wait $x; done
python3 ../musica.py $t/m.wav $M $C $D ${TONO[$v]}
V=(-framerate 30 -i $t/%04d.jpg -i $t/m.wav); X=(-t $D -r 30 -c:v libx264 -preset fast -crf 19 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 192k -ar 48000 -map_metadata -1 -movflags +faststart)
f="[0:v]noise=alls=3:allf=t,scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p[v]"
if [ -n "$voz" ]; then ffmpeg -y -v error "${V[@]}" -i "$voz" -filter_complex "$f;[2:a]loudnorm=I=-15:TP=-2,aresample=48000,apad[a2];[1:a]volume=-16dB[a1];[a1][a2]amix=2:normalize=0:duration=first,alimiter=limit=0.84:level=0[a]" -map '[v]' -map '[a]' "${X[@]}" "$out/finalegre-${N[$v]}.mp4"
else ffmpeg -y -v error "${V[@]}" -filter_complex "$f;[1:a]loudnorm=I=-16:TP=-1.5[a]" -map '[v]' -map '[a]' "${X[@]}" "$out/finalegre-${N[$v]}.mp4"; fi
ffmpeg -y -v error -ss 1 -i "$out/finalegre-${N[$v]}.mp4" -frames:v 1 -q:v 2 "$out/portada-$v.jpg"; rm -rf "$t"; echo "$v listo"
