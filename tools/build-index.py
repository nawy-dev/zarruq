#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
مولّد فهرس محتوى تطبيق «زروق».

يقرأ:
  - جدول الجرد في content/inventory.md (الكتب الـ51)
  - ملفات book.md في content/awrad/*/ لمعرفة مجلدات المحتوى الجاهز فعلًا
ويكتب content/index.json الذي يقرأه التطبيق.

قواعد ثابتة:
  - عناصر تبويب «الأذكار والأوراد» قائمة منتقاة صريحة أدناه
    (AWRAD_CURATED)؛ لا يُدخل
    جهاز الفروق muqabala.md ولا مقدمات المحققين ولا محتوى reference/
    في الفهرس إطلاقًا.
  - كل عنصر منتقى يُتحقق من وجود ملفه على القرص ومن وجود book.md في
    مجلده؛ إن غاب أحدهما تُخطّي العنصر مع تحذير مطبوع.
  - أذكار الصباح والمساء (الوظيفة الزروقية) مدخل واحد بنص حمادي في
    سفينة النجا كاملًا، بلا صيغتي صبح/مساء، ومراجع الآيات بعد
    آياتها والهوامش للتعليقات فقط (أمر المستخدم 2026-12-19)
    (أمر المستخدم 2026-12-19)؛ وأذكار بعد الصلاة مدخل في التبويب
    نفسه من content/adhkar/، وصفحة الشيخ فقط إن وُجد
    content/sheikh.md.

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
# مداخل تبويب «الأذكار والأوراد» — قائمة منتقاة صريحة بترتيب عرضها.
# file: مسار نسبي من جذر التطبيق. draft=True ما دامت النصوص مسودات مقابلة.
# ---------------------------------------------------------------------------
AWRAD_CURATED = [
    {
        "id": "adhkar-as-sabah-wa-al-masa",
        "kind": "read",
        "title": "أذكار الصباح والمساء (الوظيفة الزروقية)",
        "subtitle": "",
        "file": "content/awrad/safinat-an-naja/03-al-wazifa.md",
        "source": "",
        "doneId": "adhkar-as-sabah-wa-al-masa",
        "draft": True,
    },
    {
        "id": "amal-al-yawm-wa-al-layla",
        "kind": "pending",
        "title": "عمل اليوم والليلة",
        "subtitle": "من كتبه",
        "status": "",
    },
    {
        "id": "al-wird-al-yawmi-al-asas",
        "kind": "read",
        "title": "الورد اليومي (الأساس)",
        "subtitle": "",
        "file": "content/awrad/al-wird-al-yawmi-al-asas/al-wird-al-yawmi-al-asas.md",
        "source": "المصدر: الدرر النقية في أوراد الطريقة اليسرية الصديقية الشاذلية",
        "draft": True,
    },
    {
        "id": "hizb-al-fath-as-siddiqi",
        "kind": "read",
        "title": "حزب الفتح الصديقي",
        "subtitle": "للسيد عبد الله بن محمد الصديق الغماري",
        "file": "content/awrad/hizb-al-fath-as-siddiqi/hizb-al-fath-as-siddiqi.md",
        "source": "المصدر: الدرر النقية في أوراد الطريقة اليسرية الصديقية الشاذلية",
        "draft": True,
    },
    {
        "id": "al-maarif-adh-dhawqiyya",
        "kind": "read",
        "title": "المعارف الذوقية في الوظيفة الصديقية",
        "subtitle": "",
        "file": "content/awrad/al-maarif-adh-dhawqiyya/al-maarif-adh-dhawqiyya.md",
        "source": "المصدر: الدرر النقية في أوراد الطريقة اليسرية الصديقية الشاذلية",
        "draft": True,
    },
    {
        "id": "al-musabbaat-al-ashr",
        "kind": "read",
        "title": "المسبعات العشر",
        "subtitle": "",
        "file": "content/awrad/al-musabbaat-al-ashr/al-musabbaat-al-ashr.md",
        "source": "المصدر: الدرر النقية في أوراد الطريقة اليسرية الصديقية الشاذلية",
        "draft": True,
    },
    {
        "id": "hizb-al-bahr",
        "kind": "read",
        "title": "حزب البحر",
        "subtitle": "للإمام أبي الحسن الشاذلي",
        "file": "content/awrad/hizb-al-bahr/hizb-al-bahr.md",
        "source": "المصدر: أدعية الإمام الشاذلي",
        "draft": True,
    },
    {
        "id": "hizb-al-barr",
        "kind": "read",
        "title": "حزب البر",
        "subtitle": "للإمام أبي الحسن الشاذلي، وهو الحزب الكبير",
        "file": "content/awrad/hizb-al-barr/hizb-al-barr.md",
        "source": "المصدر: الحزب الكبير، تحقيق نزار حمادي",
        "draft": True,
    },
    {
        "id": "wird-al-imam-an-nawawi",
        "kind": "read",
        "title": "ورد الإمام النووي",
        "subtitle": "للإمام يحيى بن شرف النووي",
        "file": "content/awrad/wird-al-imam-an-nawawi/wird-al-imam-an-nawawi.md",
        "source": "المصدر: ورد الإمام النووي، بمقدمة الشيخ البوطي، مكتبة الفارابي",
        "draft": True,
    },
    {
        "id": "al-munajat-al-ataiyya",
        "kind": "read",
        "title": "المناجاة العطائية",
        "subtitle": "لابن عطاء الله السكندري، كما أثبتها في شرحه عليها",
        "file": "content/awrad/al-munajat-al-ataiyya/al-munajat.md",
        "source": "المصدر: شرح المناجاة العطائية، تحقيق نزار حمادي",
        "draft": True,
    },
    {
        "id": "hawatif-al-haqaiq",
        "kind": "read",
        "title": "هواتف الحقائق",
        "subtitle": "للإمام ابن عطاء الله السكندري",
        "file": "content/awrad/hawatif-al-haqaiq/hawatif-al-haqaiq.md",
        "source": "المصدر: الدرر النقية في أوراد الطريقة اليسرية الصديقية الشاذلية",
        "draft": True,
    },
    {
        "id": "hizb-an-nasr",
        "kind": "read",
        "title": "حزب النصر",
        "subtitle": "",
        "file": "content/awrad/hizb-an-nasr/hizb-an-nasr.md",
        "source": "المصدر: الدرر النقية في أوراد الطريقة اليسرية الصديقية الشاذلية",
        "draft": True,
    },
    {
        "id": "adhkar-as-salah",
        "kind": "read",
        "title": "أذكار الصلاة",
        "subtitle": "للسيد عبد الله الصديق الغماري",
        "file": "content/awrad/adhkar-as-salah/adhkar-as-salah.md",
        "source": "المصدر: الدرر النقية في أوراد الطريقة اليسرية الصديقية الشاذلية",
        "draft": True,
    },
    {
        "id": "salawat-mukhtara",
        "kind": "read",
        "title": "مجموعة صلوات مختارة على النبي ﷺ",
        "subtitle": "",
        "file": "content/awrad/salawat-mukhtara/salawat-mukhtara.md",
        "source": "المصدر: الدرر النقية في أوراد الطريقة اليسرية الصديقية الشاذلية",
        "draft": True,
    },
    {
        "id": "manzumet-asma-allah-al-husna",
        "kind": "read",
        "title": "منظومة أسماء الله الحسنى",
        "subtitle": "لسيدي أحمد الدردير",
        "file": "content/awrad/manzumet-asma-allah-al-husna/manzumet-asma-allah-al-husna.md",
        "source": "المصدر: الدرر النقية في أوراد الطريقة اليسرية الصديقية الشاذلية",
        "draft": True,
    },
    {
        "id": "dua-al-istighatha",
        "kind": "read",
        "title": "دعاء الاستغاثة",
        "subtitle": "لسيدي محمد بن ناصر الدرعي",
        "file": "content/awrad/dua-al-istighatha/dua-al-istighatha.md",
        "source": "المصدر: الدرر النقية في أوراد الطريقة اليسرية الصديقية الشاذلية",
        "draft": True,
    },
    {
        "id": "al-baiyya-fi-shamail",
        "kind": "read",
        "title": "البائية في الشمائل المحمدية",
        "subtitle": "قصيدة في مدح النبي ﷺ",
        "file": "content/awrad/al-baiyya/al-baiyya.md",
        "source": "المصدر: البائية في الشمائل المحمدية، تحقيق نزار حمادي",
        "draft": True,
    },
    {
        "id": "hafizat-ash-shaykh-zarruq",
        "kind": "read",
        "title": "حفيظة الشيخ زروق",
        "subtitle": "",
        "file": "content/awrad/safinat-an-naja/04-hafizat-ash-shaykh-zarruq.md",
        "source": "المصدر: سفينة النجا، تحقيق نزار حمادي",
        "draft": True,
    },
    {
        "id": "risalat-ash-shaykh-zarruq",
        "kind": "read",
        "title": "رسالة الشيخ زروق",
        "subtitle": "الوصايا الخمس",
        "file": "content/awrad/safinat-an-naja/02-risalat-ash-shaykh.md",
        "source": "المصدر: سفينة النجا، تحقيق نزار حمادي",
        "draft": True,
    },
    # المتن الموحد (content/awrad/al-wazifa-al-zarruqiyya/) باقٍ في
    # المشروع بمقابلته توثيقًا داخليًا، ولا يُعرض مدخلًا مستقلًا حتى
    # لا يزدوج مع مدخل أذكار الصباح والمساء بنص حمادي (2026-12-19).
    {
        "id": "bad-as-salah",
        "kind": "read",
        "title": "أذكار بعد الصلاة",
        "subtitle": "مختارات من الوظيفة الزروقية",
        "file": "content/adhkar/bad-as-salah.md",
        "source": "المصدر: الوظيفة الزروقية",
        "doneId": "bad-as-salah",
        "draft": True,
    },
]

# ---------------------------------------------------------------------------
# خريطة الربط بين مداخل الأوراد وكتبها/شروحها في المكتبة
# (قرار المستخدم 2026-12-19: الأوراد نصوصها، وشروحها في الكتب مربوطة بها).
# المفتاح معرّف مدخل الورد، والقيمة قائمة (رقم الكتاب في الجرد، وصف
# الرابط كما يظهر للقارئ). لا رابط إلا لكتاب موجود فعلًا في الجرد؛
# يتحقق المولّد من ذلك ويتخطى أي رقم غير موجود مع تحذير.
# التوثيق الكامل ومن لم يجد شرحًا في content/awrad/AWRAD-SOURCE.md.
# ---------------------------------------------------------------------------
AWRAD_BOOK_LINKS = {
    # الوظيفة: كتابها سفينة النجا (7)، وشرحاها: الفوائد اللطيفة
    # للسجاعي مطبوعًا (8) ومخطوطًا (53)، والأنوار السنية مخطوطًا (66).
    "adhkar-as-sabah-wa-al-masa": [
        (7, "كتابها"), (8, "شرحها"), (53, "شرحها — نسخة مخطوطة"),
        (66, "شرحها — مخطوط"),
    ],
    # حزب البحر: شرحاه بتحقيق حمادي (23 و22)، وطبعة المزيدي (24)
    # ومخطوط الشرح (73) للمقابلة.
    "hizb-al-bahr": [
        (23, "شرحه"), (22, "شرحه الصغير"), (24, "شرحه — طبعة أخرى"),
        (73, "شرحه — مخطوط"),
    ],
    # حزب البر: كتابه الحزب الكبير بتحقيق حمادي (25)؛ لا شرح له في المكتبة.
    "hizb-al-barr": [(25, "كتابه")],
    # المناجاة: شرحاها بتحقيق حمادي (42 مصدر المتن، و21)؛
    # رقم 47 نسخة مكررة من 21 فلا تُربط.
    "al-munajat-al-ataiyya": [(42, "شرحها"), (21, "شرحها")],
    # البائية: كتابها في المكتبة (46).
    "al-baiyya-fi-shamail": [(46, "كتابها")],
    # الحفيظة والرسالة وأذكار بعد الصلاة: كلها من سفينة النجا (7).
    "hafizat-ash-shaykh-zarruq": [(7, "من سفينة النجا")],
    "risalat-ash-shaykh-zarruq": [(7, "من سفينة النجا")],
    "bad-as-salah": [(7, "من سفينة النجا")],
    # عمل اليوم والليلة (معلّق) وورد الإمام النووي: لا كتاب/شرح
    # مخصص لهما في الجرد، فلا رابط مخترعًا.
}

# ---------------------------------------------------------------------------
# الكتب الجاهزة للقراءة — قائمة صريحة برقم الجرد.
# الخطة والعرض في content/books/CONVERSION-PLAN.md. لا يدخل كتاب هنا
# إلا بفصول موجودة فعلًا على القرص؛ مقدمات المحققين خارج متن القراءة.
# title_vocalized: العنوان مشكولًا كما ثبت من الغلاف/المتن، أو فارغ.
# ---------------------------------------------------------------------------
BOOKS_READY = {
    7: {
        "title_vocalized": "سَفِينَةُ النَّجَا لِمَنْ إِلَى اللهِ الْتَجَأ",
        "chapters": [
            ("رسالة الشيخ إلى عبد العزيز المغراوي وعبد الملك بن سعيد",
             "content/awrad/safinat-an-naja/02-risalat-ash-shaykh.md"),
            ("متن الوظيفة الزروقية",
             "content/awrad/safinat-an-naja/03-al-wazifa.md"),
            ("حفيظة الشيخ زروق",
             "content/awrad/safinat-an-naja/04-hafizat-ash-shaykh-zarruq.md"),
        ],
    },
    46: {
        "title_vocalized": "الْبَائِيَّةُ فِي الشَّمَائِلِ الْمُحَمَّدِيَّةِ",
        "chapters": [
            ("متن البائية",
             "content/books/al-baiyya-fi-shamail/al-baiyya.md"),
        ],
    },
    44: {
        "title_vocalized": "تَحْقِيقُ الأُصُولِ",
        "chapters": [
            ("الأصول الخمسة",
             "content/books/tahqiq-al-usul/01-al-usul-al-khamsa.md"),
            ("الأول: عالم النفس",
             "content/books/tahqiq-al-usul/02-alam-an-nafs.md"),
            ("الثاني: عالم الخلق",
             "content/books/tahqiq-al-usul/03-alam-al-khalq.md"),
            ("الثالث: عالم الدنيا",
             "content/books/tahqiq-al-usul/04-alam-ad-dunya.md"),
            ("الرابع: الشيطان",
             "content/books/tahqiq-al-usul/05-ash-shaytan.md"),
            ("الخامس: في معاملة الحق",
             "content/books/tahqiq-al-usul/06-muamalat-al-haqq.md"),
        ],
    },
}

# نموذج عرض PDF أونلاين/أوفلاين (تجربة محلية، بلا نشر جديد):
# معرّف ملف Drive وحجمه بالبايت كما فُحصا 2026-12-19. لا يُضاف كتاب هنا
# إلا بقرار المستخدم في المشاركة والحقوق؛ القائمة تجريبية عمدًا.
BOOK_PDF = {
    13: {"drive_id": "183XvohFuQ6DcTA69OckMzRkG0hbFAOB-", "size": 2828845},
    46: {"drive_id": "1j1_lD8KmOPGAvPcb3s7yYwccRvIVou2v", "size": 145785},
}


def attach_pdf(books):
    for book in books:
        pdf = BOOK_PDF.get(book["id"])
        if pdf:
            book["pdf"] = dict(pdf)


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
        if entry.get("kind") == "pending":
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
        if rel.startswith("content/adhkar/"):
            items.append(dict(entry))
            continue
        if folder not in awrad_books:
            warn(
                f"تخطي «{entry['title']}»: لا يوجد book.md في مجلده "
                f"(content/awrad/{folder}/)"
            )
            continue
        items.append(dict(entry))
    return items


# ---------------------------------------------------------------------------
# صفحة الشيخ — تُدخل فقط إن وُجد ملفها
# ---------------------------------------------------------------------------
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
    if book_id in BOOKS_READY:
        return "جاهز للقراءة"
    return "في المكتبة"


def attach_reading(books):
    """يرفق بكل كتاب جاهز فصوله للقراءة، ويتحقق من وجود ملفاتها.

    كتاب ناقص فصلٌ من فصوله يعود «في المكتبة» بتحذير، فلا زر قراءة
    يقود إلى ملف غائب.
    """
    for book in books:
        ready = BOOKS_READY.get(book["id"])
        if not ready:
            continue
        chapters = []
        for title, rel in ready["chapters"]:
            if any(marker in rel for marker in FORBIDDEN_MARKERS):
                warn(f"كتاب {book['id']}: فصل بمسار ممنوع ({rel})")
                chapters = None
                break
            if not (ROOT / rel).is_file():
                warn(f"كتاب {book['id']}: ملف الفصل غير موجود ({rel})")
                chapters = None
                break
            chapters.append({"title": title, "file": rel})
        if chapters:
            book["reading"] = {
                "title_vocalized": ready.get("title_vocalized", ""),
                "chapters": chapters,
            }
        else:
            book["status"] = "في المكتبة"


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
def link_awrad_and_books(awrad, books):
    """يربط كل ورد بكتابه/شرحه في المكتبة، وكل كتاب شارح بنص ورده.

    يضيف لمدخل الورد books: [{id, title, label}] وللكتاب
    awrad: [{id, title}]، ولا يربط إلا ما هو موجود فعلًا في الطرفين.
    """
    books_by_id = {b["id"]: b for b in books}
    awrad_ids = {a["id"] for a in awrad}
    for entry in awrad:
        links = []
        for book_id, label in AWRAD_BOOK_LINKS.get(entry["id"], []):
            book = books_by_id.get(book_id)
            if book is None:
                warn(f"ربط «{entry['title']}»: الكتاب رقم {book_id} غير موجود في الجرد")
                continue
            links.append({"id": book_id, "title": book["title"], "label": label})
            book.setdefault("awrad", [])
            if not any(w["id"] == entry["id"] for w in book["awrad"]):
                book["awrad"].append({"id": entry["id"], "title": entry["title"]})
        if links:
            entry["books"] = links
    for wird_id in AWRAD_BOOK_LINKS:
        if wird_id not in awrad_ids:
            warn(f"خريطة الربط: مدخل الورد «{wird_id}» غير موجود في الفهرس")


def main():
    awrad_books = discover_awrad_books()
    awrad = build_awrad(awrad_books)
    books = parse_inventory()
    attach_reading(books)
    attach_pdf(books)
    link_awrad_and_books(awrad, books)
    index = {
        "generated": date.today().isoformat(),
        "awrad": awrad,
        "books": books,
        "sheikh": build_sheikh(),
    }
    OUTPUT.write_text(
        json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"كُتب {OUTPUT.relative_to(ROOT)}")
    print(f"  مجلدات أوراد فيها book.md: {len(awrad_books)} "
          f"({', '.join(sorted(awrad_books))})")
    print(f"  مداخل تبويب الأذكار والأوراد: {len(index['awrad'])}")
    print(f"  كتب الجرد: {len(index['books'])}")
    print(f"  صفحة الشيخ: {'موجودة' if index['sheikh'] else 'غير موجودة بعد'}")


if __name__ == "__main__":
    main()
