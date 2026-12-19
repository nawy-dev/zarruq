/*
 * prayer.js — حساب مواقيت الصلاة والقبلة محليًا، بلا شبكة وبلا مكتبات.
 * لتطبيق زروق.
 *
 * حدود الدقة (اقرأها قبل الاعتماد على النتائج):
 * - خوارزمية فلكية قياسية مبسّطة: موضع الشمس بسلسلة مختصرة
 *   (الميل الشمسي + معادلة الزمن)، وانكسار جوي ثابت 0.833° للشروق/المغرب.
 * - الدقة المتوقعة في العروض المعتدلة: نحو ±1–3 دقائق عن التقاويم الرسمية.
 *   أسباب الفرق: التقريب لأقرب دقيقة هنا (بعض التقاويم تضيف دقائق احتياط
 *   أو تُقرّب لأعلى)، وعدم احتساب ارتفاع المكان عن سطح البحر، واختلاف
 *   زوايا الطرق نفسها.
 * - لا يغني هذا عن التقويم الرسمي المحلي ولا عن أذان المسجد؛ هو تقدير
 *   حسابي للعرض داخل التطبيق.
 * - الإزاحة الزمنية (tzOffsetHours) مسؤولية المستدعي، بما فيها التوقيت
 *   الصيفي إن وُجد؛ لا تُستنتج من خط الطول.
 * - خطوط العرض العالية: إن لم تبلغ الشمس زاوية الفجر/العشاء قُدّر الوقت
 *   بنسبة الزاوية من طول الليل (طريقة Angle-Based) ووُسم estimated:true.
 *   وإن لم تشرق الشمس أو لم تغرب أصلًا (ليل/نهار قطبي) كانت القيم المعتمدة
 *   عليها null صراحة، لا رقمًا مختلقًا.
 *
 * الاستعمال:
 *   PrayerTimes.compute('2026-12-19', 24.7136, 46.6753, 3)          // أم القرى، عصر مثل
 *   PrayerTimes.compute(date, lat, lng, tz, 'egyptian', 2)           // طريقة + عصر مثلين
 *   PrayerTimes.qibla(24.7136, 46.6753)                              // درجات من الشمال
 *   PrayerTimes.nextPrayer(new Date(), lat, lng, tz, 'makkah', 1)
 *
 * في المتصفح: كائن عالمي PrayerTimes. في Node: module.exports أيضًا.
 */
(function (global) {
  'use strict';

  // ---------- ثوابت ----------
  var KAABA = { lat: 21.4225, lng: 39.8262 }; // الكعبة المشرفة
  var SUNRISE_ANGLE = 0.833; // انكسار جوي + نصف قطر قرص الشمس
  var DUHA_AFTER_SUNRISE_MIN = 15; // بداية الضحى اصطلاحًا بعد الشروق (الإشراق)

  // طرق الحساب: زاوية الفجر، وزاوية العشاء أو دقائق بعد المغرب
  var METHODS = {
    makkah:   { nameAr: 'أم القرى',                 fajrAngle: 18.5, ishaMinutes: 90 },
    mwl:      { nameAr: 'رابطة العالم الإسلامي',    fajrAngle: 18,   ishaAngle: 17 },
    egyptian: { nameAr: 'الهيئة المصرية العامة للمساحة', fajrAngle: 19.5, ishaAngle: 17.5 },
    isna:     { nameAr: 'إسنا — أمريكا الشمالية',   fajrAngle: 15,   ishaAngle: 15 }
  };
  var METHOD_ALIASES = {
    ummalqura: 'makkah', 'umm-al-qura': 'makkah', makkah: 'makkah',
    mwl: 'mwl', muslimworldleague: 'mwl',
    egyptian: 'egyptian', egypt: 'egyptian',
    isna: 'isna', northamerica: 'isna'
  };

  var NAMES_AR = {
    fajr: 'الفجر', sunrise: 'الشروق', duha: 'الضحى', dhuhr: 'الظهر',
    asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء',
    midnight: 'منتصف الليل', lastThird: 'الثلث الأخير'
  };

  // ---------- رياضيات زوايا ----------
  var D2R = Math.PI / 180, R2D = 180 / Math.PI;
  function sinD(d) { return Math.sin(d * D2R); }
  function cosD(d) { return Math.cos(d * D2R); }
  function tanD(d) { return Math.tan(d * D2R); }
  function asinD(x) { return Math.asin(x) * R2D; }
  function acosD(x) { return Math.acos(x) * R2D; }
  function atanD(x) { return Math.atan(x) * R2D; }
  function atan2D(y, x) { return Math.atan2(y, x) * R2D; }
  function fixAngle(a) { a = a % 360; return a < 0 ? a + 360 : a; }
  function fixHour(h) { h = h % 24; return h < 0 ? h + 24 : h; }

  // ---------- التاريخ ----------
  // يقبل 'YYYY-MM-DD' أو Date (يُؤخذ يومه المحلي) أو {year, month, day}
  function parseDate(date) {
    var y, m, d;
    if (typeof date === 'string') {
      var p = date.trim().split('-');
      if (p.length !== 3) throw new Error('date: expected YYYY-MM-DD');
      y = +p[0]; m = +p[1]; d = +p[2];
    } else if (date instanceof Date) {
      y = date.getFullYear(); m = date.getMonth() + 1; d = date.getDate();
    } else if (date && typeof date === 'object') {
      y = +date.year; m = +date.month; d = +date.day;
    } else {
      throw new Error('date: expected YYYY-MM-DD string or Date');
    }
    if (!(y > 0 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) {
      throw new Error('date: invalid calendar date');
    }
    return { year: y, month: m, day: d };
  }
  function addDays(ymd, n) {
    var dt = new Date(Date.UTC(ymd.year, ymd.month - 1, ymd.day + n));
    return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1, day: dt.getUTCDate() };
  }
  function isoDate(ymd) {
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    return ymd.year + '-' + pad(ymd.month) + '-' + pad(ymd.day);
  }
  // اليوم اليولياني لبداية اليوم (منتصف الليل) بالتوقيت العالمي
  function julianDay(y, m, d) {
    if (m <= 2) { y -= 1; m += 12; }
    var A = Math.floor(y / 100);
    var B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
  }

  // ---------- موضع الشمس ----------
  // يعيد الميل الشمسي (درجات) ومعادلة الزمن (ساعات) عند لحظة يوليانية
  function sunPosition(jd) {
    var D = jd - 2451545.0; // أيام منذ J2000
    var g = fixAngle(357.529 + 0.98560028 * D); // الشذوذ المتوسط
    var q = fixAngle(280.459 + 0.98564736 * D); // خط الطول المتوسط
    var L = fixAngle(q + 1.915 * sinD(g) + 0.020 * sinD(2 * g)); // خط الطول الظاهري
    var e = 23.439 - 0.00000036 * D; // ميل محور الأرض
    var ra = fixHour(atan2D(cosD(e) * sinD(L), cosD(L)) / 15); // المطلع المستقيم (ساعات)
    var decl = asinD(sinD(e) * sinD(L)); // الميل الشمسي
    var eqt = q / 15 - ra; // معادلة الزمن (ساعات)
    if (eqt > 12) eqt -= 24; else if (eqt < -12) eqt += 24;
    return { declination: decl, equation: eqt };
  }

  // ---------- حساب يوم واحد (ساعات محلية، قد تكون NaN) ----------
  function computeDayHours(ymd, lat, lng, tz, method, asrFactor) {
    var jDate = julianDay(ymd.year, ymd.month, ymd.day) - lng / (15 * 24);

    function midDay(t) { return fixHour(12 - sunPosition(jDate + t).equation); }
    // وقت بلوغ الشمس زاوية تحت الأفق (موجبة) أو فوقه (سالبة)؛ ccw=صباحًا
    function sunAngleTime(angle, t, ccw) {
      var decl = sunPosition(jDate + t).declination;
      var cosH = (-sinD(angle) - sinD(decl) * sinD(lat)) / (cosD(decl) * cosD(lat));
      if (cosH < -1 || cosH > 1) return NaN; // الشمس لا تبلغ هذه الزاوية اليوم
      var H = acosD(cosH) / 15;
      return midDay(t) + (ccw ? -H : H);
    }
    function asrTime(t) {
      var decl = sunPosition(jDate + t).declination;
      // إن لم ترتفع الشمس فوق الأفق أصلًا (ليل قطبي) فلا عصر يُحسب: null
      if (Math.abs(lat - decl) >= 90) return NaN;
      // ظل مثل (1) أو مثلين (2) فوق ظل الزوال
      var angle = -atanD(1 / (asrFactor + tanD(Math.abs(lat - decl))));
      return sunAngleTime(angle, t, false);
    }

    // تكراران: تقديرات أولية ثم إعادة عند الأوقات نفسها لتحسين موضع الشمس
    var times = { fajr: 5, sunrise: 6, dhuhr: 12, asr: 13, maghrib: 18, isha: 18 };
    for (var i = 0; i < 2; i++) {
      var p = {};
      for (var k in times) p[k] = times[k] / 24;
      times = {
        fajr: sunAngleTime(method.fajrAngle, p.fajr, true),
        sunrise: sunAngleTime(SUNRISE_ANGLE, p.sunrise, true),
        dhuhr: midDay(p.dhuhr),
        asr: asrTime(p.asr),
        maghrib: sunAngleTime(SUNRISE_ANGLE, p.maghrib, false),
        isha: method.ishaMinutes != null ? NaN
          : sunAngleTime(method.ishaAngle, p.isha, false)
      };
    }
    // من التوقيت الشمسي المحلي إلى ساعة الحائط
    var shift = tz - lng / 15;
    for (var key in times) if (!isNaN(times[key])) times[key] += shift;
    if (method.ishaMinutes != null && !isNaN(times.maghrib)) {
      times.isha = times.maghrib + method.ishaMinutes / 60;
    }

    // خطوط العرض العالية: تقدير بنسبة الزاوية من طول الليل، موسوم صراحة
    var estimated = {};
    if (!isNaN(times.sunrise) && !isNaN(times.maghrib)) {
      var night = fixHour(times.sunrise - times.maghrib); // الغروب ← الشروق
      var fajrPortion = (method.fajrAngle / 60) * night;
      if (isNaN(times.fajr) || fixHour(times.sunrise - times.fajr) > fajrPortion) {
        times.fajr = times.sunrise - fajrPortion;
        estimated.fajr = true;
      }
      if (method.ishaAngle != null) {
        var ishaPortion = (method.ishaAngle / 60) * night;
        if (isNaN(times.isha) || fixHour(times.isha - times.maghrib) > ishaPortion) {
          times.isha = times.maghrib + ishaPortion;
          estimated.isha = true;
        }
      }
    }
    return { hours: times, estimated: estimated };
  }

  // ---------- تنسيق ----------
  // ساعات (قد تتجاوز 24 أو تقل عن 0) ← {time:'HH:MM', minutes, dayOffset}
  // minutes: دقائق من منتصف الليل (0–1439) مطابقة للساعة المعروضة،
  // وdayOffset يبيّن إن كان الوقت فعليًا في اليوم التالي/السابق.
  function formatHours(hours, estimated) {
    if (hours == null || isNaN(hours)) return null;
    var total = Math.round(hours * 60);
    var dayOffset = Math.floor(total / 1440);
    var minutes = total - dayOffset * 1440;
    var hh = Math.floor(minutes / 60), mm = minutes % 60;
    return {
      time: (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm,
      minutes: minutes,
      dayOffset: dayOffset,
      estimated: !!estimated
    };
  }

  function resolveMethod(method) {
    if (method == null) return 'makkah';
    var key = METHOD_ALIASES[String(method).toLowerCase().replace(/\s+/g, '')];
    if (!key) throw new Error('method: unknown "' + method + '" (makkah|mwl|egyptian|isna)');
    return key;
  }
  function resolveAsr(asrFactor) {
    if (asrFactor == null) return 1;
    if (asrFactor === 1 || asrFactor === '1') return 1;
    if (asrFactor === 2 || asrFactor === '2') return 2;
    throw new Error('asrFactor: expected 1 (مثل) or 2 (مثلين)');
  }
  function checkCoords(lat, lng, tz) {
    if (!(lat >= -90 && lat <= 90)) throw new RangeError('lat: expected -90..90');
    if (!(lng >= -180 && lng <= 180)) throw new RangeError('lng: expected -180..180');
    if (tz != null && !(tz >= -12 && tz <= 14)) throw new RangeError('tzOffsetHours: expected -12..14');
  }

  // ---------- الواجهة ----------
  // compute(date, lat, lng, tzOffsetHours, method='makkah', asrFactor=1)
  // يعيد {date, method, methodAr, asrFactor, times:{fajr:{time,minutes,
  // dayOffset,estimated}|null, ...}, fajr:'HH:MM'|null, ...} والثانية
  // اختصار نصي لكل وقت. الأوقات: فجر، شروق، ضحى، ظهر، عصر، مغرب، عشاء،
  // منتصف الليل، الثلث الأخير.
  function compute(date, lat, lng, tzOffsetHours, method, asrFactor) {
    var ymd = parseDate(date);
    lat = +lat; lng = +lng; tzOffsetHours = +tzOffsetHours;
    checkCoords(lat, lng, tzOffsetHours);
    var methodKey = resolveMethod(method);
    var factor = resolveAsr(asrFactor);
    var m = METHODS[methodKey];

    var today = computeDayHours(ymd, lat, lng, tzOffsetHours, m, factor);
    var h = today.hours, est = today.estimated;

    // الليل الشرعي هنا: من المغرب إلى فجر اليوم التالي.
    // منتصف الليل = منتصفه، والثلث الأخير يبدأ بعد ثلثيه.
    var tomorrow = computeDayHours(addDays(ymd, 1), lat, lng, tzOffsetHours, m, factor);
    var midnight = NaN, lastThird = NaN, nightEst = false;
    if (!isNaN(h.maghrib) && !isNaN(tomorrow.hours.fajr)) {
      var nightLen = (tomorrow.hours.fajr + 24) - h.maghrib;
      if (nightLen > 0 && nightLen < 24) {
        midnight = h.maghrib + nightLen / 2;
        lastThird = h.maghrib + (2 * nightLen) / 3;
        nightEst = !!(est.fajr || tomorrow.estimated.fajr);
      }
    }

    var raw = {
      fajr: [h.fajr, est.fajr],
      sunrise: [h.sunrise, false],
      duha: [isNaN(h.sunrise) ? NaN : h.sunrise + DUHA_AFTER_SUNRISE_MIN / 60, false],
      dhuhr: [h.dhuhr, false],
      asr: [h.asr, false],
      maghrib: [h.maghrib, false],
      isha: [h.isha, est.isha],
      midnight: [midnight, nightEst],
      lastThird: [lastThird, nightEst]
    };

    var result = {
      date: isoDate(ymd), lat: lat, lng: lng, tzOffsetHours: tzOffsetHours,
      method: methodKey, methodAr: m.nameAr, asrFactor: factor,
      times: {}, estimated: []
    };
    for (var name in raw) {
      var entry = formatHours(raw[name][0], raw[name][1]);
      result.times[name] = entry;
      result[name] = entry ? entry.time : null; // اختصار نصي
      if (entry && entry.estimated) result.estimated.push(name);
    }
    return result;
  }

  // اتجاه القبلة: درجات من الشمال باتجاه عقارب الساعة (0=شمال، 90=شرق)
  function qibla(lat, lng) {
    lat = +lat; lng = +lng;
    checkCoords(lat, lng, null);
    var dLng = KAABA.lng - lng;
    var angle = atan2D(sinD(dLng),
      cosD(lat) * tanD(KAABA.lat) - sinD(lat) * cosD(dLng));
    return fixAngle(angle);
  }

  // الصلاة التالية (الفجر/الظهر/العصر/المغرب/العشاء؛ الشروق ليس صلاة).
  // nextPrayer(now: Date, lat, lng, tzOffsetHours, method, asrFactor)
  // تُحوَّل لحظة now إلى ساعة الحائط في الإزاحة المعطاة، فلا تعتمد على
  // منطقة جهاز المستخدم. يعيد {name, nameAr, time, minutes, dayOffset,
  // inMinutes} أو null إن تعذّر الحساب (ليل/نهار قطبي).
  function nextPrayer(now, lat, lng, tzOffsetHours, method, asrFactor) {
    if (!(now instanceof Date)) throw new Error('nextPrayer: now must be a Date');
    var tz = +tzOffsetHours;
    var local = new Date(now.getTime() + tz * 3600000); // اقرأ حقوله بـ UTC
    var ymd = { year: local.getUTCFullYear(), month: local.getUTCMonth() + 1, day: local.getUTCDate() };
    var nowMinutes = local.getUTCHours() * 60 + local.getUTCMinutes() + local.getUTCSeconds() / 60;
    var order = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

    for (var offset = 0; offset <= 1; offset++) {
      var day = compute(isoDate(addDays(ymd, offset)), lat, lng, tz, method, asrFactor);
      for (var i = 0; i < order.length; i++) {
        var t = day.times[order[i]];
        if (!t) continue;
        var abs = offset * 1440 + t.dayOffset * 1440 + t.minutes;
        if (abs > nowMinutes) {
          return {
            name: order[i], nameAr: NAMES_AR[order[i]], time: t.time,
            minutes: t.minutes, dayOffset: offset + t.dayOffset,
            inMinutes: Math.round(abs - nowMinutes)
          };
        }
      }
    }
    return null;
  }

  var PrayerTimes = {
    compute: compute,
    qibla: qibla,
    nextPrayer: nextPrayer,
    METHODS: METHODS,
    NAMES_AR: NAMES_AR,
    KAABA: KAABA
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PrayerTimes;
  global.PrayerTimes = PrayerTimes;
})(typeof globalThis !== 'undefined' ? globalThis : this);
