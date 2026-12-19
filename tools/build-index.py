#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
مولّد فهرس محتوى تطبيق «زروق».

يقرأ:
  - جدول الجرد في content/inventory.md (الكتب الـ51)
  - ملفات book.md في content/awrad/*/ لمعرفة مجلدات المحتوى الجاهز فعلًا
ويكتب content/index.json الذي يقرأه التطبيق.

قواعد ثابتة:
  - عناصر الأوراد قائمة منتقاة صريحة أدناه (AWRAD_CURATED)؛ لا يُدخل
    جهاز الفروق muqabala.md ولا مقدمات المحققين ولا محتوى reference/
    في الفهرس إطلاقًا.
  - كل عنصر منتقى يُتحقق من وجود ملفه على القرص ومن وجود book.md في
    مجلده؛ إن غاب أحدهما تُخطّي العنصر مع تحذير مطبوع.
  - أذكار الصباح والمساء وبعد الصلاة تُدخل فقط إن وُجدت ملفاتها في
    content/adhkar/، وصفحة الشيخ فقط إن وُجد content/sheikh.md.

التشغيل:  python3 tools/build-index.py
مكتبة قياسية فقط.
"""

import json
import re
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent          # جذر التطبيق
CONTENT = ROOT / "content"
INVENTORY = CONTENT / "inventory.md"
OUTPUT = CONTENT / "index.json"

# ---------------------------------------------------------------------------
# الأوراد الجاهزة للقراءة — قائمة منتقاة صريحة.
# file: مسار نسبي من جذر التطبيق. draft=True ما دامت النصوص مسودات مقابلة.
# ---------------------------------------------------------------------------
AWRAD_CURATED = [
    {
        "id": "adhkar-as-sabah-wa-al-masa",
        "kind": "session",
        "title": "أذكار الصباح والمساء",
        "subtitle": "الوظيفة الزروقية كاملة بصيغتيها، بعدّاد للتكرار",
        "sessions": ["as-sabah", "al-masa"],
        "draft": True,
    },
    {
        "id": "amal-al-yawm-wa-al-layla",
        "kind": "pending",
        "title": "عمل اليوم والليلة",
        "subtitle": "من كتب الشيخ أحمد زروق",
        "status": "قيد الإعداد من كتبه",
    },
    {
        "id": "hizb-al-bahr",
        "kind": "read",
        "title": "حزب البحر",
        "subtitle": "للإمام أبي الحسن الشاذلي",
        "file": "content/awrad/hizb-al-bahr/hizb-al-bahr.md",
        "source": "من أدعية الإمام الشاذلي",
        "draft": True,
    },
    {
        "id": "hizb-al-barr",
        "kind": "read",
        "title": "حزب البر",
        "subtitle": "للإمام أبي الحسن الشاذلي، وهو الحزب الكبير",
        "file": "content/awrad/hizb-al-barr/hizb-al-barr.md",
        "source": "من أدعية الإمام الشاذلي",
        "draft": True,
    },
    {
        "id": "al-munajat-al-ataiyya",
        "kind": "read",
        "title": "المناجاة العطائية",
        "subtitle": "لابن عطاء الله السكندري، كما أثبتها الشيخ زروق في شرحه عليها",
        "file": "content/awrad/al-munajat-al-ataiyya/al-munajat.md",
        "source": "من شرح الشيخ زروق عليها بعناية نزار حمادي",
        "draft": True,
    },
    {
        "id": "al-baiyya-fi-shamail",
        "kind": "read",
        "title": "البائية في الشمائل المحمدية",
        "subtitle": "قصيدة الشيخ زروق في مدح النبي ﷺ",
        "file": "content/awrad/al-baiyya/al-baiyya.md",
        "source": "بعناية نزار حمادي",
        "draft": True,
    },
    {
        "id": "hafizat-ash-shaykh-zarruq",
        "kind": "read",
        "title": "حفيظة الشيخ زروق",
        "subtitle": "",
        "file": "content/awrad/safinat-an-naja/04-hafizat-ash-shaykh-zarruq.md",
        "source": "من سفينة النجا بعناية نزار حمادي",
        "draft": True,
    },
    {
        "id": "risalat-ash-shaykh-zarruq",
        "kind": "read",
        "title": "رسالة الشيخ زروق",
        "subtitle": "الوصايا الخمس",
        "file": "content/awrad/safinat-an-naja/02-risalat-ash-shaykh.md",
        "source": "من سفينة النجا بعناية نزار حمادي",
        "draft": True,
    },
    {
        "id": "al-wazifa-al-zarruqiyya",
        "kind": "read",
        "title": "الوظيفة الزروقية",
        "subtitle": "المتن الموحد للقراءة",
        "file": "content/awrad/al-wazifa-al-zarruqiyya/al-wazifa.md",
        "source": "مقابلة على سفينة النجا بتحقيق نزار حمادي وطبعة المقطم ونص خشيم",
        "draft": True,
    },
]

# أسماء ملفات محتملة لأذكار الصباح والمساء وبعد الصلاة في content/adhkar/
ADHKAR_EXPECTED = [
    {
        "id": "as-sabah",
        "title": "ورد الصباح — الوظيفة الزروقية",
        "candidates": ["as-sabah.md", "sabah.md", "morning.md", "adhkar-as-sabah.md"],
    },
    {
        "id": "al-masa",
        "title": "ورد المساء — الوظيفة الزروقية",
        "candidates": ["al-masa.md", "masa.md", "evening.md", "adhkar-al-masa.md"],
    },
    {
        "id": "bad-as-salah",
        "title": "أذكار بعد الصلاة",
        "candidates": [
            "bad-as-salah.md", "baad-as-salah.md",
            "after-prayer.md",
            "adhkar-baad-as-salah.md",
        ],
    },
]

# مسارات ممنوعة من الفهرس إطلاقًا: جهاز الفروق، مقدمات المحققين، المراجع.
FORBIDDEN_MARKERS = ("muqabala", "muqaddima", "content/reference/")


def warn(message):
    print(f"تحذير: {message}", file=sys.stderr)


# ---------------------------------------------------------------------------
# قراءة book.md في content/awrad/*/ — مجلدات المحتوى الجاهز فعلًا
# ---------------------------------------------------------------------------
def parse_frontmatter(text):
    """استخراج بسيط لحقول YAML الأمامية (key: "value") إن وُجدت."""
    fields = {}
    if text.startswith("---"):
        end = text.find("\n---", 3)
        if end != -1:
            for line in text[3:end].splitlines():
                match = re.match(r"^([A-Za-z_]+):\s*(.*)$", line.strip())
                if match:
                    fields[match.group(1)] = match.group(2).strip().strip('"')
    return fields


def discover_awrad_books():
    """يعيد {اسم المجلد: حقول book.md} لكل مجلد في content/awrad/ فيه book.md."""
    books = {}
    awrad_dir = CONTENT / "awrad"
    if not awrad_dir.is_dir():
        warn("مجلد content/awrad/ غير موجود")
        return books
    for book_md in sorted(awrad_dir.glob("*/book.md")):
        fields = parse_frontmatter(book_md.read_text(encoding="utf-8"))
        books[book_md.parent.name] = fields
    return books


def build_awrad(awrad_books):
    """العناصر المنتقاة التي ملفاتها موجودة فعلًا ومجلدها له book.md."""
    items = []
    for entry in AWRAD_CURATED:
        if entry.get("kind") in ("session", "pending"):
            items.append(dict(entry))
            continue
        rel = entry["file"]
        if any(marker in rel for marker in FORBIDDEN_MARKERS):
            warn(f"تخطي «{entry['title']}»: مسار ممنوع من الفهرس ({rel})")
            continue
        if not (ROOT / rel).is_file():
            warn(f"تخطي «{entry['title']}»: الملف غير موجود ({rel})")
            continue
        folder = Path(rel).parent.name
        if folder not in awrad_books:
            warn(
                f"تخطي «{entry['title']}»: لا يوجد book.md في مجلده "
                f"(content/awrad/{folder}/)"
            )
            continue
        items.append(dict(entry))
    return items


# ---------------------------------------------------------------------------
# الأذكار وصفحة الشيخ — تُدخل فقط إن وُجدت ملفاتها
# ---------------------------------------------------------------------------
def build_adhkar():
    items = []
    adhkar_dir = CONTENT / "adhkar"
    if not adhkar_dir.is_dir():
        return items
    for expected in ADHKAR_EXPECTED:
        for name in expected["candidates"]:
            if (adhkar_dir / name).is_file():
                items.append(
                    {
                        "id": expected["id"],
                        "title": expected["title"],
                        "file": f"content/adhkar/{name}",
                    }
                )
                break
    return items


def build_sheikh():
    if (CONTENT / "sheikh.md").is_file():
        return {"file": "content/sheikh.md"}
    return None


# ---------------------------------------------------------------------------
# جدول الجرد في content/inventory.md
# الأعمدة: # | الكتاب | المؤلف | المحقق / العناية | الدار / الطبعة |
#          صفحات | نوع الملف | التصنيف | تحقيق نزار حمادي | الأولوية
# ---------------------------------------------------------------------------
def book_status(book_id, priority):
    if book_id == 7:  # سفينة النجا — الوحيدة الجاهزة للقراءة
        return "جاهز للقراءة"
    if priority.startswith("مقابلة") or priority.startswith("مكررة"):
        return "للمقابلة"
    if priority.startswith("مرجع"):
        return "مرجع"
    return "قيد التحويل"


def parse_inventory():
    if not INVENTORY.is_file():
        warn("ملف الجرد content/inventory.md غير موجود")
        return []
    books = []
    row_re = re.compile(r"^\|\s*(\d+)\s*\|(.*)\|\s*$")
    for line in INVENTORY.read_text(encoding="utf-8").splitlines():
        match = row_re.match(line.strip())
        if not match:
            continue
        cells = [cell.strip() for cell in match.group(2).split("|")]
        if len(cells) != 9:
            warn(f"صف جرد غير مكتمل الأعمدة ({len(cells)}): {line.strip()[:80]}")
            continue
        (title, author, editor, publisher, pages,
         _file_type, category, hammadi, priority) = cells
        book_id = int(match.group(1))
        try:
            pages_int = int(pages)
            pages_label = f"{pages_int} صفحة"
        except ValueError:
            # مخطوطات تُقاس بالصور: «43 صورة» — نحتفظ باللفظ كما في الجرد
            m = re.match(r"^(\d+)\s+(.+)$", pages)
            if m:
                pages_int = int(m.group(1))
                pages_label = pages
            else:
                warn(f"عدد صفحات غير رقمي للكتاب رقم {book_id}: {pages!r}")
                pages_int = 0
                pages_label = ""
        books.append(
            {
                "id": book_id,
                "title": title,
                "author": author,
                "editor": editor,
                "publisher": publisher,
                "pages": pages_int,
                "pages_label": pages_label,
                "category": category,  # كما في الجرد حرفيًا
                "hammadi": hammadi.replace("*", "").strip() == "نعم",
                "status": book_status(book_id, priority),
            }
        )
    books.sort(key=lambda book: book["id"])
    return books


# ---------------------------------------------------------------------------
def main():
    awrad_books = discover_awrad_books()
    index = {
        "generated": date.today().isoformat(),
        "awrad": build_awrad(awrad_books),
        "adhkar": build_adhkar(),
        "books": parse_inventory(),
        "sheikh": build_sheikh(),
    }
    OUTPUT.write_text(
        json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"كُتب {OUTPUT.relative_to(ROOT)}")
    print(f"  مجلدات أوراد فيها book.md: {len(awrad_books)} "
          f"({', '.join(sorted(awrad_books))})")
    print(f"  مداخل تبويب الأوراد: {len(index['awrad'])}")
    print(f"  أذكار: {len(index['adhkar'])}")
    print(f"  كتب الجرد: {len(index['books'])}")
    print(f"  صفحة الشيخ: {'موجودة' if index['sheikh'] else 'غير موجودة بعد'}")


if __name__ == "__main__":
    main()
