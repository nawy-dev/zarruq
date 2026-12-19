#!/usr/bin/env python3
# يولّد ورد الصباح وورد المساء من متن الوظيفة الزروقية الموحد كاملًا.
# ورد الصباح = الوظيفة بصيغة الصباح، وورد المساء = الوظيفة نفسها بصيغة المساء.
# بدائل المساء موثقة فقط (انظر content/adhkar/WIRD-SOURCE.md)، لا صيغ مخترعة.
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "content/awrad/al-wazifa-al-zarruqiyya/al-wazifa.md"

BASMALA = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ"

# بدائل المساء: (صباح، مساء) — كلها من المتن/حواشيه، موثقة في WIRD-SOURCE.md
EVENING = [
    ("إِنِّي أَصْبَحْتُ مِنْكَ", "إِنِّي أَمْسَيْتُ مِنْكَ"),
    ("مَا أَصْبَحَ بِي", "مَا أَمْسَى بِي"),
    ("أَصْبَحْنَا فِي حِمَاكَ يَا مَوْلَانَا، مَسَّنَا فِي رِضَاكَ يَا مَوْلَانَا",
     "أَمْسَيْنَا فِي حِمَاكَ يَا مَوْلَانَا، صَبَّحْنَا فِي رِضَاكَ يَا مَوْلَانَا"),
]


def items():
    md = SRC.read_text(encoding="utf-8")
    md = re.sub(r"<!--.*?-->", "", md, flags=re.S)          # علامات الصفحات
    md = re.sub(r"^\[\^\d+\]:.*$", "", md, flags=re.M)      # تعريفات الحواشي
    paras = [p.strip().replace("\n", " ") for p in re.split(r"\n\s*\n", md)]
    paras = [re.sub(r"\[\^\d+\]", "", p).strip() for p in paras]  # مراجع الحواشي
    paras = [p for p in paras if p and not p.startswith("#") and not p.startswith(">")
             and p != "---" and not p.startswith("[^") and p != "تَمَّتْ."]
    out = []
    for p in paras:
        if p == BASMALA:
            out.append(p)  # تُدمج مع ما بعدها أدناه
        elif out and (out[-1] == BASMALA or not re.search(r"[.)؟﴾]\s*$", out[-1])):
            out[-1] = out[-1] + " " + p   # بسملة، أو تتمة مقطوعة بعلامة صفحة
        else:
            out.append(p)
    return out


def render(title, intro, paras):
    body = "\n\n".join(paras)
    return f"# {title}\n\n> {intro}\n\n{body}\n"


def main():
    morning = items()
    evening = []
    for p in morning:
        for a, b in EVENING:
            p = p.replace(a, b)
        evening.append(p)
    assert len(morning) == len(evening)
    diff = [i for i, (a, b) in enumerate(zip(morning, evening)) if a != b]
    assert len(diff) == 3, f"مواضع اختلاف غير متوقعة: {diff}"
    (ROOT / "content/adhkar/as-sabah.md").write_text(render(
        "ورد الصباح — الوظيفة الزروقية",
        "الوظيفة الزروقية كاملة بصيغة الصباح، بالنص والأعداد كما في المتن. مسودة للمراجعة.",
        morning), encoding="utf-8")
    (ROOT / "content/adhkar/al-masa.md").write_text(render(
        "ورد المساء — الوظيفة الزروقية",
        "الوظيفة الزروقية كاملة بصيغة المساء، بالنص والأعداد كما في المتن. مسودة للمراجعة.",
        evening), encoding="utf-8")
    print(f"بنود كل صيغة: {len(morning)}، مواضع اختلاف الصباح/المساء: {diff}")


if __name__ == "__main__":
    main()
