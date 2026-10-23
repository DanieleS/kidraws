"""Recreate all extra SVGs from their versioned raster originals.
Run: python3 tools/raster/trace_extra.py
Requires Python numpy/scipy/Pillow and system libpotrace (e.g. libpotrace0).
"""
import json,hashlib
from pathlib import Path
from PIL import Image
from trace_bitmap import cleanup,write_svg
ROOT=Path(__file__).resolve().parents[2]
def main():
 manifest=json.loads((ROOT/'art-sources/morbidi-extra-v1/manifest.json').read_text())
 for item in manifest:
  source=ROOT/item['source']
  if hashlib.sha256(source.read_bytes()).hexdigest()!=item['source_sha256']:
   raise ValueError('Raster source checksum changed: '+item['id'])
  mask=cleanup(Image.open(source),item['min_area_fraction'],item['closing'])
  write_svg(mask,ROOT/item['file'],item['name'])
 print(f'Regenerated {len(manifest)} SVGs from original raster sources.')
if __name__=='__main__':main()
