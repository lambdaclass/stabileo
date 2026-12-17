import re, sys
pde_dir, out = sys.argv[1], sys.argv[2]
body = open(f"{pde_dir}/QuadrilateralMinimalSurface.pde").read() + "\n" + open(f"{pde_dir}/writeDXF.pde").read()
body = re.sub(r'(?<![\w.])((?:\d+\.\d*|\.\d+)(?:[eE][+-]?\d+)?|\d+[eE][+-]?\d+)(?![\w.])', lambda m: m.group(1) + 'f', body)
body = re.sub(r'\bcolor\b(?=\s*(?:\[\s*\])*\s+\w+\s*[=;,)])|(?<=\bnew )color\b(?=\s*\[)', 'int', body)
body = re.sub(r'^(\s*)void (setup|draw)\(\)', r'\1public void \2()', body, flags=re.M)
open(out, "w").write("import java.io.*;\npublic class QuadrilateralMinimalSurface extends PStub {\n" + body + "\n}\n")
