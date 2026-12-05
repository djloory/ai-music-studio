import random
random.seed(4)
def wave(cls='',n=70):
    return f'<div class="wave {cls}">'+''.join(f'<i style="height:{random.randint(8,40)}px"></i>' for _ in range(n))+'</div>'
def page(title,sub,body,mode='Remix'):
    tabs=''.join(f'<span class="t{" on" if m==mode else ""}">{m}</span>' for m in ['Simple','Studio','⟳ Loops','⇄ Remix'])
    return f'<!doctype html><meta charset=utf-8><link rel=stylesheet href=common.css><h1>{title}</h1><div class=sub>{sub}</div><div class=panel><div class=tabs>{tabs}</div>{body}</div>'
def fix(s): return s.replace('class="t on"','class="t on"')
tabs_fix=lambda s:s
src=lambda lab,name,cls='':f'<div class="card"><div class="lbl">{lab}</div><div style="margin-bottom:6px"><b>{name}</b> <span class="small">· 3:12 · 124 BPM · A minor</span></div>{wave(cls)}</div>'
style='<div class="chips"><span class="on">House</span><span>Synthwave</span><span>Lo-fi</span><span>Metal</span><span>Orchestral</span><span>Reggae</span><span>Jazz</span><span>Techno</span></div>'
prompt='<div class="field" style="min-height:44px;align-items:flex-start"><span>Style / prompt</span><span style="color:#aeb1bb">dark techno, 130 bpm, rolling bass, same melody</span></div>'
def slider(l,v,txt): return f'<div class="lbl">{l}</div><div class="slider"><b style="width:{v}%"></b><u style="left:{v}%"></u></div><div class="small">{txt}</div>'

# 1: three big mode cards on top
b1=f'''<div class=row style="margin-bottom:12px">
<div class="card sel grow"><h3>🎛 Make me a remix</h3><p>One song in, another version out: same melody, new arrangement and style.</p></div>
<div class="card grow"><h3>⇄ Mashup</h3><p>Two songs in: the voice of one over the music of the other, tempo and key matched.</p></div>
<div class="card grow"><h3>🎹 Exact notes</h3><p>Same notes (via MIDI), played by new instruments. You can edit every note afterwards.</p></div></div>
<div class=row><div class="col grow">{src('Song','Midnight Drive (Library)')}{prompt}</div>
<div class="col" style="width:300px">{slider('How close to the original',65,'Close  ←  65 %  →  Free')}{style}<div class=go style="margin-top:8px">Make remix</div></div></div>'''
# 2: segmented toggle + two slots
b2=f'''<div class=row style="margin-bottom:10px"><span class="chips"><span class="on">Remix (1 song)</span><span>Mashup (2 songs)</span></span><span class="small" style="margin-left:auto">Method:</span><span class="chips"><span class="on">AI, close to the original</span><span>Exact notes (MIDI)</span></span></div>
<div class=row><div class="col grow">{src('Song A  ·  voice','Midnight Drive','a')}{src('Song B  ·  music','Dance Floor Fire','b')}
<div class=card><div class=lbl>Match</div><div class=small>Tempo 124 → 128 BPM (+3 %) · Key A minor → C minor (+3 semitones) · Beat 1 aligned</div></div></div>
<div class="col" style="width:300px">{prompt}{slider('How close to the original',65,'Close  ←  65 %  →  Free')}<div class=go>Make mashup</div></div></div>'''
# 3: wizard
b3=f'''<div class=col style="gap:14px">
<div class=step><div class=num>1</div><div class=grow><div style="margin-bottom:6px"><b>What do you want?</b></div><div class=chips><span class="on">A remix of one song</span><span>A mashup of two songs</span></div></div></div>
<div class=step><div class=num>2</div><div class=grow><div style="margin-bottom:6px"><b>Choose the song</b> <span class=small>(Library, file or drag &amp; drop)</span></div>{src('Song','Midnight Drive')}</div></div>
<div class=step><div class=num>3</div><div class=grow><div style="margin-bottom:6px"><b>Which style?</b></div>{style}<div style="height:6px"></div>{prompt}</div></div>
<div class=step><div class=num>4</div><div class=grow><div class=go style="width:200px">Make remix</div><div class=small style="margin-top:6px">About 3 minutes on this PC (graphics card).</div></div></div></div>'''
# 4: lanes
lane=lambda l,c,cls:f'<div class=row style="align-items:center"><div style="width:120px"><b>{l}</b><div class=small>{c}</div></div><div class=grow>{wave(cls,90)}</div></div>'
b4=f'''<div class=row style="margin-bottom:10px"><span class="chips"><span>Remix (1 song)</span><span class="on">Mashup (2 songs)</span></span></div>
<div class=col>{lane('Song A','Voice · Midnight Drive','a')}{lane('Song B','Music · Dance Floor Fire','b')}{lane('Result','after matching','')}
<div class=row><div class="card grow"><div class=lbl>Tempo</div><b>124 → 128 BPM</b><div class=small>stretch +3 %</div></div><div class="card grow"><div class=lbl>Key</div><b>A minor → C minor</b><div class=small>shift +3 semitones</div></div><div class="card grow"><div class=lbl>Beat 1</div><b>aligned</b><div class=small>offset 0.12 s</div></div><div class="card grow"><div class=lbl>Hear it</div><b>▶ Preview 20 s</b><div class=small>before the full run</div></div></div>
<div class=row><div class=go>Make mashup</div><div class=small style="align-self:center">Then: open in Studio or Mastering</div></div></div>'''
# 5: compact recipe + results
res=lambda t,s:f'<div class=res><span>▶</span><div class=grow><b>{t}</b><div class=small>{s}</div></div><span class=pill>Studio</span><span class=pill>Mastering</span><span class=pill>Library</span></div>'
b5=f'''<div class=row><div class="col" style="width:420px"><div class=lbl>Song(s)</div>{src('Song 1','Midnight Drive')}<div class="slot">＋ Add a second song for a mashup <span class=small>(optional)</span></div>{prompt}{style}{slider('How close to the original',65,'Close  ←  65 %  →  Free')}<div class=chips><span class="on">AI cover</span><span>Exact notes (MIDI)</span></div><div class=go>Make remix</div></div>
<div class="col grow"><div class=lbl>Results</div>{res('Midnight Drive · dark techno','65 % · 3:12 · just now')}{res('Midnight Drive · lo-fi','40 % · 3:12 · 10 min ago')}{res('Mashup · Drive × Fire','128 BPM, C minor · 2 days ago')}</div></div>'''
opts=[('Option 1: three big mode cards','Pick the kind of remix first, then the settings underneath.',b1),
('Option 2: one switch for Remix / Mashup','Same page for both: a toggle on top, the second song slot appears for a mashup.',b2),
('Option 3: step by step','A guided list of steps 1 to 4, for people who do not know the options.',b3),
('Option 4: lanes and match info','Mashup as lanes with tempo, key and beat-1 match shown, plus a short preview.',b4),
('Option 5: recipe form and result list','Everything on the left, the finished remixes with their buttons on the right.',b5)]
for i,(t,s,b) in enumerate(opts,1):
    h=page(t,s,b).replace('<span class="t on">','<span class="t">').replace('<span class="t">⇄ Remix','<span class="t on">⇄ Remix')
    open(f'v{i}.html','w').write(h)
