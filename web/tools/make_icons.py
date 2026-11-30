"""把安卓的圆角图标转成 iOS/PWA 需要的规格。

iOS 给主屏图标套自带圆角遮罩，原图四角透明会被填成黑色或白色，
看起来像贴了张方形底片。这里把四角的透明像素用行内就近颜色补齐，
再做逐级缩放。

只依赖标准库，不需要装 Pillow。
用法： python make_icons.py
"""

import os
import struct
import zlib


def read_png(path):
    data = open(path, "rb").read()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("not a png: " + path)
    pos = 8
    idat = b""
    w = h = bitdepth = colortype = interlace = None
    while pos < len(data):
        length = struct.unpack(">I", data[pos : pos + 4])[0]
        ctype = data[pos + 4 : pos + 8]
        chunk = data[pos + 8 : pos + 8 + length]
        if ctype == b"IHDR":
            w, h, bitdepth, colortype, _comp, _filt, interlace = struct.unpack(
                ">IIBBBBB", chunk
            )
        elif ctype == b"IDAT":
            idat += chunk
        pos += 12 + length

    if bitdepth != 8 or colortype != 6 or interlace != 0:
        raise ValueError(
            "只支持 8bit RGBA 非交错 PNG，当前 bitdepth=%s colortype=%s"
            % (bitdepth, colortype)
        )

    raw = zlib.decompress(idat)
    stride = w * 4
    out = bytearray(h * stride)
    prev = bytearray(stride)
    p = 0
    for y in range(h):
        ftype = raw[p]
        p += 1
        line = bytearray(raw[p : p + stride])
        p += stride
        if ftype == 1:
            for x in range(4, stride):
                line[x] = (line[x] + line[x - 4]) & 0xFF
        elif ftype == 2:
            for x in range(stride):
                line[x] = (line[x] + prev[x]) & 0xFF
        elif ftype == 3:
            for x in range(stride):
                a = line[x - 4] if x >= 4 else 0
                line[x] = (line[x] + ((a + prev[x]) >> 1)) & 0xFF
        elif ftype == 4:
            for x in range(stride):
                a = line[x - 4] if x >= 4 else 0
                b = prev[x]
                c = prev[x - 4] if x >= 4 else 0
                pred = a + b - c
                pa, pb, pc = abs(pred - a), abs(pred - b), abs(pred - c)
                if pa <= pb and pa <= pc:
                    pr = a
                elif pb <= pc:
                    pr = b
                else:
                    pr = c
                line[x] = (line[x] + pr) & 0xFF
        out[y * stride : (y + 1) * stride] = line
        prev = line
    return w, h, out


def write_png(path, w, h, px):
    raw = bytearray()
    stride = w * 4
    for y in range(h):
        raw.append(0)
        raw += px[y * stride : (y + 1) * stride]

    def chunk(tag, body):
        return (
            struct.pack(">I", len(body))
            + tag
            + body
            + struct.pack(">I", zlib.crc32(tag + body) & 0xFFFFFFFF)
        )

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    out = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(bytes(raw), 9))
        + chunk(b"IEND", b"")
    )
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, "wb").write(out)


def average_color(w, h, px):
    r = g = b = n = 0
    for i in range(0, w * h * 4, 4):
        if px[i + 3] > 8:
            r += px[i]
            g += px[i + 1]
            b += px[i + 2]
            n += 1
    if not n:
        return (255, 255, 255)
    return (r // n, g // n, b // n)


def fill_transparent(w, h, px):
    """透明像素用同一行里最近的不透明颜色补齐，四角就接上了渐变。"""
    alpha_gate = 8
    for y in range(h):
        base = y * w * 4
        first = last = None
        for x in range(w):
            if px[base + x * 4 + 3] > alpha_gate:
                first = x
                break
        if first is None:
            continue
        for x in range(w - 1, -1, -1):
            if px[base + x * 4 + 3] > alpha_gate:
                last = x
                break
        left = bytes(px[base + first * 4 : base + first * 4 + 3])
        right = bytes(px[base + last * 4 : base + last * 4 + 3])
        for x in range(first):
            o = base + x * 4
            px[o : o + 3] = left
            px[o + 3] = 255
        for x in range(last + 1, w):
            o = base + x * 4
            px[o : o + 3] = right
            px[o + 3] = 255
        for x in range(first, last + 1):
            o = base + x * 4
            if px[o + 3] <= alpha_gate:
                px[o + 3] = 255

    # 整行都透明的（圆角切得最狠的顶边底边）用平均色铺满
    fallback = average_color(w, h, px)
    stride = w * 4
    for y in range(h):
        base = y * stride
        row = px[base : base + stride]
        if all(row[i] == 0 and row[i + 1] == 0 and row[i + 2] == 0 for i in range(0, stride, 4)):
            for x in range(w):
                o = base + x * 4
                px[o], px[o + 1], px[o + 2] = fallback
                px[o + 3] = 255
    return px


def resize(w, h, px, nw, nh):
    out = bytearray(nw * nh * 4)
    for y in range(nh):
        sy = (y + 0.5) * h / nh - 0.5
        y0 = int(sy) if sy > 0 else 0
        if y0 > h - 1:
            y0 = h - 1
        y1 = min(h - 1, y0 + 1)
        fy = sy - y0
        if fy < 0:
            fy = 0.0
        for x in range(nw):
            sx = (x + 0.5) * w / nw - 0.5
            x0 = int(sx) if sx > 0 else 0
            if x0 > w - 1:
                x0 = w - 1
            x1 = min(w - 1, x0 + 1)
            fx = sx - x0
            if fx < 0:
                fx = 0.0
            o00 = (y0 * w + x0) * 4
            o01 = (y0 * w + x1) * 4
            o10 = (y1 * w + x0) * 4
            o11 = (y1 * w + x1) * 4
            o = (y * nw + x) * 4
            for c in range(4):
                top = px[o00 + c] * (1 - fx) + px[o01 + c] * fx
                bot = px[o10 + c] * (1 - fx) + px[o11 + c] * fx
                out[o + c] = int(top * (1 - fy) + bot * fy + 0.5)
    return out


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    root = os.path.dirname(here)
    src = os.path.join(root, "..", "app", "src", "main", "res", "mipmap-xxxhdpi", "ic_launcher.png")
    if not os.path.exists(src):
        src = os.path.join(root, "icons", "icon-192.png")

    w, h, px = read_png(src)
    print("source %dx%d" % (w, h))
    px = fill_transparent(w, h, px)

    targets = [
        ("apple-touch-icon.png", 180),
        ("icon-192.png", 192),
        ("icon-512.png", 512),
    ]
    for name, size in targets:
        data = px if size == w else resize(w, h, px, size, size)
        out = os.path.join(root, "icons", name)
        write_png(out, size, size, data)
        print("wrote %-22s %dx%d" % (name, size, size))


if __name__ == "__main__":
    main()
