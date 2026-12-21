"""Illustrative portfolio layout mockup, generated with Pillow."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parent
def font(size):
    return ImageFont.truetype("C:/Windows/Fonts/malgun.ttf", size)
im = Image.new("RGB", (1200, 700), "#0b1020")
d = ImageDraw.Draw(im)
def text(x,y,s,size=18,color="#e6edff"):
    d.text((x,y),s,font=font(size),fill=color)
def panel(b):
    d.rounded_rectangle(b,14,fill="#141e31",outline="#30415f",width=2)
text(30,18,"자산 구성 표시 목업",26)
for x,title,heading,total,items in [
 (24,"홈 · 자산 포트폴리오","전체 자산 구성","2,561,390,510원",[("부동산","+88.89%","850,000,000원","31.3%"),("국내주식","+25.89%","444,095,920원","16.4%"),("임차보증금","—","400,000,000원","14.8%")]),
 (610,"주식 현황 · 포트폴리오","주식 자산 구성","1,360,231,678원",[("미국 대표지수","-2.5%","551,318,136원","40.5%"),("반도체","+30%","365,048,394원","26.8%"),("금융·지주","-7.12%","197,434,200원","14.5%")])]:
    text(x+12,76,title,20)
    panel((x,117,x+566,620))
    text(x+18,137,heading,20)
    text(x+18,172,"순자산 · 비중은 부채 제외 기준" if x==24 else "섹터별 평가금액 비중",14,"#9aafd1")
    text(x+18,199,total,19)
    d.line((x+18,235,x+548,235),fill="#30415f",width=2)
    colors=["#22c7b8","#f45d83","#8d78ef","#6ea6ec"]
    for i,c in enumerate(colors):
        d.pieslice((x+18,252,x+142,376),i*90,(i+1)*90,fill=c)
    d.ellipse((x+40,274,x+120,354),fill="#141e31")
    for i,(name,rate,amount,weight) in enumerate(items):
        y=255+i*109
        d.ellipse((x+160,y+8,x+172,y+20),fill=colors[i])
        text(x+181,y,name,17)
        text(x+450,y,rate,16,"#f56a86" if rate.startswith("+") else "#38bdf8")
        text(x+181,y+34,amount,16)
        text(x+481,y+34,weight,15)
        d.rounded_rectangle((x+181,y+65,x+542,y+69),3,fill="#30415f")
        d.rounded_rectangle((x+181,y+65,x+181+int(3.6*float(weight[:-1])),y+69),3,fill=colors[i])
text(35,646,"예시 데이터 · 실제 화면에서는 전체 항목을 표시합니다.",15,"#9aafd1")
im.save(root/"portfolio-display-alignment.png")
