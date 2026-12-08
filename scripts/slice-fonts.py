# 글꼴을 Google Fonts 한국어 조각 범위(unicode-range)대로 나눠 woff2로 저장하고 @font-face CSS를 만든다.
# 실행: python scripts/slice-fonts.py <Noto Sans KR 구글 CSS> public/fonts app/fonts/sliced-fonts.css
import re, sys, os
from fontTools.ttLib import TTFont
from fontTools import subset

css_src, out_dir, css_out = sys.argv[1], sys.argv[2], sys.argv[3]
ranges = []
for r in re.findall(r"unicode-range:\s*([^;]+);", open(css_src, encoding="utf-8").read()):
    r = r.strip()
    if r not in ranges: ranges.append(r)

def codepoints(rng):
    cps = set()
    for part in rng.split(","):
        part = part.strip()[2:]
        if "-" in part:
            a, b = part.split("-"); cps.update(range(int(a, 16), int(b, 16) + 1))
        elif "?" in part:  # U+4?? 같은 와일드카드
            cps.update(range(int(part.replace("?", "0"), 16), int(part.replace("?", "f"), 16) + 1))
        else:
            cps.add(int(part, 16))
    return cps

def to_range(cps):
    cps = sorted(cps); out = []; i = 0
    while i < len(cps):
        j = i
        while j + 1 < len(cps) and cps[j + 1] == cps[j] + 1: j += 1
        out.append(f"U+{cps[i]:x}" + (f"-{cps[j]:x}" if j > i else "")); i = j + 1
    return ", ".join(out)

FONTS = [  # (원본, 폴더, 글꼴 이름, 굵기)
    ("app/fonts/PretendardVariable.woff2", "pretendard", "Pretendard Omoi", "45 920"),
    ("app/fonts/KyoboHandwriting2025lyb.ttf", "kyobo", "Kyobo Omoi", "400"),
    ("app/fonts/HakgyoansimNadeuri-B.ttf", "hakgyoansim", "Hakgyoansim Omoi", "700"),
]
css = ["/* scripts/slice-fonts.py 로 만든 파일 — 직접 고치지 말 것 */"]
for src, folder, family, weight in FONTS:
    cmap = set(TTFont(src).getBestCmap())
    os.makedirs(f"{out_dir}/{folder}", exist_ok=True)
    groups = [codepoints(r) & cmap for r in ranges]
    covered = set().union(*groups)
    groups.append(cmap - covered)  # 어느 조각에도 없는 나머지 글자
    total = n = 0
    for i, g in enumerate(groups):
        if not g: continue
        opts = subset.Options(); opts.flavor = "woff2"; opts.layout_features = ["*"]; opts.hinting = False; opts.desubroutinize = True; opts.name_IDs = ["*"]
        font = subset.load_font(src, opts); s = subset.Subsetter(opts); s.populate(unicodes=g); s.subset(font)
        path = f"{out_dir}/{folder}/{i}.woff2"; subset.save_font(font, path, opts)
        total += os.path.getsize(path); n += 1
        css.append(f'@font-face{{font-family:"{family}";src:url("/fonts/{folder}/{i}.woff2") format("woff2");font-weight:{weight};font-style:normal;font-display:swap;unicode-range:{to_range(g)}}}')
    print(f"{family}: {n} files, {total//1024}KB total (orig {os.path.getsize(src)//1024}KB)")
css.append(':root{--font-body:"Pretendard Omoi";--font-title:"Kyobo Omoi";--font-logo:"Hakgyoansim Omoi"}')
open(css_out, "w", encoding="utf-8").write("\n".join(css) + "\n")
