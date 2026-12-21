"""Generate an illustrative period-selection layout with Pillow."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parent
font_path = Path("C:/Windows/Fonts/malgun.ttf")
def font(size):
    return ImageFont.truetype(str(font_path), size)

image = Image.new("RGB", (1200, 850), "#0b1020")
draw = ImageDraw.Draw(image)
def box(bounds, fill="#111a2c", outline="#2b3a57", radius=12):
    draw.rounded_rectangle(bounds, radius, fill=fill, outline=outline, width=1)
def label(x, y, value, size=18, color="#e9efff"):
    draw.text((x,y), value, font=font(size), fill=color)
def tabs(x, y, active):
    box((x,y,x+350,y+43), "#17233a", "#344462", 9)
    for i, title in enumerate(["일간","주간","월간","연간","전체"]):
        if i == active:
            box((x+4+i*69,y+4,x+68+i*69,y+39), "#7655ea", "#7655ea", 7)
        label(x+18+i*69,y+8,title,16)
label(30,18,"기간 선택 화면 목업",27)
box((24,69,1176,371))
label(44,84,"매매일지",23)
box((44,126,1156,189),"#17233a")
label(60,140,"조회일   2026-12-21      □ 기간 조회       계좌 · 전체       시장 · 국내·해외",17)
label(44,205,"거래 비중",19)
tabs(800,201,0)
draw.ellipse((55,258,145,348), fill="#69c8d9")
draw.pieslice((55,258,145,348),0,140,fill="#8878ef")
draw.ellipse((74,277,126,329),fill="#111a2c")
label(168,268,"●  매수 비중",17,"#a4b5d2")
label(168,298,"종목별 · 선택한 기간의 거래 반영",16,"#91a5c7")
for top, title, active in [(391,"실현손익",2),(543,"배당·이자",0),(695,"가계부",0)]:
    box((24,top,1176,top+132))
    label(44,top+15,title,22)
    label(44,top+52,"기간별 추이",16,"#91a5c7")
    tabs(800,top+15,active)
    for i,h in enumerate([18,31,22,46,35,56,27,40,22,34,17,44]):
        x=70+i*55
        draw.rectangle((x,top+112-h//2,x+23,top+112),fill="#ed6580")
    draw.line((60,top+113,750,top+113),fill="#344462")
image.save(root / "daily-period-controls.png")
