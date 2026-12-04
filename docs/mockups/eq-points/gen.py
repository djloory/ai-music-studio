import math, json
W,H=900,230
FMIN,FMAX=20,20000
def fx(f): return (math.log10(f)-math.log10(FMIN))/(math.log10(FMAX)-math.log10(FMIN))*W
def gy(db): return H/2 - db/15*(H/2-12)
bands=[(30,'hp',0,'#e66'),(60,'ls',3.0,'#f5a623'),(250,'b',-1.5,'#e5c04a'),(900,'b',1.2,'#6fcf7a'),(3200,'b',2.5,'#4fb8e8'),(8000,'b',-2.0,'#7b8cff'),(14000,'hs',3.5,'#c07bff')]
def curve():
    pts=[]
    for i in range(0,W+1,6):
        f=10**(math.log10(FMIN)+i/W*(math.log10(FMAX)-math.log10(FMIN)))
        db=0
        for (bf,t,g,_) in bands:
            x=math.log10(f/bf)
            if t=='b': db+=g*math.exp(-(x*3.2)**2)
            elif t=='ls': db+=g/(1+math.exp(x*6))
            elif t=='hs': db+=g/(1+math.exp(-x*6))
            elif t=='hp': db+= -18/(1+math.exp((x+0.35)*7))*1 if f<bf*1.6 else 0
        pts.append((i,gy(max(-14,min(14,db)))))
    return pts
def grid():
    s=''
    for f,l in [(50,'50'),(100,'100'),(200,'200'),(500,'500'),(1000,'1k'),(2000,'2k'),(5000,'5k'),(10000,'10k')]:
        s+=f'<line x1="{fx(f):.0f}" y1="0" x2="{fx(f):.0f}" y2="{H}" stroke="#2f313a"/><text x="{fx(f)+3:.0f}" y="{H-4}">{l}</text>'
    for d in (-12,-6,0,6,12):
        s+=f'<line x1="0" y1="{gy(d):.0f}" x2="{W}" y2="{gy(d):.0f}" stroke="{"#4a4d58" if d==0 else "#2f313a"}"/><text x="3" y="{gy(d)-3:.0f}">{d:+d}</text>'
    return s
def path(pts): return 'M'+' L'.join(f'{x},{y:.1f}' for x,y in pts)
def pos(i):
    f,t,g,c=bands[i]; X=fx(f); p=curve(); k=min(p,key=lambda q:abs(q[0]-X)); return X,k[1]
def svg(extra_before='',extra_after='',sel=2,ghost=None,spectrum=False,qrings=False):
    p=curve()
    s=f'<svg width="{W}" height="{H}" style="background:#111216;border-radius:8px;display:block">'+grid()
    if spectrum:
        sp=' '.join(f'{x},{H-30-(40*abs(math.sin(x*0.021))+26*abs(math.sin(x*0.07))*(1-x/W*0.6)):.0f}' for x in range(0,W+1,6))
        s+=f'<polygon points="0,{H} {sp} {W},{H}" fill="#3a3d48" opacity=".55"/>'
    s+=extra_before
    s+=f'<path d="{path(p)}" fill="none" stroke="#f5a623" stroke-width="2.4"/>'
    if qrings:
        for i,(f,t,g,c) in enumerate(bands):
            x,y=pos(i); w=70 if t=='b' else 40
            s+=f'<rect x="{x-w/2:.0f}" y="12" width="{w}" height="{H-34}" fill="{c}" opacity="{.16 if i==sel else .06}"/>'
            if i==sel:
                s+=f'<rect x="{x-w/2-3:.0f}" y="{H/2-9}" width="6" height="18" rx="3" fill="{c}"/><rect x="{x+w/2-3:.0f}" y="{H/2-9}" width="6" height="18" rx="3" fill="{c}"/>'
    for i,(f,t,g,c) in enumerate(bands):
        x,y=pos(i)
        r=8 if i==sel else 6
        s+=f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r+5 if i==sel else 0}" fill="{c}" opacity=".25"/><circle cx="{x:.0f}" cy="{y:.0f}" r="{r}" fill="{c}" stroke="#111216" stroke-width="2"/>'
        if spectrum or qrings: s+=f'<text x="{x-3:.0f}" y="{y+3.5:.0f}" style="fill:#111216;font-weight:700">{i+1}</text>' if r>=6 and False else ''
    if ghost:
        gx=ghost; i=int(gx/6)*6
        gyv=[yy for xx,yy in p if xx==i][0]
        s+=f'<line x1="{gx}" y1="0" x2="{gx}" y2="{H}" stroke="#f5a623" stroke-dasharray="3 4" opacity=".6"/><circle cx="{gx}" cy="{gyv:.0f}" r="7" fill="none" stroke="#f5a623" stroke-width="2"/><text x="{gx-4}" y="{gyv+3.5:.0f}" style="fill:#f5a623;font-size:12px;font-weight:700">+</text>'
    s+=extra_after+'</svg>'
    return s
def page(n,title,sub,body):
    open(f'v{n}.html','w').write(f'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="common.css"><h1>{title}</h1><div class="sub">{sub}</div>{body}')
def head(): return '<div class="head">▾ Equalizer (7 bands)<span style="flex:1"></span><span class="btn on">⏻</span><span class="btn">↑</span><span class="btn">↓</span><span class="btn">↺</span><span class="btn">×</span></div>'
x,y=pos(2)
# 1 points only
page(1,'1 · Only the curve','Click the line for a new point, drag it, mouse wheel = width (Q), double click = delete. No knobs at all.',
 '<div class="panel">'+head()+'<div style="position:relative">'+svg(sel=2)+f'<div class="chip" style="left:{x+14:.0f}px;top:{y-34:.0f}px">250 Hz · −1.5 dB · Q 1.2</div></div><div class="hint">Click on the line: new point · drag: frequency and gain · wheel: width · double click: remove · right click: type (bell, shelf, cut)</div></div>')
# 2 points + strip
tiles=''.join(f'<div class="tile{" sel" if i==2 else ""}"><b style="color:{c}">● {i+1} · {"Cut" if t=="hp" else "Low shelf" if t=="ls" else "High shelf" if t=="hs" else "Bell"}</b><div>{f:,} Hz</div><div>{g:+.1f} dB · Q 1.0</div></div>' for i,(f,t,g,c) in enumerate(bands))
page(2,'2 · Curve and a band strip','Points on the curve; below it one small tile per band with the exact numbers (click a number to type it).',
 '<div class="panel">'+head()+svg(sel=2)+f'<div style="display:flex;gap:6px;margin-top:10px;flex-wrap:nowrap;overflow:hidden">{tiles}</div></div>')
# 3 side panel
fields='<div class="field"><span>Type</span><span>Bell ▾</span></div><div class="field"><span>Frequency</span><span>250 Hz</span></div><div class="field"><span>Gain</span><span>−1.5 dB</span></div><div class="field"><span>Width (Q)</span><span>1.2</span></div><div style="display:flex;gap:6px"><span class="btn on">on</span><span class="btn">solo</span><span class="btn">delete</span></div>'
sv=svg(sel=2).replace(f'width="{W}"','width="690"').replace(f'<svg ','<svg viewBox="0 0 900 230" ')
page(3,'3 · Curve with a panel for the selected point','Only the selected point shows its values in a small panel at the right (type, Hz, dB, Q): precise typing without a row of knobs.',
 '<div class="panel">'+head()+f'<div style="display:flex;gap:12px"><div style="flex:1">{sv}</div><div style="width:200px"><div style="color:#e5c04a;font-weight:700;margin-bottom:8px">● Point 3</div>{fields}</div></div></div>')
# 4 q rings
tb='<div class="btn">Bell</div> <div class="btn">Low shelf</div> <div class="btn">High shelf</div> <div class="btn">Cut</div>'
page(4,'4 · Width shown on the curve','Every point shows its width as a soft band; drag the two small handles at the sides to change Q. A small type bar sits above the selected point.',
 '<div class="panel">'+head()+'<div style="position:relative">'+svg(sel=2,qrings=True)+f'<div style="position:absolute;left:{x-95:.0f}px;top:-4px;display:flex;gap:4px;background:#111216;border:1px solid #3a3c44;border-radius:8px;padding:3px">{tb}</div></div><div class="hint">Drag the point: frequency and gain · drag the side handles: width · click the line: new point</div></div>')
# 5 spectrum + ghost
page(5,'5 · Spectrum behind the curve, ghost point on the line','The live spectrum is drawn behind the curve; the mouse shows a ghost point on the line where a click would add a point. Tools top right.',
 '<div class="panel"><div class="head">▾ Equalizer (7 bands)<span style="flex:1"></span><span class="btn">＋ add</span><span class="btn">Flat</span><span class="btn">Spectrum ✓</span><span class="btn on">⏻</span><span class="btn">↺</span><span class="btn">×</span></div><div style="position:relative">'+svg(sel=2,ghost=520,spectrum=True)+'<div class="chip" style="left:536px;top:30px;border-color:#555;color:#aaa">520 Hz · −0.4 dB — click to add a point</div></div><div class="hint">Gray = what you hear now (spectrum) · orange = the curve you draw</div></div>')
