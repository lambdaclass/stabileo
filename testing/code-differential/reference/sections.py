"""Section properties computed from nominal dimensions (mm), independent of any product table.

Rolled I sections: EN 10365 dimensions h, b, tw, tf, r. Hollow sections: EN 10210-2 dimensions.
"""
import math

QC_I = math.pi / 16 - 4 / (9 * math.pi)
QC_C = 4 / (3 * math.pi)

I_DIMS = {
    'IPE 160': (160, 82, 5.0, 7.4, 9),
    'IPE 200': (200, 100, 5.6, 8.5, 12),
    'IPE 240': (240, 120, 6.2, 9.8, 15),
    'IPE 300': (300, 150, 7.1, 10.7, 15),
    'IPE 360': (360, 170, 8.0, 12.7, 18),
    'IPE 400': (400, 180, 8.6, 13.5, 21),
    'IPE 500': (500, 200, 10.2, 16.0, 21),
    'HEA 200': (190, 200, 6.5, 10.0, 18),
    'HEA 300': (290, 300, 8.5, 14.0, 27),
    'HEB 200': (200, 200, 9.0, 15.0, 18),
    'HEB 240': (240, 240, 10.0, 17.0, 21),
    'HEB 300': (300, 300, 11.0, 19.0, 27),
}

CHS_DIMS = {'HF CHS 168.3x8': (168.3, 8.0), 'HF CHS 219.1x10': (219.1, 10.0)}
SHS_DIMS = {'HF SHS 200x200x10': (200.0, 10.0), 'HF SHS 100x100x5': (100.0, 5.0)}


def i_section(name):
    h, b, tw, tf, r = I_DIMS[name]
    hw = h - 2 * tf
    a_sq, a_qc = r * r, math.pi * r * r / 4
    y_sq, y_qc = hw / 2 - r / 2, hw / 2 - r + QC_C * r
    x_sq, x_qc = tw / 2 + r / 2, tw / 2 + r - QC_C * r
    area = 2 * b * tf + hw * tw + 4 * (a_sq - a_qc)
    iy = (b * h ** 3 - (b - tw) * hw ** 3) / 12 + 4 * ((r ** 4 / 12 + a_sq * y_sq ** 2) - (QC_I * r ** 4 + a_qc * y_qc ** 2))
    iz = (2 * tf * b ** 3 + hw * tw ** 3) / 12 + 4 * ((r ** 4 / 12 + a_sq * x_sq ** 2) - (QC_I * r ** 4 + a_qc * x_qc ** 2))
    wply = b * tf * (h - tf) + tw * hw ** 2 / 4 + 4 * (a_sq * y_sq - a_qc * y_qc)
    wplz = tf * b ** 2 / 2 + hw * tw ** 2 / 4 + 4 * (a_sq * x_sq - a_qc * x_qc)
    alpha = (0.145 + 0.1 * r / tf) * tw / tf
    d1 = ((r + tw / 2) ** 2 + (r + tf) ** 2 - r ** 2) / (2 * r + tf)
    it = 2 / 3 * (b - 0.63 * tf) * tf ** 3 + (h - 2 * tf) * tw ** 3 / 3 + 2 * alpha * d1 ** 4
    iw = iz * (h - tf) ** 2 / 4
    return dict(kind='I', name=name, h=h, b=b, tw=tw, tf=tf, r=r, A=area, Iy=iy, Iz=iz, Wely=2 * iy / h, Welz=2 * iz / b,
                Wply=wply, Wplz=wplz, It=it, Iw=iw, iy=math.sqrt(iy / area), iz=math.sqrt(iz / area))


def chs(name):
    d, t = CHS_DIMS[name]
    di = d - 2 * t
    area = math.pi * (d * d - di * di) / 4
    i = math.pi * (d ** 4 - di ** 4) / 64
    return dict(kind='CHS', name=name, d=d, t=t, A=area, Iy=i, Iz=i, Wely=2 * i / d, Welz=2 * i / d,
                Wply=(d ** 3 - di ** 3) / 6, Wplz=(d ** 3 - di ** 3) / 6, iy=math.sqrt(i / area), iz=math.sqrt(i / area))


def _rounded_square(b, r):
    a_sq, a_qc = r * r, math.pi * r * r / 4
    y_sq, y_qc = b / 2 - r / 2, b / 2 - r + QC_C * r
    area = b * b - 4 * (a_sq - a_qc)
    i = b ** 4 / 12 - 4 * ((r ** 4 / 12 + a_sq * y_sq ** 2) - (QC_I * r ** 4 + a_qc * y_qc ** 2))
    wpl = b ** 3 / 4 - 4 * (a_sq * y_sq - a_qc * y_qc)
    return area, i, wpl


def shs(name):
    b, t = SHS_DIMS[name]
    ao, io, wo = _rounded_square(b, 1.5 * t)
    ai, ii, wi = _rounded_square(b - 2 * t, 1.0 * t)
    area, i = ao - ai, io - ii
    return dict(kind='SHS', name=name, b=b, h=b, t=t, A=area, Iy=i, Iz=i, Wely=2 * i / b, Welz=2 * i / b,
                Wply=wo - wi, Wplz=wo - wi, iy=math.sqrt(i / area), iz=math.sqrt(i / area))


def section(name):
    if name in I_DIMS:
        return i_section(name)
    if name in CHS_DIMS:
        return chs(name)
    if name in SHS_DIMS:
        return shs(name)
    raise KeyError(name)


PUBLISHED = {
    'IPE 300': dict(A=5381.0, Iy=8356e4, Iz=603.8e4, Wply=628.4e3, Wplz=125.2e3, It=20.12e4, Iw=125.9e9),
    'HEB 200': dict(A=7808.0, Iy=5696e4, Iz=2003e4, Wply=642.5e3, Wplz=305.8e3, It=59.28e4, Iw=171.1e9),
    'HF CHS 168.3x8': dict(A=4030.0, Iy=1297e4),
    'HF SHS 200x200x10': dict(A=7490.0, Iy=4471e4),
}


def self_check(tol=0.006):
    out = []
    for name, ref in PUBLISHED.items():
        s = section(name)
        for key, value in ref.items():
            rel = s[key] / value - 1
            out.append((name, key, s[key], value, rel))
            if abs(rel) > (0.03 if key in ('It', 'Iw') else tol):
                raise AssertionError(f'{name} {key}: computed {s[key]:.6g}, published {value:.6g}')
    return out


if __name__ == '__main__':
    for row in self_check():
        print('%-20s %-5s %.5g %.5g %+.2f %%' % (row[0], row[1], row[2], row[3], 100 * row[4]))
