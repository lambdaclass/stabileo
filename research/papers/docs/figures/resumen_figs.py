"""Figures for docs/resumen-ejecutivo-es.typ. Run: python3 resumen_figs.py <dir with LibertinusSerif-*.otf>."""
import sys
from pathlib import Path

import matplotlib
matplotlib.use("svg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
from matplotlib.ticker import FixedLocator, NullLocator

for f in Path(sys.argv[1]).glob("LibertinusSerif-*.otf"):
    font_manager.fontManager.addfont(str(f))

INK, MID, LIGHT, TRACK, ACCENT = "#1a1a1a", "#737373", "#a3a3a3", "#ececec", "#8c2d19"
plt.rcParams.update({
    "font.family": "Libertinus Serif", "font.size": 9, "mathtext.fontset": "custom",
    "mathtext.rm": "Libertinus Serif", "mathtext.it": "Libertinus Serif:italic",
    "axes.edgecolor": INK, "axes.linewidth": 0.6, "axes.labelcolor": INK, "text.color": INK,
    "xtick.color": INK, "ytick.color": INK, "xtick.major.width": 0.6, "xtick.major.size": 3,
    "svg.fonttype": "path", "axes.unicode_minus": True,
})
OUT = Path(__file__).parent


def es(x, d=2):  # Spanish decimal comma
    return f"{x:.{d}f}".replace(".", ",")


# ------------------------------------------------ Figura 1: factor de error, gráfico de puntos en escala log
rows = [  # label, value, shown, source
    ("Separación: SRSS contra $D_1 + D_2$", 1.31, "1,31", "17"),
    ("Capacidad con igual espectro", 1.5, "1,5", "15"),
    ("Plasticidad asociativa en mampostería", 1.6, "hasta 1,6", "10"),
    ("Foso de aislación sin anticipación", 1.76, "1,76", "16"),
    ("Separación: 0,7·SRSS contra $D_1 + D_2$", 1.87, "1,87", "17"),
    ("Péndulo de fricción: energía", 2.0, "2,0", "07"),
    ("Vuelco: umbral estático contra real", 3.45, "3,4", "06"),
    ("Pandeo: vano medio contra real", 14.8, "14,8", "14"),
]
fig, ax = plt.subplots(figsize=(6.3, 2.75))
for i, (label, v, shown, src) in enumerate(rows):
    c = ACCENT if v > 10 else INK
    ax.plot([1, v], [i, i], color=LIGHT if v < 10 else ACCENT, lw=1.4, solid_capstyle="butt", zorder=1)
    ax.plot(v, i, "o", ms=5.5, color=c, zorder=2)
    ax.text(v * 1.07, i, shown, va="center", ha="left", fontsize=8.5, color=c)
ax.set_yticks(range(len(rows)), [f"{l}  [{s}]" for l, _, _, s in rows])
ax.tick_params(axis="y", length=0, pad=6)
ax.set_xscale("log")
ax.set_xlim(1, 22)
ticks = [1, 1.5, 2, 3, 5, 10, 20]
ax.xaxis.set_major_locator(FixedLocator(ticks))
ax.xaxis.set_minor_locator(NullLocator())
ax.set_xticklabels([es(t, 1).rstrip("0").rstrip(",") + "×" for t in ticks])
ax.set_xlabel("Respuesta real ÷ regla actual (escala logarítmica)", fontsize=8.5, labelpad=5)
for t in ticks[1:]:
    ax.axvline(t, color=TRACK, lw=0.6, zorder=0)
ax.axvline(1, color=INK, lw=0.8, zorder=0)
for s in ("top", "right", "left"):
    ax.spines[s].set_visible(False)
ax.set_ylim(-0.6, len(rows) - 0.4)
fig.tight_layout(pad=0.3)
fig.savefig(OUT / "fig1-factores.svg")

# ------------------------------------------------ Figura 2: cuatro paneles de barras horizontales con pista
panels = [
    ("(a) Pórtico de 8 pisos: sismos que colapsan el piso 8", 149, "de 149 registros",
     [("Diseño ELF", 108, "108", True), ("Redistribuido, +4,8 % acero", 0, "0", False)]),
    ("(b) Separación: registros que superan la regla", 100, "% de 149 registros",
     [("SRSS, desintonía < 1,2", 0, "0 %", False), ("SRSS, pares 2:1", (61, 73), "61–73 %", True),
      ("0,7·SRSS, pares 2:1", 99.7, "148–149 de 149", True)]),
    ("(c) Ancho de foso necesario", 450, "mm",
     [("Con anticipación del pulso", 234, "234 mm", False), ("Sin anticipación", 413, "413 mm", True)]),
    ("(d) Carga de colapso, mismo espectro", 100, "% de la del pórtico A",
     [("Pórtico A", 100, "100 %", False), ("Pórtico B (columnas permutadas)", 66.7, "66,7 %", True)]),
]
fig, axes = plt.subplots(2, 2, figsize=(6.3, 3.9), gridspec_kw={"hspace": 0.75, "wspace": 0.3})
for ax, (title, full, unit, bars) in zip(axes.flat, panels):
    n = len(bars)
    for i, (label, v, shown, hi) in enumerate(bars):
        y = (n - 1 - i) * 1.7
        ax.barh(y, full, height=0.56, color=TRACK, zorder=0)
        c = ACCENT if hi else MID
        if isinstance(v, tuple):
            ax.barh(y, v[0], height=0.56, color=c, zorder=1)
            ax.barh(y, v[1] - v[0], left=v[0], height=0.56, color=c, alpha=0.45, zorder=1)
            end = v[1]
        else:
            ax.barh(y, max(v, full * 0.004), height=0.56, color=c, zorder=1)
            end = v
        inside = end > full * 0.8
        ax.text(end - full * 0.02 if inside else end + full * 0.02, y, shown, va="center",
                ha="right" if inside else "left", fontsize=8.5, color="white" if inside else c)
        ax.text(0, y + 0.38, label, va="bottom", ha="left", fontsize=8.2, color=INK)
    ax.set_title(title, loc="left", fontsize=8.8, style="italic", pad=10)
    ax.set_xlim(0, full)
    ax.set_ylim(-0.45, (n - 1) * 1.7 + 0.95)
    ax.set_yticks([])
    ax.tick_params(axis="x", labelsize=7.5, length=2)
    ax.set_xlabel(unit, fontsize=7.8, color=MID, labelpad=2)
    for s in ("top", "right", "left"):
        ax.spines[s].set_visible(False)
fig.subplots_adjust(left=0.02, right=0.97, top=0.92, bottom=0.1)
fig.savefig(OUT / "fig2-detalle.svg")
