from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).parent
SOURCE = ROOT / "poster-preview.png"
OUTPUT = ROOT / "poster-thumbnail.png"

poster = Image.open(SOURCE).convert("RGB")
# Figure 4: the retrieval pipeline, excluding the caption below it.
figure = poster.crop((665, 340, 1260, 622))

canvas = Image.new("RGB", (320, 256), "#ffffff")
draw = ImageDraw.Draw(canvas)
navy = "#0a1f3d"
blue = "#174b72"
muted = "#52677f"
line = "#c8d3df"

font_dir = Path("C:/Windows/Fonts")
title_font = ImageFont.truetype(str(font_dir / "georgiab.ttf"), 18)
subtitle_font = ImageFont.truetype(str(font_dir / "arial.ttf"), 10)
number_font = ImageFont.truetype(str(font_dir / "arialbd.ttf"), 12)
label_font = ImageFont.truetype(str(font_dir / "arial.ttf"), 8)

draw.rounded_rectangle((1, 1, 318, 254), radius=9, fill="white", outline=line, width=1)
draw.rounded_rectangle((2, 2, 317, 7), radius=3, fill=blue)
draw.text((18, 17), "From scenario to legal bundle", font=title_font, fill=navy)
draw.text(
    (19, 43),
    "A retrieval pipeline for Sri Lankan conveyancing",
    font=subtitle_font,
    fill=muted,
)

# Fit the source plot without stretching it, retaining every plotted value.
figure.thumbnail((282, 132), Image.Resampling.LANCZOS)
figure_x = (320 - figure.width) // 2
figure_y = 65 + (132 - figure.height) // 2
canvas.paste(figure, (figure_x, figure_y))

draw.line((18, 202, 302, 202), fill=line, width=1)
stats = [("52", "principal Acts"), ("4,557", "statutory sections"), ("6,346", "typed relations")]
for index, (number, label) in enumerate(stats):
    x0 = 18 + index * 96
    draw.rounded_rectangle((x0, 210, x0 + 90, 244), radius=5, fill="#f1f3f5")
    draw.text((x0 + 7, 212), number, font=number_font, fill=blue)
    draw.text((x0 + 7, 229), label, font=label_font, fill=muted)

canvas.save(OUTPUT, format="PNG", optimize=True)
print(f"Saved {OUTPUT} ({canvas.width} x {canvas.height})")
