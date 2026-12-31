"""Compares every transcribed square with the diagrams printed in the book.

uv run --with pymupdf --with opencv-python-headless --with numpy --with pyyaml \
  python scripts/check-diagrams.py BOOK.pdf content/<book>/chapter-NN.yaml 9:L1,L2 10:L3,L4,L5 14:E1,E2,...

Each PAGE:IDS argument names a PDF page (from 1) and its diagrams, top to bottom, left column first.
L3 is the third lesson position in the file, E3 the third exercise.
Pieces are recognised from the other boards in the chapter, so pass all its pages at once.
"""
import sys
import cv2, numpy as np, pymupdf, yaml

pdf, chapter_file, *specs = sys.argv[1:]
doc = pymupdf.open(pdf)
ch = yaml.safe_load(open(chapter_file))

def find_boards(gray, dilate):
    ink = (gray < 140).astype('uint8') * 255
    if dilate: ink = cv2.dilate(ink, np.ones((3, 3)))
    found = []
    for c in cv2.findContours(ink, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)[0]:
        x, y, w, h = cv2.boundingRect(c)
        if 560 < w < 590 and abs(w - h) < 6 and y > 300 and not any(abs(x-o[0]) < 25 and abs(y-o[1]) < 25 for o in found):
            found.append((x, y, w, h))
    return sorted(found, key=lambda b: (b[0] // 300, b[1]))

sq = []
for spec in specs:
    page, ids = spec.split(':'); ids = ids.split(',')
    pix = doc[int(page) - 1].get_pixmap(dpi=300, colorspace=pymupdf.csGRAY, alpha=False)
    gray = np.frombuffer(pix.samples, 'uint8').reshape(pix.height, pix.stride)[:, :pix.width]
    # Dilation closes gaps in a frame, but on shaded pages it glues the frame to its surroundings.
    boards = next((b for b in (find_boards(gray, d) for d in (True, False)) if len(b) == len(ids)), None)
    if boards is None: sys.exit(f'page {page}: expected {len(ids)} diagrams, found {find_boards(gray, True)}')
    for (x, y, w, h), id_ in zip(boards, ids):
        fen = ch['lesson' if id_[0] == 'L' else 'exercises'][int(id_[1:]) - 1]['fen']
        im = cv2.resize(gray[y:y+h, x:x+w], (512, 512), interpolation=cv2.INTER_AREA)
        for r, row in enumerate(fen.split()[0].split('/')):
            for f, label in enumerate(''.join('.' * int(c) if c.isdigit() else c for c in row)):
                a = cv2.GaussianBlur(im[r*64:r*64+64, f*64:f*64+64], (0, 0), 2.5).astype(float)
                sq.append((id_, 'abcdefgh'[f] + str(8 - r), label, (r + f) % 2, a))

def norm(t):
    t=t[5:59,5:59].ravel(); t=t-t.mean(); return t/(np.linalg.norm(t)+30)
def shifts(a): return np.array([norm(np.roll(a,(dy,dx),(0,1))) for dy in(-3,0,3) for dx in(-3,0,3)])
# Leave the whole board out of its own templates, so a misread cannot confirm itself.
bad=0; low=[]; hi=[]
for board in dict.fromkeys(q[0] for q in sq):
    T={}
    for q in sq:
        if q[0]!=board and q[2]!='.': T.setdefault((q[2],q[3]),[]).append(q[4])
    T={k:norm(np.median(v,axis=0)) for k,v in T.items()}
    for q in (x for x in sq if x[0]==board):
        keys=[k for k in T if k[1]==q[3]]
        sc=(shifts(q[4])@np.array([T[k] for k in keys]).T).max(0); j=sc.argmax()
        b=keys[j][0] if sc[j]>=.68 else '.'
        if q[2]!='.' and (q[2],q[3]) not in T: print('LOOK',board,q[1],q[2],'has no other example on this square colour: check it by eye'); continue
        (low if q[2]=='.' else hi).append(sc[j])
        if b!=q[2]: bad+=1; print('DIFF',board,q[1],'transcribed',q[2],'picture',keys[j][0],round(sc[j],2))
print('squares',len(sq),'pieces',len(hi),'differences',bad,'| best empty',round(max(low),2),'worst piece',round(min(hi),2))
sys.exit(1 if bad else 0)
