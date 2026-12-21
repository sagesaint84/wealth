"""Illustrative compact history layout."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
im=Image.new('RGB',(1050,470),'#0b1020')
d=ImageDraw.Draw(im)
def txt(x,y,s,size=18,c='#e6edff'):
    d.text((x,y),s,font=ImageFont.truetype('C:/Windows/Fonts/malgun.ttf',size),fill=c)
def box(b):
    d.rounded_rectangle(b,12,fill='#141e31',outline='#30415f',width=2)
txt(24,12,'순자산 · 주식기록 표시 목업',24)
for x,title,amount,change in [(20,'순자산 추이','2,561,276,567원','+17,452,457원'),(530,'주식기록','₩1,324,465,956','+₩31,889,196')]:
    box((x,60,x+500,443))
    txt(x+16,74,title,21)
    txt(x+16,110,'2026-12-21',15,'#9aafd1')
    txt(x+16,137,amount,23)
    txt(x+275,143,change,16,'#f56a86')
    pts=[(x+18+i*38,245-v) for i,v in enumerate([8,0,20,12,35,28,46,34,54,48,65,72])]
    d.line(pts,fill='#9b8afb',width=3)
    box((x+14,270,x+486,359))
    txt(x+26,281,'2026-12-21',15,'#9aafd1')
    txt(x+245,281,amount,15)
    txt(x+26,318,change,15,'#f56a86')
    txt(x+363,318,'수정  삭제',14)
    txt(x+20,381,'2026-12-20',15,'#9aafd1')
im.save(Path(__file__).resolve().parent/'history-compact.png')
