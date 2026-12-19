"""Two synthetic plan PDFs for the plan-reading E2E: one vector (lines and text), one raster (a JPEG page)."""
import sys

def pdf(objects):
    out = b'%PDF-1.4\n'
    offsets = []
    for i, body in enumerate(objects, 1):
        offsets.append(len(out))
        out += f'{i} 0 obj\n'.encode() + body + b'\nendobj\n'
    xref = len(out)
    out += f'xref\n0 {len(objects) + 1}\n0000000000 65535 f \n'.encode()
    for o in offsets:
        out += f'{o:010d} 00000 n \n'.encode()
    out += f'trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode()
    return out

def stream(data: bytes, extra: str = '') -> bytes:
    return f'<< /Length {len(data)} {extra}>>\nstream\n'.encode() + data + b'\nendstream'

out_dir = sys.argv[1]

# Vector: a 12 x 10 m plan at 1:100 on an A4-landscape-like page (1 m = 40 pt), two rooms, a door gap, a dimension.
s = 40
ops = [
    f'2 w 60 60 m {60 + 12 * s} 60 l {60 + 12 * s} {60 + 10 * s} l 60 {60 + 10 * s} l h S',
    f'1.5 w {60 + 6 * s} 60 m {60 + 6 * s} {60 + 4 * s} l S',
    f'{60 + 6 * s} {60 + 5 * s} m {60 + 6 * s} {60 + 10 * s} l S',
    f'0.5 w 60 40 m {60 + 12 * s} 40 l S',
    f'BT /F1 16 Tf {60 + 2 * s} {60 + 5 * s} Td (Dormitorio) Tj ET',
    f'BT /F1 16 Tf {60 + 8.5 * s} {60 + 5 * s} Td (Estar) Tj ET',
    f'BT /F1 10 Tf {60 + 5.6 * s} 28 Td (12.00) Tj ET',
    f'BT /F1 12 Tf 60 {80 + 10 * s} Td (Planta tipo - esc. 1:100) Tj ET',
]
content = '\n'.join(ops).encode()
vector = pdf([
    b'<< /Type /Catalog /Pages 2 0 R >>',
    b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {120 + 12 * s} {140 + 10 * s}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>'.encode(),
    stream(content),
    b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
])
open(f'{out_dir}/plan-vector.pdf', 'wb').write(vector)

# Raster: the same kind of plan as a picture, one JPEG filling the page.
jpg = open(sys.argv[2], 'rb').read()
w, h = int(sys.argv[3]), int(sys.argv[4])
page_w, page_h = 750, round(750 * h / w)
raster = pdf([
    b'<< /Type /Catalog /Pages 2 0 R >>',
    b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {page_w} {page_h}] /Contents 4 0 R /Resources << /XObject << /Im1 5 0 R >> >> >>'.encode(),
    stream(f'q {page_w} 0 0 {page_h} 0 0 cm /Im1 Do Q'.encode()),
    stream(jpg, f'/Type /XObject /Subtype /Image /Width {w} /Height {h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode '),
])
open(f'{out_dir}/plan-raster.pdf', 'wb').write(raster)
print(len(vector), len(raster))
