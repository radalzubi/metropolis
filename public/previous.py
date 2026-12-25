"""Freeze pre-OD simulator with its scripts in one file for direct comparisons."""
from pathlib import Path
import re, subprocess
def source(file):
    return subprocess.check_output(['git','show','35a7d178d63dc3d60b1cf10f4d094b15e6135038:lab/'+file],text=True)
html=source('index.html').replace('<link rel="stylesheet" href="city.css">','<style>'+source('city.css')+'</style>')
html=html.replace('<main>','<p>Archived two-destination assignment · <a href="index.html">Return to the current model</a></p><main>')
html=re.sub('<script src="(.*?)"></script>',lambda m:'<script>'+source(m[1])+'</script>',html)
Path('lab/previous.html').write_text(html)
