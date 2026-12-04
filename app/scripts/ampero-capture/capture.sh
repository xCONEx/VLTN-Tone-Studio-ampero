#!/bin/sh
# Records what Hotone's Ampero II editor says to the pedal, to learn commands Tone Studio does not know (IR import, NAM, globals).
# It works on a COPY of the editor in ~/ampero-captura; the installed one is not touched. Hotone's files stay on this computer.
#   sh scripts/ampero-capture/capture.sh           build the copy and record
#   sh scripts/ampero-capture/capture.sh --build   build only
set -eu
here=$(cd "$(dirname "$0")" && pwd)
src="${AMPERO_EDITOR:-/Applications/Ampero II.app}"
work="${AMPERO_CAPTURE_DIR:-$HOME/ampero-captura}"
app="$work/Ampero II (captura).app"

[ -d "$src" ] || { echo "Editor não encontrado em: $src" >&2; exit 1; }
mkdir -p "$work"
rm -rf "$app"
cp -R "$src" "$app"
clang -dynamiclib -arch arm64 -arch x86_64 -fblocks -framework CoreMIDI -framework CoreFoundation -o "$work/logger.dylib" "$here/logger.c"
codesign --force --sign - "$work/logger.dylib"
# Signed again without the hardened runtime, or macOS would refuse the recorder
codesign --force --deep --sign - "$app"
echo "Cópia pronta: $app"
[ "${1:-}" = "--build" ] && exit 0

log="$work/captura-$(date +%Y%m%d-%H%M%S).log"
cat <<TXT

ANTES: feche o editor original e o Tone Studio. Conecte a pedal por USB.
NUNCA aceite atualização de firmware nesta cópia.
Use somente slots vazios.

Gravando em: $log
TXT
AMPERO_CAPTURE_LOG="$log" DYLD_INSERT_LIBRARIES="$work/logger.dylib" "$app/Contents/MacOS/mp380" >"$work/editor.out" 2>&1 &
pid=$!
trap 'kill $pid 2>/dev/null || true' EXIT
echo "Antes de cada ação no editor, descreva-a aqui e aperte Enter. Linha vazia encerra."
while printf '> ' && IFS= read -r note && [ -n "$note" ]; do
  printf '%s MARK %s\n' "$(date +%s)" "$note" >>"$log"
done
echo "Captura salva em: $log"
echo "Resumo:  node $here/decode.mjs \"$log\""
