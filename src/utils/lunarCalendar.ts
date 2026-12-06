export interface LunarDate {
  day: number;
  month: number;
  year: number;
  leap: boolean;
}

export interface HolidayInfo {
  date: string; // YYYY-MM-DD (Solar)
  name: string;
  isLunar: boolean;
  isCompensatory: boolean;
  originalDate?: string;
  lunarLabel: string;
}

const PI = Math.PI;
const VN_TIMEZONE = 7;

function intPart(d: number): number {
  return Math.floor(d);
}

/**
 * Compute Julian Day Number from solar date (dd/mm/yyyy)
 */
export function jdFromDate(dd: number, mm: number, yy: number): number {
  const a = intPart((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd =
    dd +
    intPart((153 * m + 2) / 5) +
    365 * y +
    intPart(y / 4) -
    intPart(y / 100) +
    intPart(y / 400) -
    32045;
  if (jd < 2299161) {
    jd = dd + intPart((153 * m + 2) / 5) + 365 * y + intPart(y / 4) - 32083;
  }
  return jd;
}

/**
 * Convert Julian Day Number back to Solar date (dd, mm, yy)
 */
export function jdToDate(jd: number): { day: number; month: number; year: number } {
  let a: number;
  let b: number;
  let c: number;
  if (jd > 2299160) {
    a = jd + 32044;
    b = intPart((4 * a + 3) / 146097);
    c = a - intPart((b * 146097) / 4);
  } else {
    b = 0;
    c = jd + 32082;
  }
  const d = intPart((4 * c + 3) / 1461);
  const e = c - intPart((1461 * d) / 4);
  const m = intPart((5 * e + 2) / 153);
  const day = e - intPart((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * intPart(m / 10);
  const year = b * 100 + d - 4800 + intPart(m / 10);
  return { day, month, year };
}

/**
 * Compute the time of the k-th new moon after Jan 1, 1900 (Ho Ngoc Duc algorithm)
 */
function newMoon(k: number): number {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = PI / 180;
  let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 -= 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  C1 -= 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 += 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
  C1 -= 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
  C1 -= 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 += 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  let deltat: number;
  if (T < -11) {
    deltat = 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3;
  } else {
    deltat = -0.000278 + 0.000265 * T + 0.000262 * T2;
  }
  return Jd1 + C1 - deltat;
}

function getNewMoonDay(k: number, timeZone = VN_TIMEZONE): number {
  return intPart(newMoon(k) + 0.5 + timeZone / 24);
}

/**
 * Sun longitude at midnight local time (0..11 solar term index)
 */
function sunLongitude(jdn: number): number {
  const T = (jdn - 2451545.0) / 36525;
  const T2 = T * T;
  const dr = PI / 180;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  let L = L0 + DL;
  L *= dr;
  L -= PI * 2 * intPart(L / (PI * 2));
  return L;
}

function getSunLongitude(dayNumber: number, timeZone = VN_TIMEZONE): number {
  return intPart((sunLongitude(dayNumber - 0.5 - timeZone / 24) / PI) * 6);
}

function getLunarMonth11(yy: number, timeZone = VN_TIMEZONE): number {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = intPart(off / 29.530588853);
  let nm = getNewMoonDay(k, timeZone);
  const sunLong = getSunLongitude(nm, timeZone);
  if (sunLong >= 9) {
    nm = getNewMoonDay(k - 1, timeZone);
  }
  return nm;
}

function getLeapMonthOffset(a11: number, timeZone = VN_TIMEZONE): number {
  const k = intPart((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last = 0;
  let i = 1;
  let arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  do {
    last = arc;
    i++;
    arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  } while (arc !== last && i < 14);
  return i - 1;
}

/**
 * Convert Solar Date (dd, mm, yyyy) -> Vietnamese Lunar Date (GMT+7)
 */
export function solarToLunar(
  dd: number,
  mm: number,
  yy: number,
  timeZone = VN_TIMEZONE
): LunarDate {
  const dayNumber = jdFromDate(dd, mm, yy);
  const k = intPart((dayNumber - 2415021.076998695) / 29.530588853);
  let monthStart = getNewMoonDay(k + 1, timeZone);
  if (monthStart > dayNumber) {
    monthStart = getNewMoonDay(k, timeZone);
  }
  let a11 = getLunarMonth11(yy, timeZone);
  let b11 = a11;
  let lunarYear: number;
  if (a11 >= monthStart) {
    lunarYear = yy;
    a11 = getLunarMonth11(yy - 1, timeZone);
  } else {
    lunarYear = yy + 1;
    b11 = getLunarMonth11(yy + 1, timeZone);
  }
  const lunarDay = dayNumber - monthStart + 1;
  const diff = intPart((monthStart - a11) / 29);
  let lunarLeap = false;
  let lunarMonth = diff + 11;
  if (b11 - a11 > 365) {
    const leapMonthDiff = getLeapMonthOffset(a11, timeZone);
    if (diff >= leapMonthDiff) {
      lunarMonth = diff + 10;
      if (diff === leapMonthDiff) {
        lunarLeap = true;
      }
    }
  }
  if (lunarMonth > 12) {
    lunarMonth -= 12;
  }
  if (lunarMonth >= 11 && diff < 4) {
    lunarYear -= 1;
  }
  return {
    day: lunarDay,
    month: lunarMonth,
    year: lunarYear,
    leap: lunarLeap,
  };
}

/**
 * Convert Vietnamese Lunar Date -> Solar Date (GMT+7)
 */
export function lunarToSolar(
  lunarDay: number,
  lunarMonth: number,
  lunarYear: number,
  lunarLeap = false,
  timeZone = VN_TIMEZONE
): { day: number; month: number; year: number } {
  let a11: number;
  let b11: number;
  if (lunarMonth < 11) {
    a11 = getLunarMonth11(lunarYear - 1, timeZone);
    b11 = getLunarMonth11(lunarYear, timeZone);
  } else {
    a11 = getLunarMonth11(lunarYear, timeZone);
    b11 = getLunarMonth11(lunarYear + 1, timeZone);
  }
  const k = intPart(0.5 + (a11 - 2415021.076998695) / 29.530588853);
  let off = lunarMonth - 11;
  if (off < 0) {
    off += 12;
  }
  if (b11 - a11 > 365) {
    const leapOff = getLeapMonthOffset(a11, timeZone);
    let leapMonth = leapOff - 2;
    if (leapMonth < 0) {
      leapMonth += 12;
    }
    if (lunarLeap && lunarMonth !== leapMonth) {
      return { day: 0, month: 0, year: 0 };
    } else if (lunarLeap || off >= leapOff) {
      off += 1;
    }
  }
  const monthStart = getNewMoonDay(k + off, timeZone);
  return jdToDate(monthStart + lunarDay - 1);
}

export function formatIsoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseIsoDate(iso: string): { year: number; month: number; day: number } {
  const [y, m, d] = iso.split('-').map(Number);
  return { year: y, month: m, day: d };
}

function addDaysIso(iso: string, delta: number): string {
  const { year, month, day } = parseIsoDate(iso);
  const dt = new Date(year, month - 1, day + delta);
  return formatIsoDate(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
}

export function getDayOfWeek(iso: string): number {
  const { year, month, day } = parseIsoDate(iso);
  return new Date(year, month - 1, day).getDay(); // 0 = Sunday
}

const holidayCache = new Map<number, HolidayInfo[]>();

/**
 * Get all Vietnamese paid & observed holidays for a given Solar year,
 * including Lunar holidays (Tết Nguyên Đán, Giỗ Tổ 10/3 ÂL), fixed Solar holidays
 * (1/1, 30/4, 1/5, 27/7, 2/9, 24/11), and compensatory days off if a holiday falls on Sunday.
 */
export function getHolidaysForYear(year: number): HolidayInfo[] {
  const cached = holidayCache.get(year);
  if (cached) return cached;

  const baseEntries: Array<{
    date: string;
    name: string;
    isLunar: boolean;
    lunarLabel: string;
  }> = [];

  const pushSolar = (m: number, d: number, name: string) => {
    const lunar = solarToLunar(d, m, year);
    baseEntries.push({
      date: formatIsoDate(year, m, d),
      name,
      isLunar: false,
      lunarLabel: `${lunar.day}/${lunar.month}${lunar.leap ? ' nhuận' : ''} ÂL`,
    });
  };

  // Fixed Solar holidays
  pushSolar(1, 1, 'Tết Dương lịch');
  pushSolar(4, 30, 'Giải phóng miền Nam');
  pushSolar(5, 1, 'Quốc tế Lao động');
  pushSolar(7, 27, 'Thương binh - Liệt sĩ');
  pushSolar(9, 2, 'Quốc khánh 2/9');
  pushSolar(9, 3, 'Nghỉ Quốc khánh');
  pushSolar(11, 24, 'Ngày Văn hóa Việt Nam');

  // Lunar New Year (Tết Nguyên Đán): Giao thừa (29/30 Chạp) + Mùng 1..4 Tết
  const tet1 = lunarToSolar(1, 1, year, false);
  const tet1Iso = formatIsoDate(tet1.year, tet1.month, tet1.day);
  const giaoThuaIso = addDaysIso(tet1Iso, -1);
  const gtParsed = parseIsoDate(giaoThuaIso);
  const gtLunar = solarToLunar(gtParsed.day, gtParsed.month, gtParsed.year);

  if (gtParsed.year === year) {
    baseEntries.push({
      date: giaoThuaIso,
      name: `Tết Nguyên Đán (${gtLunar.day} Tết)`,
      isLunar: true,
      lunarLabel: `${gtLunar.day}/12 ÂL`,
    });
  }

  for (let d = 1; d <= 4; d++) {
    const s = lunarToSolar(d, 1, year, false);
    if (s.year === year) {
      baseEntries.push({
        date: formatIsoDate(s.year, s.month, s.day),
        name: `Tết Nguyên Đán (Mùng ${d})`,
        isLunar: true,
        lunarLabel: `${d}/1 ÂL`,
      });
    }
  }

  // Giỗ Tổ Hùng Vương (10/3 ÂL)
  const gioTo = lunarToSolar(10, 3, year, false);
  if (gioTo.year === year) {
    baseEntries.push({
      date: formatIsoDate(gioTo.year, gioTo.month, gioTo.day),
      name: 'Giỗ Tổ Hùng Vương',
      isLunar: true,
      lunarLabel: '10/3 ÂL',
    });
  }

  // Map occupied dates to compute compensatory days off when a holiday falls on Sunday
  const holidayMap = new Map<string, HolidayInfo>();
  for (const item of baseEntries) {
    if (!holidayMap.has(item.date)) {
      holidayMap.set(item.date, {
        ...item,
        isCompensatory: false,
      });
    }
  }

  // Sort base entries chronologically so compensatory days allocate cleanly in order
  const sortedBase = [...holidayMap.values()].sort((a, b) => a.date.localeCompare(b.date));

  for (const h of sortedBase) {
    if (getDayOfWeek(h.date) === 0) {
      // Falls on Sunday -> find next weekday not already occupied by another holiday
      let nextIso = addDaysIso(h.date, 1);
      while (holidayMap.has(nextIso) || getDayOfWeek(nextIso) === 0) {
        nextIso = addDaysIso(nextIso, 1);
      }
      const nextParsed = parseIsoDate(nextIso);
      if (nextParsed.year === year) {
        const nextLunar = solarToLunar(nextParsed.day, nextParsed.month, nextParsed.year);
        holidayMap.set(nextIso, {
          date: nextIso,
          name: `Nghỉ bù ${h.name}`,
          isLunar: h.isLunar,
          isCompensatory: true,
          originalDate: h.date,
          lunarLabel: `${nextLunar.day}/${nextLunar.month}${nextLunar.leap ? ' nhuận' : ''} ÂL`,
        });
      }
    }
  }

  const finalList = [...holidayMap.values()].sort((a, b) => a.date.localeCompare(b.date));
  holidayCache.set(year, finalList);
  return finalList;
}

export function getHolidayForDate(isoDate: string): HolidayInfo | undefined {
  const year = Number(isoDate.slice(0, 4));
  const list = getHolidaysForYear(year);
  return list.find((h) => h.date === isoDate);
}
