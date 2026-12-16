"""Prepare the full CC0 sung phrase with breathing room on each pass."""
import hashlib
from pathlib import Path
import subprocess
import sys
import numpy as np
path=Path(sys.argv[1])/'fs412456.mp3'
if hashlib.sha256(path.read_bytes()).hexdigest()!='bd3ce3709c1315e12caf58a997c341d9a54d439d1b682654a7a0595edeeb6dd1':
    raise ValueError('Unexpected sargam recording')
x=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(path),'-ar','32000',
    '-ac','1','-f','f32le','pipe:1']),'<f4').astype(float)
x[:640]*=np.linspace(0,1,640)
x[-1600:]*=np.linspace(1,0,1600)
x*=min(.89/np.max(abs(x)),.105/np.sqrt(np.mean(x*x)))
np.rint(np.pad(x,(0,230400-len(x)))*32767).astype('<i2').tofile('public/sargam.pcm')
