"""Render the original score, water textures and UI cues. Requires numpy."""
from pathlib import Path
import wave
import numpy as np
root = Path(__file__).resolve().parents[1] / 'assets/audio'
rate = 22050
rng = np.random.default_rng(84)

def time(sec):
    return np.arange(int(rate * sec)) / rate

def export(name, data, peak):
    data *= peak / max(abs(data).max(), .01)
    with wave.open(str(root / (name + '.wav')), 'wb') as wav:
        wav.setparams((1, 2, rate, 0, 'NONE', 'NONE'))
        wav.writeframes((data * 32767).astype('<i2').tobytes())

def chime(t, freq, decay):
    return sum(gain * np.sin(2*np.pi*freq*ratio*t) * np.exp(-t*decay*ratio)
               for ratio, gain in [(1,1),(2.002,.29),(3.009,.11),(4.025,.05)]) * (1-np.exp(-80*t))

song = time(48)*0
t = time(6)
def note(at, midi, level):
    idx = (int(at*rate)+np.arange(len(t))) % len(song)
    song[idx] += level * chime(t, 440*2**((midi-69)/12), 1.3)
chords = [(38,45,54,61),(35,42,50,57),(31,38,47,54),(33,40,50,52),
          (38,45,54,61),(30,37,45,52),(31,38,47,54),(33,40,49,55)]
for bar,(bass,fifth,third,high) in enumerate(chords*2):
    for j,pitch in enumerate([bass,fifth,third,high,third,fifth]):
        note(3*bar+j*.5 + rng.uniform(.01,.035), pitch, [.5,.21,.3,.19,.15,.12][j])
melody = [[69,74,78],[76,74,None],[71,69,66],[64,None,None],
          [66,69,73],[74,73,69],[71,None,69],[64,None,None],
          [78,76,74],[73,69,None],[67,71,74],[76,None,73],
          [74,69,66],[69,73,76],[74,71,67],[69,None,None]]
for bar,notes in enumerate(melody):
    for beat,pitch in zip([0,.99,1.5],notes):
        if pitch: note(3*bar+beat,pitch,.32)
song += np.roll(song, 6503)*.1 + np.roll(song, 4331)*.07
export('bgm_guild',song,.42)
def noise(t,width):
    return np.convolve(rng.normal(size=len(t)),np.ones(width)/np.sqrt(width),mode='same')
t=time(16)
for name,w in [('canal',42),('waves',21),('rain',6)]:
    water = noise(t,w)+.7*noise(t,w*6)
    water *= .57+.25*np.sin(t*np.pi/4)+.14*np.sin(t*np.pi*5/8)
    if name=='canal':
        for i in range(110):
            pos = rng.integers(len(t)-3500)
            u = time(.15)
            water[pos:pos+len(u)] += chime(u,rng.uniform(280,1100)*(1+.7*u),35)*1.3
    export('amb_'+name,water,.26)
t=time(.28)
export('se_page', noise(t,5)*np.sin(np.pi*t/.28)**2*(1+.6*np.sin(t*37)),.18)
t=time(.7)
export('se_quill',np.diff(noise(t,4),prepend=0)*np.sin(18*t)**4,.17)
t=time(1.5)
export('se_door',chime(t,988,4)+.4*chime(t,1478,5)+2*chime(t,92,32),.25)
export('se_tea',noise(t,17)*np.sin(t*np.pi/1.5)**3+.8*chime(t,1190,9),.22)
