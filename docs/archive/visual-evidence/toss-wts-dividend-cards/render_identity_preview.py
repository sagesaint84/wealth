"""Render a synthetic preview of the corrected WTS forecast cards."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

image = Image.new('RGB', (1280, 650), '#0c1422')
draw = ImageDraw.Draw(image)
fonts = Path('C:/Windows/Fonts')
def font(size, bold=False):
    return ImageFont.truetype(str(fonts / ('malgunbd.ttf' if bold else 'malgun.ttf')), size)
def label(x, y, text, size=16, color='#dce8fa', bold=False):
    draw.text((x, y), text, font=font(size, bold), fill=color)
def box(rect, fill='#151f34', outline='#2b3d59'):
    draw.rounded_rectangle(rect, radius=10, fill=fill, outline=outline, width=1)

label(26, 18, '배당·이자  /  예상', 22, bold=True)
box((24, 64, 1256, 237))
label(40, 75, '향후 12개월 예상 배당금 추이', 16, '#bcaaff', True)
for i, height in enumerate([42, 78, 24, 114, 66, 35, 81, 54, 40, 70, 52, 30]):
    x = 65 + i * 99
    draw.rounded_rectangle((x, 204-height, x+42, 204), radius=2, fill='#9875fa')
    label(x, 207, f'{(i % 12)+1}월', 13, '#a5b9d5')
label(26, 256, '향후 12개월 배당 근거', 18, bold=True)
cards = [('KODEX 은행', '091170 · 1,670주', '2027-01 예상 · WTS 기본 계좌', '₩75,150'),
         ('KODEX 200', '069500 · 191주', '2027-02 예상 · WTS 기본 계좌', '₩15,280'),
         ('TLT', 'US20020726001 · 200주', '2027-02 예상 · WTS 기본 계좌', '$66.38'),
         ('알파벳 A', 'GOOGL · 60주', '2027-03 예상 · WTS 기본 계좌', '$12.60')]
for i, (name, code, timing, amount) in enumerate(cards):
    x = 24 + (i % 2) * 624
    y = 296 + (i // 2) * 90
    box((x, y, x+608, y+78))
    label(x+14, y+7, name, 16, bold=True)
    width = draw.textlength(amount, font=font(16, True))
    label(x+592-width, y+7, amount, 16, '#ff5374', True)
    label(x+14, y+29, code, 14, '#a3b9d8')
    label(x+14, y+49, timing, 14, '#a3b9d8')
box((24, 490, 1256, 556))
label(40, 499, '일부 WTS 예상액은 종목별 금액을 확인할 수 없어 그래프 합계에만 반영했습니다.', 15, '#a3b9d8')
label(26, 603, '합성 자료 · 화면 목업', 13, '#8297b6')
image.save(Path(__file__).with_name('identity-preview.png'))
