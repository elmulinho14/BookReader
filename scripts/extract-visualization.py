"""Reads the exercises of "Chess Visualization Course 1" out of the PDF and checks each against the answer key.

uv run --with pymupdf --with chess python scripts/extract-visualization.py BOOK.pdf OUT.json

Diagrams are text in a chess font, so nothing is guessed from pictures. For every exercise the output holds the starting
position, the moves, the book's own text, and `verified`: whether the moves lead to the diagram in the answer key.
"""
import json, re, sys
import chess, pymupdf

d = pymupdf.open(sys.argv[1])
M=dict(zip('ojntwl','pnbrqk'));M.update(dict(zip('phbrqk','PNBRQK')))
def diagrams(pg):
  C=[(c['origin'][0],c['origin'][1],ord(c['c'])&0xff,s['size']) for b in pg.get_text('rawdict')['blocks'] for l in b.get('lines',[]) for s in l['spans'] if 'EMBED' in s['font'] for c in s['chars']]
  out=[]
  for x0,y0,c0,z in C:
    if c0!=0x31: continue
    fen=[]
    for k in range(8):
      y=y0+z*(k+1); line=''
      for i in range(8):
        x=x0+z*(i+1)
        q=min((g for g in C if g[3]==z),key=lambda g:abs(g[0]-x)+abs(g[1]-y))
        assert abs(q[0]-x)+abs(q[1]-y)<z*.35,(pg.number+1,k,i,q,x,y)
        ch=chr(q[2])
        if ch.isalpha():
          if ch.isupper()!=((k+i)%2==1): print('square colour',pg.number+1,k,i)
          line+=M[ch.lower()]
        else: line+='1'
      fen.append(line)
    out.append((round(y0+z),round(x0),re.sub('1+',lambda m:str(len(m.group())),'/'.join(fen))))
  return out
def text(pg):
  # columns -> text without superscripts, with footnote text apart
  L=[]
  for b in pg.get_text('dict')['blocks']:
    for l in b.get('lines',[]):
      t=''.join((' ' if (s['size']<8 and re.fullmatch(r'\s*\d+\s*',s['text']) and True) else s['text']) for s in l['spans'] if 'EMBED' not in s['font'])
      mx=max([s['size'] for s in l['spans']]); L.append((l['bbox'],mx,t))
  return L
ex={}
for p in range(15,256):
  D=diagrams(d[p])
  if not D: continue
  T=text(d[p])
  for (y,x,f) in D:
    nxt=[yy for yy,xx,_ in D if yy>y+20]; end=min(nxt)-25 if nxt else 9999
    left=x<200
    seg=[t for t in T if t[0][1]>y+100 and t[0][1]<end and (t[0][0]<245)==left]
    seg.sort(key=lambda t:(round(t[0][1]),t[0][0]))
    body='\n'.join(t[2].strip() for t in seg)
    m=re.search(r'(?m)^(\d+)\.\s',body)
    P=[(s['bbox'],s['text']) for b in d[p].get_text('dict')['blocks'] for l in b.get('lines',[]) for s in l['spans'] if 'ply' in s['text'] and 'EMBED' not in s['font']]
    ply=[t for bb,t in P if abs(bb[1]-y)<35 and x+140<bb[0]<x+235]
    _=[t[2] for t in T if 'ply' in t[2] and abs((t[0][1]+t[0][3])/2-y)<30 and x<t[0][0]<x+235]
    ex[int(m.group(1))]=dict(fen=f,body=body[m.start():],ply=ply,page=p+1)
print(len(ex), [i for i in range(1,801) if i not in ex][:20])
# chapters
starts=[(t[2]-1,int(re.search(r'Chapter (\d+)',t[1]).group(1))) for t in d.get_toc() if t[1].startswith('Chapter')]
def chap(p): return [c for s,c in starts if s<=p-1][-1]
SAN=re.compile(r'(?:O-O-O|O-O|0-0-0|0-0|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=?[QRBN])?)[+#]?')
ans=[]
for p in range(256,322):
  ans.append(diagrams(d[p]))
# answers in 3 columns: order by column then y
A=[]
for D in ans:
  A+= [f for y,x,f in sorted(D,key=lambda t:(round(t[1]/130),t[0]))]
print('answer diagrams',len(A))
ok=0;bad=[];okf=0;badf=[];plybad=[]
for n in range(1,801):
  if n not in ex: continue
  e=ex[n]; b0=e['body'].split('\n \n')[0]
  t=re.sub(r'-\n','',e['body']) if 0 else e['body']
  t=re.sub(r'(?<=[a-z])-\n(?=[a-z])','',t).replace('\n',' ')
  q=re.search(r'moves?\s+(\d+)\s*(?:\.\.\.|…)?',t)
  side='b' if chap(e['page']) in (11,24) else 'w'
  bd=chess.Board(e['fen']+f' {side} KQkq - 0 1'); bd.castling_rights=bd.clean_castling_rights()
  ms=[]
  if q:
    for w in t[q.start(1):].replace('…','...').split():
      w0=re.sub(r'^\d+\.*','',w); 
      if re.fullmatch(r'\d+\.*',w): continue
      m=SAN.match(w0)
      if not m: break
      try: mv=bd.push_san(m.group(0).replace('0','O') if m.group(0)[0]=='0' else m.group(0))
      except Exception as x: ms.append('!'+w); break
      ms.append(m.group(0))
      if re.search(r'[.?,;:]$',w): break
  pl=int(re.search(r'\d+',e['ply'][0]).group()) if e['ply'] else None
  good=ms and not ms[-1].startswith('!') and len(ms)==pl
  if good: ok+=1
  else: bad.append((n,pl,len(ms),ms[-1:] ,t[:170]))
  e.update(moves=ms, side=side, n=pl, verified=bool(ms) and not ms[-1].startswith('!') and A[n-1] == bd.board_fen())
  if good and len(A)==800:
    if A[n-1]==bd.board_fen(): okf+=1
    else: badf.append(n)
print('moves ok',ok,'final diagram ok',okf,'final bad',badf[:40],len(badf))
for b in bad[:25]: print(b)
print(len(bad))
json.dump(ex, open(sys.argv[2], 'w'), indent=1)
