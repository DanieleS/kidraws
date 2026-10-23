"""Probe deepest points in every colorable white raster region, before SVG tracing."""
import json,sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from trace_bitmap import cleanup
a=~cleanup(Image.open(sys.argv[1]),float(sys.argv[3]),int(sys.argv[4]))
labels,n=ndi.label(a);outside=set(np.unique(np.r_[labels[0],labels[-1],labels[:,0],labels[:,-1]]));probes=[]
distance=ndi.distance_transform_edt(a)
for i in range(1,n+1):
 if i in outside:continue
 inside=labels==i
 y,x=np.unravel_index(np.argmax(distance*inside),a.shape)
 probes.append([int(x),int(y)])
open(sys.argv[2],'w').write(json.dumps({'probes':probes}))
