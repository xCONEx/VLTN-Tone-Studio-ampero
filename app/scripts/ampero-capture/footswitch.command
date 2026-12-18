#!/bin/sh
# Double-click to record the footswitch MIDI. The log goes to ~/ampero-captura.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
work="$HOME/ampero-captura"
mkdir -p "$work"
clang -framework CoreMIDI -framework CoreFoundation -o "$work/footswitch" "$here/footswitch.c"
"$work/footswitch" "$work/footswitch-$(date +%Y%m%d-%H%M%S).log"
