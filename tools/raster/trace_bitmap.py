"""Trace binary line art with system libpotrace (no embedded raster in SVG).
Requires numpy, scipy, Pillow, libpotrace. Own ctypes ABI declarations for potrace 1.x.
"""
import ctypes as C
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from pathlib import Path
class Point(C.Structure):_fields_=[('x',C.c_double),('y',C.c_double)]
class Curve(C.Structure):_fields_=[('n',C.c_int),('tag',C.POINTER(C.c_int)),('c',C.POINTER(Point*3))]
class TracePath(C.Structure):pass
TracePath._fields_=[('area',C.c_int),('sign',C.c_int),('curve',Curve),('next',C.POINTER(TracePath)),('childlist',C.POINTER(TracePath)),('sibling',C.POINTER(TracePath)),('priv',C.c_void_p)]
class Bitmap(C.Structure):_fields_=[('w',C.c_int),('h',C.c_int),('dy',C.c_int),('map',C.POINTER(C.c_ulong))]
class Params(C.Structure):_fields_=[('turdsize',C.c_int),('turnpolicy',C.c_int),('alphamax',C.c_double),('opticurve',C.c_int),('opttolerance',C.c_double)]
class State(C.Structure):_fields_=[('status',C.c_int),('plist',C.POINTER(TracePath)),('priv',C.c_void_p)]
def trace(mask):
 lib=C.CDLL('libpotrace.so.0');lib.potrace_param_default.restype=C.POINTER(Params)
 lib.potrace_trace.argtypes=[C.POINTER(Params),C.POINTER(Bitmap)];lib.potrace_trace.restype=C.POINTER(State)
 lib.potrace_state_free.argtypes=[C.POINTER(State)];lib.potrace_param_free.argtypes=[C.POINTER(Params)]
 h,w=mask.shape;bits=C.sizeof(C.c_ulong)*8;dy=(w+bits-1)//bits
 padded=np.pad(mask,((0,0),(0,dy*bits-w)))
 words=np.packbits(padded,axis=1,bitorder='big').view('>u8' if bits==64 else '>u4').astype(np.uint64 if bits==64 else np.uint32).ravel()
 bitmap=Bitmap(w,h,dy,words.ctypes.data_as(C.POINTER(C.c_ulong)))
 params=lib.potrace_param_default();params.contents.turdsize=10;params.contents.alphamax=1.;params.contents.opticurve=1;params.contents.opttolerance=.2
 state=lib.potrace_trace(params,C.byref(bitmap))
 if not state or state.contents.status:raise RuntimeError('Potrace tracing failed')
 paths=[];node=state.contents.plist
 def f(v):return f'{v:.2f}'.rstrip('0').rstrip('.')
 while node:
  cv=node.contents.curve
  start=cv.c[cv.n-1][2];s=[f'M{f(start.x)} {f(start.y)}']
  for i in range(cv.n):
   pts=cv.c[i]
   if cv.tag[i]==2:s.append('L'+' '.join(f'{f(pts[j].x)} {f(pts[j].y)}' for j in [1,2]))
   else:s.append('C'+' '.join(f'{f(q.x)} {f(q.y)}' for q in pts))
  s.append('Z');paths.append(' '.join(s));node=node.contents.next
 lib.potrace_state_free(state);lib.potrace_param_free(params)
 return ' '.join(paths)
def cleanup(image,min_area=.002,closing=0):
 a=np.asarray(image.convert('L'))<170
 if closing:a=ndi.binary_closing(a,iterations=closing)
 # Remove disconnected black specks only; retain thin open facial strokes.
 labels,n=ndi.label(a);sizes=np.bincount(labels.ravel());a &= sizes[labels]>=10
 labels,n=ndi.label(~a);sizes=np.bincount(labels.ravel());outside=np.unique(np.r_[labels[0],labels[-1],labels[:,0],labels[:,-1]])
 fill=(sizes<a.size*min_area);fill[outside]=False;fill[0]=False;a |= fill[labels]
 return a

def write_svg(mask,destination,title):
 from html import escape
 h,w=mask.shape
 # Fit on 7:5 canvas; source remains centered with a generous 7% safety margin.
 scale=min(1560/w,1118/h);tx=(1820-w*scale)/2;ty=(1300-h*scale)/2
 data=trace(mask)
 svg=f'<svg xmlns="http://www.w3.org/2000/svg" width="1820" height="1300" viewBox="0 0 1820 1300" role="img" aria-labelledby="title"><title id="title">{escape(title)} — Morbidi amici</title><desc>Illustrazione raster originale ricalcata con Potrace; sole curve vettoriali, nessuna immagine incorporata.</desc><g transform="translate({tx:.4f} {ty:.4f}) scale({scale:.7f})"><path fill="#141018" fill-rule="evenodd" d="{data}"/></g></svg>\n'
 Path(destination).write_text(svg)
if __name__=='__main__':
 import argparse
 p=argparse.ArgumentParser();p.add_argument('source');p.add_argument('destination');p.add_argument('--title',default='Disegno');p.add_argument('--min-area',type=float,default=.002);p.add_argument('--closing',type=int,default=0);args=p.parse_args()
 image=Image.open(args.source);mask=cleanup(image,args.min_area,args.closing);write_svg(mask,args.destination,args.title)
