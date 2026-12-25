#!/usr/bin/env python3
"""dist/<id>.zip (módulo) y dist/<id>-pack-completo.zip (módulo + libros + fichas + ayudas). Falla si falta un archivo citado en los datos."""
import json, re, sys, zipfile
from pathlib import Path
R = Path(__file__).resolve().parents[1]; M = json.loads((R / "module.json").read_text()); I = M["id"]; V = M["version"]
assert M["download"].endswith(f"/v{V}/{I}.zip"), "download no coincide con la versión"
datos = "".join((R / f"data/{l}.json").read_text() for l in ("es", "en"))
rutas = {re.sub(rf"^modules/{I}/", "", x) for x in re.findall(r'"((?:modules/[\w-]+/)?assets/[^"]+?\.(?:webp|ogg|png|webm|jpg))"', datos)} | set(M["esmodules"]) | set(M["styles"])
rutas |= {"assets/primer-plano/" + p["image"] for L in json.loads((R / "assets/mr/primer-plano.json").read_text()).values() for p in L}
rutas |= {M["media"][0]["url"], "assets/mr/portada-mundo.webp", "assets/mr/mr-marca.webm", "assets/mr/capa.json", "assets/mr/marcas.json", "assets/fonts/OFL.txt"}
if faltan := sorted(r for r in rutas if not (R / r).is_file()): sys.exit(f"Faltan archivos: {faltan}")
(R / "dist").mkdir(exist_ok=True); mod = R / f"dist/{I}.zip"
def mete(z, base, pre):
    for p in sorted(base.rglob("*")) if base.is_dir() else [base]:
        if p.is_file() and p.name != ".DS_Store": z.write(p, pre + (str(p.relative_to(base)) if base.is_dir() else p.name))
with zipfile.ZipFile(mod, "w", zipfile.ZIP_DEFLATED) as z:
    for c in ("assets", "data", "scripts", "styles"): mete(z, R / c, f"{I}/{c}/")
    for f in ("module.json", "NOTICE.md", "LICENSE.md", "CHANGELOG.md"): mete(z, R / f, f"{I}/")
with zipfile.ZipFile(R / f"dist/{I}-pack-completo.zip", "w", zipfile.ZIP_DEFLATED) as z:
    mete(z, R / "docs/pack", ""); z.write(mod, f"Foundry/{I}-{V}.zip"); z.write(R / "NOTICE.md", "CREDITS.md"); z.write(R / "LICENSE.md", "LICENSE.md")
print(I, V, len(rutas), "rutas comprobadas", *(f"{p.name} {p.stat().st_size/1e6:.0f} MB" for p in (R / "dist").glob("*.zip")))
