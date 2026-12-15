"""Build the small vocal instrument from two credited Freesound recordings. See public/credits.html."""
from pathlib import Path
import numpy as np
import subprocess,hashlib,sys
from scipy.signal import butter,sosfiltfilt
folder=Path(sys.argv[1])
def decode(name,expected):
    path=folder/f'fs{name}.mp3'
    assert hashlib.sha256(path.read_bytes()).hexdigest()==expected
    pcm=subprocess.check_output(['ffmpeg','-v','error','-xerror','-i',str(path),'-ac','1','-ar','16000','-f','f32le','pipe:1'])
    return sosfiltfilt(butter(2,95,'highpass',fs=16000,output='sos'),np.frombuffer(pcm,'<f4'))
a=decode(412456,'bd3ce3709c1315e12caf58a997c341d9a54d439d1b682654a7a0595edeeb6dd1')
b=decode(223580,'f6d040834b06bdbf3bc3106d65c4235f7700d362be70cbec3302a932128c23e8')
# attack onset, steady region, nominal pitch. Re uses the Ri attack and an e vowel.
voices=[
 (a,.923,a,1.052,1.422,154),
 (b,137.013,b,9.446,9.642,171),
 (a,1.51,a,1.657,2.017,192),
 (a,2.092,a,2.295,2.585,205),
 (a,2.77,a,2.862,3.301,230),
 (b,136.0,b,136.076,136.253,254),
 (a,3.44,a,3.724,4.014,287),
 (a,4.183,a,4.482,5.993,309),
 (b,137.013,b,137.072,137.224,165)]
def unit(x):
    return x/np.sqrt(np.mean(x*x)+1e-10)
def extract(x,t,f):
    # Fit a local period, average neighbouring cycles and align phases before interpolation.
    i=round(t*16000)
    period=16000/f
    lengths=period*np.linspace(.925,1.075,81)
    j=i+np.arange(-130,130)
    shifted=np.interp(j[None,:]+lengths[:,None],np.arange(i-200,i+290),x[i-200:i+290])
    lag=lengths[np.argmin(np.square(shifted-x[j]).sum(axis=1))]
    ph=np.arange(128)/128
    q=i+lag*(np.arange(-3,4)[:,None]+ph[None,:])
    waves=np.interp(q,np.arange(i-540,i+540),x[i-540:i+540])
    z=np.average(waves,axis=0,weights=np.hanning(9)[1:-1])
    # Limit the highest partials for transposition.
    spec=np.fft.rfft(z)
    spec[0]=0
    spec[round(6400/f):]=0
    return unit(np.fft.irfft(spec))
def make(x,start,y,l,h,f):
    head=x[round(start*16000):round(start*16000)+6200]
    rms=max(np.std(head[:3400]),.6*np.std(y[round(l*16000):round(h*16000)]))
    frames=[]
    for t in np.linspace(l,h,32):
        w=extract(y,t,f)
        if frames:
            sim=np.fft.ifft(np.fft.fft(frames[-1])*np.conj(np.fft.fft(w))).real
            w=np.roll(w,int(np.argmax(sim)))
        frames.append(w)
    return np.r_[head/rms,np.ravel(frames)]
bank=np.concatenate([make(*row) for row in voices])
np.rint(np.clip(bank*.17,-.99,.99)*32767).astype('<i2').tofile('public/voice.pcm')
