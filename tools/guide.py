"""Build the acoustic guide from credited HQ previews. Run from site/ with a source directory."""
import hashlib
from pathlib import Path
import subprocess
import sys

import numpy as np
import parselmouth
from scipy.ndimage import gaussian_filter1d
from scipy.signal import butter, fftconvolve, sosfiltfilt

sr = 16000
folder = Path(sys.argv[1])
sources = {
    412456: 'bd3ce3709c1315e12caf58a997c341d9a54d439d1b682654a7a0595edeeb6dd1',
    223580: 'f6d040834b06bdbf3bc3106d65c4235f7700d362be70cbec3302a932128c23e8',
    153263: '7aaa5121283fe3230a47294e06388ef26a81b12fba2c9998e093aea474f97bac',
    155272: '1e95b00e3f76ea2632367c40ef15a856ce360b0ed6556b6ce4d4002cf6fdacef',
}

def read(number):
    path = folder / f'fs{number}.mp3'
    if hashlib.sha256(path.read_bytes()).hexdigest() != sources[number]:
        raise ValueError(f'Unexpected preview for {number}')
    data = subprocess.check_output(['ffmpeg','-v','error','-xerror','-i',str(path),
        '-ac','1','-ar',str(sr),'-f','f32le','pipe:1'])
    return np.frombuffer(data,'<f4').astype(float)

def level(x):
    return x / np.sqrt(np.mean(x*x))

def smooth(t):
    return .5 - .5*np.cos(np.pi*np.clip(t,0,1))

def strings(number,f0,start,drone=False):
    # Preserve the original ringing, beating and timing within each partial.
    # Suppress the other strings so the foreground only sounds the target.
    x = read(number)[round(start*sr):round((start+15)*sr)]
    assert len(x) == 15*sr
    freq = np.fft.rfftfreq(len(x),1/sr)
    harmonic = np.round(freq/f0)
    width = np.minimum(9 + 1.3*harmonic, f0*.18)
    mask = np.exp(-.5*((freq-harmonic*f0)/width)**4)
    mask[harmonic==0] = 0
    if drone:
        mask = smooth((freq-38)/32)
    else:
        mask *= 1 + .62*np.exp(-.5*((harmonic-1)/1.2)**2)
    # Cut piercing upper partials and leave headroom for upward transposition.
    mask *= 1/np.sqrt(1+(freq/(3100 if drone else 1420))**2.6) * smooth((5300-freq)/1600)
    x = level(np.fft.irfft(np.fft.rfft(x)*mask))
    # Gentle levelling leaves the actual plucks and decays intact.
    env = np.sqrt(gaussian_filter1d(np.mean(x.reshape(-1,160)**2,axis=1),8))
    x /= np.interp(np.arange(len(x)),np.arange(len(env))*160+80,env+.13)**.57
    return level(x)

def clip(source,start,end):
    return source[round(start*sr):round(end*sr)]

def syllable(x,f0):
    # Correct the centre of the voiced section without repeating a single cycle.
    # Follow the detected pitch locally. Retain consonants and a small natural inflection.
    x = sosfiltfilt(butter(3,[100,5500],fs=sr,btype='band',output='sos'),x)
    pitch = parselmouth.Sound(x,sr).to_pitch(.005,.77*f0,1.28*f0)
    f = pitch.selected_array['frequency']
    ok = (f>.84*f0)&(f<1.16*f0)
    if not ok.any():
        raise ValueError(f'No pitch at {f0}')
    ratio = np.interp(np.arange(len(x))/sr,pitch.xs()[ok],f[ok]/f0)
    phase = np.cumsum(1+.91*(ratio-1))
    y = np.interp(np.arange(int(phase[-1])),phase,x)[:11200]
    t = np.arange(len(y))/sr
    y = level(y)*smooth(t/.012)*smooth((len(y)/sr-t)/.105)
    # A short, diffuse room tail softens the handoff to the string.
    y = np.pad(y,(0,11200-len(y)))
    time = np.arange(4800)/sr
    tail = np.random.default_rng(14).standard_normal(len(time))
    tail *= smooth((time-.012)/.018)*np.exp(-time/.066)
    wet = fftconvolve(y,tail/np.linalg.norm(tail))[:len(y)]
    return y+.14*wet*smooth((.7-np.arange(len(y))/sr)/.035)

def join(a,b):
    # Short equal-power crossfade for Ri → Re.
    n = 360
    w = np.linspace(0,np.pi/2,n)
    a,b = level(a),level(b)
    return np.r_[a[:-n],a[-n:]*np.cos(w)+b[:n]*np.sin(w),b[n:]]

a,b = read(412456),read(223580)
notes = [
    (clip(a,.926,1.515),154),
    (join(clip(b,137.013,137.101),clip(b,9.398,9.760)),168),
    (clip(a,1.537,2.065),193),
    (clip(a,2.113,2.664),205),
    (clip(a,2.773,3.443),230),
    (clip(b,136.029,136.286),254),
    (clip(a,3.481,4.158),285),
    (clip(a,4.206,4.949),309),
    (clip(b,137.014,137.256),165),
]
bank = np.concatenate([syllable(*item) for item in notes]+[
    strings(153263,138.75,1.13),strings(155272,235.75,1.75),
    strings(153263,138.75,3.70,True),strings(155272,235.75,.25,True)])
assert np.abs(bank).max()<8
np.rint(bank*4095).astype('<i2').tofile('public/guide.pcm')
