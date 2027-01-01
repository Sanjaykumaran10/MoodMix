#!/usr/bin/env python3
"""Package aapt2 proto resources and D8 output as one Android App Bundle base module."""
import sys
import zipfile
from pathlib import Path

resources, dex, output = map(Path, sys.argv[1:])
with zipfile.ZipFile(resources) as source, zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as base:
    names = set(source.namelist())
    assert {"AndroidManifest.xml", "resources.pb"} <= names, "AAPT2 must produce proto resources"
    for entry in source.infolist():
        if entry.is_dir():
            continue
        name = entry.filename
        if name == "AndroidManifest.xml":
            target = "manifest/AndroidManifest.xml"
        elif name == "resources.pb" or name.startswith(("res/", "assets/")):
            target = name
        else:
            raise ValueError(f"Unexpected proto resource entry: {name}")
        base.writestr(target, source.read(entry))
    dex_files = sorted(dex.glob("classes*.dex"))
    assert dex_files and dex_files[0].name == "classes.dex", "D8 did not produce classes.dex"
    for f in dex_files:
        base.write(f, f"dex/{f.name}")
