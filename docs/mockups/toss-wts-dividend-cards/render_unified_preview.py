"""Render a synthetic preview of the corrected WTS forecast cards."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

image = Image.new('RGB', (1280, 710), '#0c1422')
draw = ImageDraw.Draw(image)
fonts = Path('C:/Windows/Fonts')
def font(size, bold=False):
    return ImageFont.truetype(str(fonts / ('malgunbd.ttf' if bold else 'malgun.ttf')), size)
def label(x, y, text, size=16, color='#dce8fa', bold=False):
    draw.text((x, y), text, font=font(size, bold), fill=color)
def box(rect, fill='#151f34', outline='#2b3d59'):
    draw.rounded_rectangle(rect, radius=10, fill=fill, outline=outline, width=1)

label(26, 16, '배당금  /  예상', 18, bold=True)
box((24, 51, 1256, 209))
label(40, 60, '향후 12개월 예상 배당금 추이', 14, '#bcaaff', True)
for i, height in enumerate([42, 78, 24, 114, 66, 35, 81, 54, 40, 70, 52, 30]):
    x = 65 + i * 99
    draw.rounded_rectangle((x, 181-height, x+42, 181), radius=2, fill='#9875fa')
    label(x, 184, f'{(i % 12)+1}월', 11, '#a5b9d5')
label(26, 224, '향후 12개월 배당 근거', 14, bold=True)
cards = [('KODEX 은행', '091170 · 1,670주', '2027-01 예상 · WTS 기본 계좌', '₩75,150'),
         ('KODEX 200', '069500 · 191주', '2027-02 예상 · WTS 기본 계좌', '₩15,280'),
         ('TLT', 'US20020726001 · 200주', '2027-02 예상 · WTS 기본 계좌', '$66.38'),
         ('알파벳 A', 'GOOGL · 60주', '2027-03 예상 · WTS 기본 계좌', '$12.60')]
def card(x, y, name, code, timing, amount):
    box((x, y, x+298, y+74))
    label(x+10, y+5, name, 13, bold=True)
    width = draw.textlength(amount, font=font(13, True))
    label(x+288-width, y+5, amount, 13, '#ff5374', True)
    label(x+10, y+25, code, 11, '#a3b9d8')
    label(x+10, y+43, timing, 11, '#a3b9d8')
for i, (name, code, timing, amount) in enumerate(cards):
    card(24 + i * 310, 253, name, code, timing, amount)
image = image.crop((0, 0, 1280, 365))
label(26, 346, '합성 자료 · 화면 목업', 11, '#8297b6')
image.save(Path(__file__).with_name('unified-preview.png'))
