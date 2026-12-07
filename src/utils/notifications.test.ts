import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyAutoWorkAttendance,
  applyShiftEndOvertime,
  evaluateShiftNotificationTrigger,
  formatWeekdayList,
  sanitizeReminderDays,
  sanitizeTimeHHMM,
} from './notifications.ts';
import { migrateLegacyState } from './storage.ts';

test('sanitizeReminderDays normalizes order and removes invalid weekday values', () => {
  assert.deepEqual(sanitizeReminderDays([0, 6, 1, 1, 9, -1]), [1, 6, 0]);
  assert.deepEqual(sanitizeReminderDays(undefined), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(sanitizeReminderDays([]), []);
});

test('formatWeekdayList renders readable Vietnamese weekday labels', () => {
  assert.equal(formatWeekdayList([1, 2, 3, 4, 5, 6]), 'T2 – T7');
  assert.equal(formatWeekdayList([1, 2, 3, 4, 5]), 'T2 – T6');
  assert.equal(formatWeekdayList([0, 1, 2, 3, 4, 5, 6]), 'Cả tuần');
  assert.equal(formatWeekdayList([1, 3, 5]), 'T2, T4, T6');
  assert.equal(formatWeekdayList([]), 'Chưa chọn thứ');
});

test('sanitizeTimeHHMM validates HH:mm boundaries cleanly', () => {
  assert.equal(sanitizeTimeHHMM('07:30', '08:00'), '07:30');
  assert.equal(sanitizeTimeHHMM('25:99', '08:00'), '08:00');
  assert.equal(sanitizeTimeHHMM('abc', '17:00'), '17:00');
});

test('evaluateShiftNotificationTrigger triggers start during shift and end after shift on active days', () => {
  const general = {
    reminderEnabled: true,
    reminderDays: [1, 2, 3, 4, 5, 6], // T2 - T7
    shiftStartTime: '08:00',
    shiftEndTime: '17:00',
  };

  // Monday 08:05, nothing logged yet -> 'start'
  const mondayMorning = new Date(2026, 2, 2, 8, 5); // Mon 2026-03-02
  assert.equal(
    evaluateShiftNotificationTrigger({
      now: mondayMorning,
      todayIso: '2026-03-02',
      general,
      todayRecord: undefined,
      lastStartSentDate: null,
      lastEndSentDate: null,
    }),
    'start'
  );

  // Monday 08:05, already logged work -> null
  assert.equal(
    evaluateShiftNotificationTrigger({
      now: mondayMorning,
      todayIso: '2026-03-02',
      general,
      todayRecord: { date: '2026-03-02', workDays: 1, shift: 'day' },
      lastStartSentDate: null,
      lastEndSentDate: null,
    }),
    null
  );

  // Monday 17:05 -> 'end' prompt asking OT hours
  const mondayEvening = new Date(2026, 2, 2, 17, 5);
  assert.equal(
    evaluateShiftNotificationTrigger({
      now: mondayEvening,
      todayIso: '2026-03-02',
      general,
      todayRecord: { date: '2026-03-02', workDays: 1, shift: 'day' },
      lastStartSentDate: '2026-03-02',
      lastEndSentDate: null,
    }),
    'end'
  );

  // Sunday (day 0) not in reminderDays -> null
  const sundayMorning = new Date(2026, 2, 8, 9, 0);
  assert.equal(
    evaluateShiftNotificationTrigger({
      now: sundayMorning,
      todayIso: '2026-03-08',
      general,
      todayRecord: undefined,
      lastStartSentDate: null,
      lastEndSentDate: null,
    }),
    null
  );
});

test('evaluateShiftNotificationTrigger supports overnight shifts correctly', () => {
  const nightConfig = {
    reminderEnabled: true,
    reminderDays: [1, 2, 3, 4, 5],
    shiftStartTime: '22:00',
    shiftEndTime: '06:00',
  };

  assert.equal(
    evaluateShiftNotificationTrigger({
      now: new Date(2026, 2, 2, 22, 10),
      todayIso: '2026-03-02',
      general: nightConfig,
      todayRecord: undefined,
      lastStartSentDate: null,
      lastEndSentDate: null,
    }),
    'start'
  );

  assert.equal(
    evaluateShiftNotificationTrigger({
      now: new Date(2026, 2, 3, 6, 15),
      todayIso: '2026-03-03',
      general: nightConfig,
      todayRecord: { date: '2026-03-03', workDays: 1, shift: 'night' },
      lastStartSentDate: null,
      lastEndSentDate: null,
    }),
    'end'
  );
});

test('applyAutoWorkAttendance creates 1 work day and clears any leave code', () => {
  const res = applyAutoWorkAttendance(
    { date: '2026-03-02', leaveCode: 'VR', note: 'Đi làm lại' },
    '2026-03-02',
    'day'
  );
  assert.equal(res.workDays, 1);
  assert.equal(res.shift, 'day');
  assert.equal(res.leaveCode, undefined);
  assert.equal(res.note, 'Đi làm lại');
});

test('applyShiftEndOvertime records weekday OT, Sunday hours, and holiday hours properly', () => {
  // Weekday without prior check-in logs both 1 workDay and 2 OT hours
  const weekday = applyShiftEndOvertime(
    undefined,
    '2026-03-02',
    2,
    { dayOfWeek: 1, isHoliday: false },
    'day'
  );
  assert.equal(weekday?.workDays, 1);
  assert.equal(weekday?.otHours, 2);

  // Choosing 0h clears otHours cleanly
  const clearedOt = applyShiftEndOvertime(
    { date: '2026-03-02', workDays: 1, shift: 'day', otHours: 2 },
    '2026-03-02',
    0,
    { dayOfWeek: 1, isHoliday: false },
    'day'
  );
  assert.equal(clearedOt?.workDays, 1);
  assert.equal(clearedOt?.otHours, undefined);

  // Sunday saves sundayHours
  const sunday = applyShiftEndOvertime(
    undefined,
    '2026-03-08',
    8,
    { dayOfWeek: 0, isHoliday: false },
    'day'
  );
  assert.equal(sunday?.sundayHours, 8);
  assert.equal(sunday?.workDays, undefined);

  // Holiday saves holidayHours
  const holiday = applyShiftEndOvertime(
    undefined,
    '2026-04-30',
    8,
    { dayOfWeek: 4, isHoliday: true },
    'day'
  );
  assert.equal(holiday?.holidayHours, 8);
});

test('migrateLegacyState migrates legacy reminderTime to shiftEndTime and preserves reminderDays', () => {
  const migrated = migrateLegacyState({
    general: {
      reminderEnabled: true,
      reminderTime: '18:30',
      reminderDays: [1, 3, 5],
    },
  });

  assert.equal(migrated.general.shiftEndTime, '18:30');
  assert.deepEqual(migrated.general.reminderDays, [1, 3, 5]);
});
