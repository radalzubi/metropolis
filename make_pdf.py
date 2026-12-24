"""Optional print build for the operator. Uses the same computed brief as shift.py."""

import re
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import simpleSplit
from shift import report


def build(destination):
    raw = report()

    def pick(name):
        return [
            re.sub(" +", " ", re.sub("<[^>]*>", "", s).replace("\n", " ")).strip()
            for s in re.findall(f"<{name}>(.*?)</{name}>", raw, re.S)
        ]

    paragraphs = pick("p")
    stats = pick("strong")
    data = pick("td")
    ink = "#112630"
    mint = "#61EBCB"
    shade = "#43575D"
    gold = "#FFBC3E"
    c = canvas.Canvas(str(destination), pagesize=(612, 792), invariant=1)
    c.setTitle("Metropolis | One extra shuttle before eight")
    c.setAuthor("Metropolis")

    def box(x, y, w, h, color):
        c.setFillColor(HexColor(color))
        c.rect(x, 792 - y - h, w, h, stroke=0, fill=1)

    def txt(x, y, label, size=11, font="Helvetica", color=ink, align=False):
        c.setFillColor(HexColor(color))
        c.setFont(font, size)
        (c.drawRightString if align else c.drawString)(x, 792 - y, label)

    def para(y, label, size=11, sep=15, color=ink):
        for line in simpleSplit(label, "Helvetica", size, 528):
            txt(42, y, line, size, color=color)
            y += sep
        return y

    bold = "Helvetica-Bold"
    mono = "Courier-Bold"
    box(0, 0, 612, 792, "#FBFBF6")
    box(42, 34, 24, 24, gold)
    txt(46.5, 52, "M", 18, bold)
    txt(75, 51, "Metropolis", 17, bold)
    txt(570, 50, "OPERATIONS    /    SYNTHETIC REPLAY    01", 10, mono, align=True)
    box(42, 71, 528, 1, ink)
    txt(42, 97, "BROOKLYN NAVY YARD   /   WEEKDAY   /   08:00 SHIFT", 10, mono, "#296A5C")
    txt(42, 139, pick("h1")[0], 36, bold)
    assert para(164, paragraphs[0]) <= 208
    box(42, 205, 528, 73, ink)
    for i, (x, value, label) in enumerate(
        zip(
            [56, 205, 446],
            stats,
            ["on time per shift", "regular to extra shuttle", "vs. midpoint rule"],
        )
    ):
        txt(x, 239, value.replace("→", " to "), 21, bold, mint if i == 2 else gold)
        txt(x, 259, label, 10, "Helvetica", "#F7F7EE")
    txt(42, 312, pick("h2")[0], 17, bold)
    for i, row in enumerate([pick("th"), data[:4], data[4:]]):
        y = 339 + 23 * i
        if i == 0:
            box(42, y - 16, 528, 22, "#E5EBE5")
        for j, x in enumerate([50, 315, 445, 562]):
            txt(x, y, row[j], 10.5, bold if not i else "Helvetica", ink, j > 0)
        box(42, y + 6, 528, 0.6, "#A7B6B3")
    pos = para(413, paragraphs[1])
    txt(42, pos + 17, pick("h2")[1], 17, bold)
    pos = para(pos + 38, paragraphs[2])
    pos = para(pos + 7, paragraphs[3])
    txt(42, pos + 18, pick("h2")[2], 17, bold)
    pos = para(pos + 39, paragraphs[4])
    assert pos < 650, pos
    box(42, 643, 528, 28, "#E5EBE5")
    txt(51, 661, "Decision gate", 10.5, bold)
    txt(
        132,
        661,
        "Test the midpoint rule first. Pay for optimization only if it improves the replay.",
        10.5,
    )
    box(42, 685, 528, 1, ink)
    assert para(704, pick("footer")[0], 9.5, 13, shade) <= 780
    c.showPage()
    c.save()


if __name__ == "__main__":
    p = Path("Shift_recommendation.pdf")
    if p.exists():
        raise SystemExit("Choose an empty output directory.")
    build(p)
