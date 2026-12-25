# An original, quiet backing track plus tap and key sounds, timed to the Reel. No samples.
import numpy as np, wave
SR=44100; D=22.0; N=int(SR*D); L=np.zeros(N); R=np.zeros(N); rng=np.random.default_rng(7)
def add(sig,t,g=1.0,pan=0.0):
    i=int(t*SR); 
    if i>=N: return
    s=sig[:N-i]; L[i:i+len(s)]+=s*g*np.cos((pan+1)*np.pi/4); R[i:i+len(s)]+=s*g*np.sin((pan+1)*np.pi/4)
def f(m): return 440*2**((m-69)/12)
def lp(x,fc):  # one-pole, run twice
    a=1-np.exp(-2*np.pi*fc/SR)
    for _ in range(2):
        y=np.empty_like(x); acc=0.0
        for k in range(len(x)):
            acc+=a*(x[k]-acc); y[k]=acc
        x=y
    return x
def pluck(m,dur=1.1):
    t=np.arange(int(SR*dur))/SR; s=np.zeros_like(t)
    for h,a in ((1,1),(2,.45),(3,.22),(4,.10),(5,.05)): s+=a*np.sin(2*np.pi*f(m)*h*t+.3*h)*np.exp(-t*(3.2+2.6*h))
    return s*np.minimum(1,t/.004)
def pad(ms,dur):
    t=np.arange(int(SR*dur))/SR; s=np.zeros_like(t)
    for m in ms:
        for d in (-.06,.06): s+=np.sin(2*np.pi*f(m+d)*t)+.25*np.sin(4*np.pi*f(m+d)*t)
    e=np.minimum(1,t/.5)*np.minimum(1,(dur-t)/.5); return s*e/len(ms)/2
def kick():
    t=np.arange(int(SR*.28))/SR; ph=2*np.pi*(46*t+ (110/38)*(1-np.exp(-38*t))); return np.sin(ph)*np.exp(-t*13)*np.minimum(1,t/.002)
def hat():
    n=rng.standard_normal(int(SR*.05)); n=np.diff(np.diff(n,prepend=0),prepend=0); return n*np.exp(-np.arange(len(n))/SR*120)/4
chords=[(57,[64,67,71,72]),(53,[64,67,69,72]),(48,[64,67,71,74]),(55,[62,67,71,74])]   # Am9 Fmaj9 Cmaj9 G
arp=[0,2,1,3,2,1,3,2]
duck=np.ones(N)
k=kick()
for b in range(int(D/.5)):          # 120 bpm: a kick every beat from the first tap to the end card
    t=b*.5
    if 2.5<=t<18.5 or t in(0,):
        add(k,t,.30); i=int(t*SR); m=np.arange(min(int(.32*SR),N-i))/SR; duck[i:i+len(m)]=np.minimum(duck[i:i+len(m)],.42+.58*np.minimum(1,m/.30))
KL,KR=L.copy(),R.copy(); L[:]=0; R[:]=0
for c in range(11):                  # one chord every two seconds
    t0=c*2.0; root,ch=chords[c%4]
    if t0>=D: break
    dur=min(2.4,D-t0); add(pad([n-12 for n in ch],dur),t0,.20)
    tt=np.arange(int(SR*min(2.05,D-t0)))/SR; add((np.sin(2*np.pi*f(root-12)*tt)+.18*np.sin(4*np.pi*f(root-12)*tt))*np.minimum(1,tt/.02)*np.minimum(1,(tt[-1]-tt)/.08+1e-6),t0,.085 if t0>=2 else .05)
    for s in range(8):
        ts=t0+s*.25
        if ts<18.5 or s%2==0:
            p=pluck(ch[arp[s]]+12); g=.17 if ts>=2.5 else .12
            add(p,ts,g,.35*(-1)**s); add(p,ts+.375,g*.34,-.5*(-1)**s); add(p,ts+.75,g*.13,.5*(-1)**s)
L*=duck; R*=duck; L+=KL; R+=KR
for b in range(int(D/.5)):
    t=b*.5+.25
    if 7<=t<18.5: add(hat(),t,.05,.2)
def key():
    t=np.arange(int(SR*.05))/SR; n=rng.standard_normal(len(t)); n=np.convolve(n,np.ones(6)/6,'same')
    return n*np.exp(-t*190)*.8+np.sin(2*np.pi*rng.uniform(170,210)*t)*np.exp(-t*95)*.7
def tap():
    t=np.arange(int(SR*.09))/SR; return np.sin(2*np.pi*(520*t+2600*t*t))*np.exp(-t*48)*np.minimum(1,t/.002)
for t in (3.6,3.75,3.9,4.9,5.05,5.2,5.35,6.2,6.35,6.5,7.0): add(key(),t,.30,rng.uniform(-.15,.15))
for t in (3.2,4.5,5.8,11.7,15.0): add(tap(),t,.24)
def chime(ms,dur=1.5):
    t=np.arange(int(SR*dur))/SR; s=np.zeros_like(t)
    for i,m in enumerate(ms):
        tt=np.maximum(0,t-i*.075); s+=(np.sin(2*np.pi*f(m)*tt)+.28*np.sin(2*np.pi*f(m)*2.0*tt)*np.exp(-tt*5))*np.exp(-tt*3.6)*np.minimum(1,tt/.004)
    return s
add(chime([76,79,84]),7.02,.17); add(chime([79,84],1.0),11.98,.11); add(chime([79,84],1.0),15.28,.11); add(chime([72,76,79,84],2.2),18.5,.13)
env=np.ones(N); fo=int(1.3*SR); env[-fo:]=np.linspace(1,0,fo)**1.4
X=np.stack([L*env,R*env]); X=np.tanh(X*1.15)/1.15; X*= .82/np.abs(X).max()
w=wave.open("sound.wav","wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((X.T*32767).astype("<i2").tobytes()); w.close()
print("peak",np.abs(X).max().round(3),"rms by second",[round(float(np.sqrt((X[:,int(s*SR):int((s+1)*SR)]**2).mean())),3) for s in range(int(D))])
