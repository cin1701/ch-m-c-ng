import test from 'node:test';
import assert from 'node:assert/strict';
import { getHolidaysForYear, lunarToSolar, solarToLunar } from './lunarCalendar';

test('solarToLunar accurately converts known Vietnamese Tết & holidays (GMT+7)', () => {
  // 2025 Tết Nguyên Đán (Mùng 1 Tết Ất Tỵ) = 2025-01-29
  const tet2025 = solarToLunar(29, 1, 2025);
  assert.deepEqual(tet2025, { day: 1, month: 1, year: 2025, leap: false });

  // 2026 Tết Nguyên Đán (Mùng 1 Tết Bính Ngọ) = 2026-02-17
  const tet2026 = solarToLunar(17, 2, 2026);
  assert.deepEqual(tet2026, { day: 1, month: 1, year: 2026, leap: false });

  // 2026 Giỗ Tổ Hùng Vương (10/3 ÂL) = 2026-04-26 (Sunday)
  const gioToSolar = lunarToSolar(10, 3, 2026, false);
  assert.deepEqual(gioToSolar, { day: 26, month: 4, year: 2026 });
});

test('getHolidaysForYear includes fixed holidays, Lunar holidays, and Sunday compensatory days', () => {
  const holidays2026 = getHolidaysForYear(2026);
  const byDate = new Map(holidays2026.map((h) => [h.date, h]));

  assert.equal(byDate.get('2026-01-01')?.name, 'Tết Dương lịch');
  assert.equal(byDate.get('2026-04-30')?.name, 'Giải phóng miền Nam');
  assert.equal(byDate.get('2026-05-01')?.name, 'Quốc tế Lao động');
  assert.equal(byDate.get('2026-07-27')?.name, 'Thương binh - Liệt sĩ');
  assert.equal(byDate.get('2026-09-02')?.name, 'Quốc khánh 2/9');
  assert.equal(byDate.get('2026-11-24')?.name, 'Ngày Văn hóa Việt Nam');

  // 2026-04-26 is Sunday (Giỗ Tổ Hùng Vương 10/3 ÂL) -> compensatory day off on Monday 2026-04-27
  assert.equal(byDate.get('2026-04-26')?.name, 'Giỗ Tổ Hùng Vương');
  assert.equal(byDate.get('2026-04-27')?.isCompensatory, true);
  assert.match(byDate.get('2026-04-27')?.name ?? '', /Nghỉ bù Giỗ Tổ Hùng Vương/);
});
