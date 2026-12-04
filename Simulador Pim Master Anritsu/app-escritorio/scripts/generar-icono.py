"""Genera el icono propio de la aplicación (build/icono.ico, build/icono.png y src/renderer/assets/app/icono.png).
Diseño original: pantalla de analizador con traza PIM (pico) y la sigla "PIM". Uso: python scripts/generar-icono.py
"""
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = 1024  # se dibuja grande y se reduce (antialias)

img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)

# Cuerpo del equipo (verde azulado oscuro) y bisel
d.rounded_rectangle((40, 40, S - 40, S - 40), radius=190, fill=(15, 23, 42, 255))
d.rounded_rectangle((40, 40, S - 40, S - 40), radius=190, outline=(16, 185, 129, 255), width=26)

# Pantalla
px0, py0, px1, py1 = 150, 170, S - 150, 700
d.rounded_rectangle((px0, py0, px1, py1), radius=40, fill=(2, 6, 23, 255), outline=(51, 65, 85, 255), width=10)
for i in range(1, 4):  # retícula
    y = py0 + i * (py1 - py0) / 4
    d.line((px0 + 20, y, px1 - 20, y), fill=(30, 41, 59, 255), width=6)
    x = px0 + i * (px1 - px0) / 4
    d.line((x, py0 + 20, x, py1 - 20), fill=(30, 41, 59, 255), width=6)

# Línea límite (roja discontinua)
ylim = py0 + 0.36 * (py1 - py0)
x = px0 + 30
while x < px1 - 30:
    d.line((x, ylim, min(x + 40, px1 - 30), ylim), fill=(239, 68, 68, 255), width=10)
    x += 70

# Traza PIM con pico (amarillo) + resplandor
pts = [(px0 + 30, 620), (300, 610), (380, 625), (450, 600), (500, 300), (545, 250), (590, 330),
       (640, 600), (720, 615), (790, 600), (px1 - 30, 612)]
glow = Image.new('RGBA', (S, S), (0, 0, 0, 0))
ImageDraw.Draw(glow).line(pts, fill=(250, 204, 21, 160), width=44, joint='curve')
img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(18)))
d = ImageDraw.Draw(img)
d.line(pts, fill=(250, 204, 21, 255), width=22, joint='curve')

# Sigla
try:
    fuente = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 210)
except OSError:
    fuente = ImageFont.load_default()
texto = 'PIM'
bb = d.textbbox((0, 0), texto, font=fuente)
d.text(((S - (bb[2] - bb[0])) / 2 - bb[0], 735 - bb[1]), texto, font=fuente, fill=(16, 185, 129, 255))

os.makedirs(os.path.join(RAIZ, 'build'), exist_ok=True)
os.makedirs(os.path.join(RAIZ, 'src', 'renderer', 'assets', 'app'), exist_ok=True)
grande = img.resize((512, 512), Image.LANCZOS)
grande.save(os.path.join(RAIZ, 'build', 'icono.png'))
img.resize((256, 256), Image.LANCZOS).save(os.path.join(RAIZ, 'src', 'renderer', 'assets', 'app', 'icono.png'))
img.save(os.path.join(RAIZ, 'build', 'icono.ico'), sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print('Icono generado')
