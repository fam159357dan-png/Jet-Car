#!/bin/bash
# bash run.sh look front:0 back:48 ...  -> contact sheet; bash run.sh export
D="$(cd "$(dirname "$0")" && pwd)"; O="${OUT:-$D/out}"; mkdir -p "$O"; rm -f "$O"/*_[0-9][0-9].png
"/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --python-exit-code 1 --python "$(cygpath -m "$D/vehicle.py")" -- "$(cygpath -m "$O")" "$@" 2>&1 | grep -E "PARTS|Error|line [0-9]+|Finished" 
