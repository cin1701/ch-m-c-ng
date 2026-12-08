import {
  DayRecord,
  DEFAULT_REMINDER_DAYS,
  GeneralConfig,
  ShiftType,
} from '../types/attendance';

export type ShiftNotificationKind = 'start' | 'end';

export interface WeekdayOption {
  day: number; // 0 = Sun, 1 = Mon ... 6 = Sat
  shortLabel: string;
  fullLabel: string;
}

export const WEEKDAY_OPTIONS: WeekdayOption[] = [
  { day: 1, shortLabel: 'T2', fullLabel: 'Thứ 2' },
  { day: 2, shortLabel: 'T3', fullLabel: 'Thứ 3' },
  { day: 3, shortLabel: 'T4', fullLabel: 'Thứ 4' },
  { day: 4, shortLabel: 'T5', fullLabel: 'Thứ 5' },
  { day: 5, shortLabel: 'T6', fullLabel: 'Thứ 6' },
  { day: 6, shortLabel: 'T7', fullLabel: 'Thứ 7' },
  { day: 0, shortLabel: 'CN', fullLabel: 'Chủ nhật' },
];

const WEEKDAY_ORDER: Record<number, number> = {
  1: 0,
  2: 1,
  3: 2,
  4: 3,
  5: 4,
  6: 5,
  0: 6,
};

export function sanitizeTimeHHMM(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  const match = /^(\d{2}):(\d{2})$/.exec(trimmed);
  if (!match) return fallback;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return fallback;
  }
  return trimmed;
}

export function parseTimeToMinutes(hhmm: string): number {
  const safe = sanitizeTimeHHMM(hhmm, '08:00');
  const [hStr, mStr] = safe.split(':');
  return Number(hStr) * 60 + Number(mStr);
}

export function sanitizeReminderDays(raw: unknown): number[] {
  if (!Array.isArray(raw)) {
    return [...DEFAULT_REMINDER_DAYS];
  }
  const seen = new Set<number>();
  for (const item of raw) {
    const n = Number(item);
    if (Number.isInteger(n) && n >= 0 && n <= 6) {
      seen.add(n);
    }
  }
  return Array.from(seen).sort((a, b) => WEEKDAY_ORDER[a] - WEEKDAY_ORDER[b]);
}

export function formatWeekdayList(days: number[]): string {
  const ordered = sanitizeReminderDays(days);
  if (ordered.length === 0) return 'Chưa chọn thứ';
  if (ordered.length === 7) return 'Cả tuần';
  if (
    ordered.length === 6 &&
    [1, 2, 3, 4, 5, 6].every((d) => ordered.includes(d))
  ) {
    return 'T2 – T7';
  }
  if (
    ordered.length === 5 &&
    [1, 2, 3, 4, 5].every((d) => ordered.includes(d))
  ) {
    return 'T2 – T6';
  }
  return ordered
    .map((d) => WEEKDAY_OPTIONS.find((opt) => opt.day === d)?.shortLabel ?? '')
    .filter(Boolean)
    .join(', ');
}

export interface EvaluateNotificationInput {
  now: Date;
  todayIso: string;
  general: Pick<
    GeneralConfig,
    'reminderEnabled' | 'reminderDays' | 'shiftStartTime' | 'shiftEndTime'
  >;
  todayRecord: DayRecord | undefined;
  lastStartSentDate: string | null;
  lastEndSentDate: string | null;
}

export function evaluateShiftNotificationTrigger({
  now,
  todayIso,
  general,
  todayRecord,
  lastStartSentDate,
  lastEndSentDate,
}: EvaluateNotificationInput): ShiftNotificationKind | null {
  if (!general.reminderEnabled) return null;

  const activeDays = sanitizeReminderDays(general.reminderDays);
  if (!activeDays.includes(now.getDay())) return null;

  const nowMins = now.getHours() * 60 + now.getMinutes();
  const startMins = parseTimeToMinutes(general.shiftStartTime);
  const endMins = parseTimeToMinutes(general.shiftEndTime);

  const hasWorkOrLeave = Boolean(
    (todayRecord?.workDays && todayRecord.workDays > 0) || todayRecord?.leaveCode
  );
  const hasAnyOvertime = Boolean(
    (todayRecord?.otHours && todayRecord.otHours > 0) ||
      (todayRecord?.sundayHours && todayRecord.sundayHours > 0) ||
      (todayRecord?.holidayHours && todayRecord.holidayHours > 0)
  );

  // Daytime shift (e.g. 08:00 -> 17:00)
  if (startMins < endMins) {
    if (nowMins >= endMins && !hasAnyOvertime && lastEndSentDate !== todayIso) {
      return 'end';
    }
    if (
      nowMins >= startMins &&
      nowMins < endMins &&
      !hasWorkOrLeave &&
      lastStartSentDate !== todayIso
    ) {
      return 'start';
    }
    return null;
  }

  // Overnight shift (e.g. 22:00 -> 06:00)
  if (startMins > endMins) {
    if (nowMins >= endMins && nowMins < startMins && !hasAnyOvertime && lastEndSentDate !== todayIso) {
      return 'end';
    }
    if (nowMins >= startMins && !hasWorkOrLeave && lastStartSentDate !== todayIso) {
      return 'start';
    }
    return null;
  }

  // Edge case where start and end match
  if (nowMins === startMins && !hasWorkOrLeave && lastStartSentDate !== todayIso) {
    return 'start';
  }
  return null;
}

export function applyAutoWorkAttendance(
  existing: DayRecord | undefined,
  date: string,
  shift: ShiftType = 'day'
): DayRecord {
  const next: DayRecord = {
    ...(existing ?? { date }),
    date,
    workDays: existing?.workDays && existing.workDays > 0 ? existing.workDays : 1,
    shift,
  };
  delete next.leaveCode;
  return next;
}

export function applyShiftEndOvertime(
  existing: DayRecord | undefined,
  date: string,
  hours: number,
  meta: { dayOfWeek: number; isHoliday: boolean },
  shift?: ShiftType
): DayRecord | null {
  const sanitizedHours = Math.max(0, Math.min(24, Math.round(hours * 100) / 100));
  const activeShift: ShiftType = shift ?? existing?.shift ?? 'day';

  const next: DayRecord = {
    ...(existing ?? { date }),
    date,
  };

  if (meta.isHoliday) {
    if (sanitizedHours > 0) {
      next.holidayHours = sanitizedHours;
      next.holidayShift = existing?.holidayShift ?? activeShift;
    } else {
      delete next.holidayHours;
      delete next.holidayShift;
    }
  } else if (meta.dayOfWeek === 0) {
    if (sanitizedHours > 0) {
      next.sundayHours = sanitizedHours;
      next.sundayShift = existing?.sundayShift ?? activeShift;
    } else {
      delete next.sundayHours;
      delete next.sundayShift;
    }
  } else {
    if (sanitizedHours > 0) {
      next.otHours = sanitizedHours;
      next.otShift = existing?.otShift ?? activeShift;
      if (!next.workDays && !next.leaveCode) {
        next.workDays = 1;
        next.shift = activeShift;
      }
    } else {
      delete next.otHours;
      delete next.otShift;
    }
  }

  if (
    !next.workDays &&
    !next.otHours &&
    !next.sundayHours &&
    !next.holidayHours &&
    !next.leaveCode &&
    !next.note
  ) {
    return null;
  }

  return next;
}

export const ANDROID_SHIFT_CHANNEL_ID = 'so_cham_cong_shift_v2';

export type NotificationPermissionStatus = 'granted' | 'denied' | 'default' | 'unsupported';

export interface DevicePermissionsStatus {
  notification: NotificationPermissionStatus;
  storagePersisted: boolean | null;
  exactAlarm: 'granted' | 'denied' | 'prompt' | 'n/a';
  isNativeAndroid: boolean;
}

export interface CapacitorLocalNotificationsPlugin {
  requestPermissions?: () => Promise<{ display?: string }>;
  checkPermissions?: () => Promise<{ display?: string }>;
  checkExactNotificationSetting?: () => Promise<{ exact_alarm?: string }>;
  changeExactNotificationSetting?: () => Promise<{ exact_alarm?: string }>;
  createChannel?: (channel: {
    id: string;
    name: string;
    description?: string;
    importance?: number;
    visibility?: number;
    vibration?: boolean;
    sound?: string;
  }) => Promise<void>;
  getPending?: () => Promise<{ notifications: Array<{ id: number }> }>;
  cancel?: (opts: { notifications: Array<{ id: number }> }) => Promise<void>;
  registerActionTypes?: (opts: {
    types: Array<{
      id: string;
      actions: Array<{ id: string; title: string; foreground?: boolean }>;
    }>;
  }) => Promise<void>;
  schedule?: (opts: {
    notifications: Array<{
      id: number;
      title: string;
      body: string;
      channelId?: string;
      smallIcon?: string;
      actionTypeId?: string;
      extra?: Record<string, unknown>;
      schedule?: {
        on?: { weekday?: number; hour: number; minute: number };
        repeats?: boolean;
        allowWhileIdle?: boolean;
        at?: Date;
      };
    }>;
  }) => Promise<void>;
  addListener?: (
    event: string,
    cb: (event: {
      actionId?: string;
      notification?: { extra?: Record<string, unknown> };
    }) => void
  ) => Promise<{ remove: () => Promise<void> }>;
}

export function getCapacitorLocalNotifications(): CapacitorLocalNotificationsPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (
    window as unknown as {
      Capacitor?: { Plugins?: { LocalNotifications?: CapacitorLocalNotificationsPlugin } };
    }
  ).Capacitor;
  return cap?.Plugins?.LocalNotifications ?? null;
}

function normalizeCapDisplayPermission(display?: string): NotificationPermissionStatus {
  if (display === 'granted') return 'granted';
  if (display === 'denied') return 'denied';
  return 'default';
}

export async function ensureAndroidNotificationChannel(
  capOverride?: CapacitorLocalNotificationsPlugin | null
): Promise<void> {
  const capNotif = capOverride !== undefined ? capOverride : getCapacitorLocalNotifications();
  if (!capNotif?.createChannel) return;
  try {
    await capNotif.createChannel({
      id: ANDROID_SHIFT_CHANNEL_ID,
      name: 'Thông báo chấm công & tăng ca',
      description: 'Nhắc vào ca để chấm công nhanh và hỏi giờ tăng ca sau hết ca',
      importance: 5,
      visibility: 1,
      vibration: true,
    });
  } catch {
    // Ignore on unsupported Android versions or web
  }
}

export async function requestDeviceNotificationPermission(): Promise<NotificationPermissionStatus> {
  const capNotif = getCapacitorLocalNotifications();
  if (capNotif?.requestPermissions) {
    try {
      await ensureAndroidNotificationChannel(capNotif);
      const res = await capNotif.requestPermissions();
      return normalizeCapDisplayPermission(res?.display);
    } catch {
      // Fall through to web Notification check
    }
  }
  if (typeof Notification === 'undefined') return 'unsupported';
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

export async function getDevicePermissionsStatus(): Promise<DevicePermissionsStatus> {
  const capNotif = getCapacitorLocalNotifications();
  const isNativeAndroid = Boolean(capNotif);

  let notification: NotificationPermissionStatus = 'unsupported';
  let exactAlarm: DevicePermissionsStatus['exactAlarm'] = 'n/a';

  if (capNotif?.checkPermissions) {
    try {
      const res = await capNotif.checkPermissions();
      notification = normalizeCapDisplayPermission(res?.display);
    } catch {
      notification = 'default';
    }
    if (capNotif.checkExactNotificationSetting) {
      try {
        const res = await capNotif.checkExactNotificationSetting();
        if (res?.exact_alarm === 'granted') exactAlarm = 'granted';
        else if (res?.exact_alarm === 'denied') exactAlarm = 'denied';
        else if (res?.exact_alarm === 'prompt') exactAlarm = 'prompt';
      } catch {
        exactAlarm = 'n/a';
      }
    }
  } else if (typeof Notification !== 'undefined') {
    notification = Notification.permission;
  }

  let storagePersisted: boolean | null = null;
  if (typeof navigator !== 'undefined' && navigator.storage?.persisted) {
    try {
      storagePersisted = await navigator.storage.persisted();
    } catch {
      storagePersisted = null;
    }
  }

  return {
    notification,
    storagePersisted,
    exactAlarm,
    isNativeAndroid,
  };
}

export async function requestEssentialDevicePermissions(): Promise<DevicePermissionsStatus> {
  await requestDeviceNotificationPermission();

  if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
    try {
      await navigator.storage.persist();
    } catch {
      // Ignore browser restrictions on storage persistence
    }
  }

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const existing = await navigator.serviceWorker.getRegistration();
      if (!existing) {
        await navigator.serviceWorker.register('/sw.js');
      }
    } catch {
      // Ignore service worker registration failures in restricted sandboxes
    }
  }

  return getDevicePermissionsStatus();
}

export async function openAndroidExactAlarmSettings(): Promise<DevicePermissionsStatus> {
  const capNotif = getCapacitorLocalNotifications();
  if (capNotif?.changeExactNotificationSetting) {
    try {
      await capNotif.changeExactNotificationSetting();
    } catch {
      // Ignore if device blocks opening settings
    }
  }
  return getDevicePermissionsStatus();
}

export interface SyncNotificationsResult {
  ok: boolean;
  scheduledCount: number;
  reason?: string;
}

export async function syncCapacitorShiftNotifications(
  general: Pick<
    GeneralConfig,
    'reminderEnabled' | 'reminderDays' | 'shiftStartTime' | 'shiftEndTime'
  >,
  capOverride?: CapacitorLocalNotificationsPlugin | null
): Promise<SyncNotificationsResult> {
  const capNotif = capOverride !== undefined ? capOverride : getCapacitorLocalNotifications();
  if (!capNotif?.schedule || !capNotif?.cancel) {
    return { ok: false, scheduledCount: 0, reason: 'unavailable' };
  }

  try {
    const pending = capNotif.getPending ? await capNotif.getPending() : { notifications: [] };
    if (pending.notifications.length > 0) {
      await capNotif.cancel({ notifications: pending.notifications });
    }
  } catch {
    // Ignore pending cancel failure
  }

  if (!general.reminderEnabled) {
    return { ok: true, scheduledCount: 0 };
  }

  if (capNotif.checkPermissions) {
    try {
      const perm = await capNotif.checkPermissions();
      if (normalizeCapDisplayPermission(perm?.display) !== 'granted') {
        return { ok: false, scheduledCount: 0, reason: 'permission_denied' };
      }
    } catch {
      // Continue best-effort if checkPermissions fails on older OS
    }
  }

  const days = sanitizeReminderDays(general.reminderDays);
  if (days.length === 0) {
    return { ok: true, scheduledCount: 0 };
  }

  const [startH, startM] = sanitizeTimeHHMM(general.shiftStartTime, '08:00').split(':').map(Number);
  const [endH, endM] = sanitizeTimeHHMM(general.shiftEndTime, '17:00').split(':').map(Number);

  await ensureAndroidNotificationChannel(capNotif);

  if (capNotif.registerActionTypes) {
    try {
      await capNotif.registerActionTypes({
        types: [
          {
            id: 'SHIFT_START_ACTION',
            actions: [{ id: 'AUTO_CHECKIN_TODAY', title: 'Chấm công ngay (1 công)', foreground: true }],
          },
          {
            id: 'SHIFT_END_ACTION',
            actions: [{ id: 'OPEN_OT_PROMPT', title: 'Chọn giờ tăng ca', foreground: true }],
          },
        ],
      });
    } catch {
      // Do not fail scheduling if OEM restricts action types
    }
  }

  let allowWhileIdle = false;
  if (capNotif.checkExactNotificationSetting) {
    try {
      const exactRes = await capNotif.checkExactNotificationSetting();
      allowWhileIdle = exactRes?.exact_alarm === 'granted';
    } catch {
      allowWhileIdle = false;
    }
  }

  const buildPayload = (useAllowWhileIdle: boolean) =>
    days.flatMap((jsDay) => {
      // Capacitor Android weekday: 1 = Sunday, 2 = Monday ... 7 = Saturday
      const capWeekday = jsDay + 1;
      return [
        {
          id: 1000 + jsDay,
          title: `Sổ Chấm Công · Vào ca (${general.shiftStartTime})`,
          body: 'Ấn để tự động chấm công ngày hôm nay.',
          channelId: ANDROID_SHIFT_CHANNEL_ID,
          smallIcon: 'ic_stat_sochamcong',
          actionTypeId: 'SHIFT_START_ACTION',
          extra: { kind: 'start' },
          schedule: {
            on: { weekday: capWeekday, hour: startH, minute: startM },
            repeats: true,
            ...(useAllowWhileIdle ? { allowWhileIdle: true } : {}),
          },
        },
        {
          id: 2000 + jsDay,
          title: `Sổ Chấm Công · Tan ca (${general.shiftEndTime})`,
          body: 'Hết ca rồi! Hôm nay bạn tăng ca mấy giờ?',
          channelId: ANDROID_SHIFT_CHANNEL_ID,
          smallIcon: 'ic_stat_sochamcong',
          actionTypeId: 'SHIFT_END_ACTION',
          extra: { kind: 'end' },
          schedule: {
            on: { weekday: capWeekday, hour: endH, minute: endM },
            repeats: true,
            ...(useAllowWhileIdle ? { allowWhileIdle: true } : {}),
          },
        },
      ];
    });

  const payload = buildPayload(allowWhileIdle);
  try {
    await capNotif.schedule({ notifications: payload });
    return { ok: true, scheduledCount: payload.length };
  } catch (err) {
    if (allowWhileIdle) {
      try {
        const fallbackPayload = buildPayload(false);
        await capNotif.schedule({ notifications: fallbackPayload });
        return { ok: true, scheduledCount: fallbackPayload.length };
      } catch (fallbackErr) {
        return {
          ok: false,
          scheduledCount: 0,
          reason: fallbackErr instanceof Error ? fallbackErr.message : 'schedule_failed',
        };
      }
    }
    return {
      ok: false,
      scheduledCount: 0,
      reason: err instanceof Error ? err.message : 'schedule_failed',
    };
  }
}

export interface DispatchNotificationResult {
  ok: boolean;
  channel: 'capacitor' | 'sw' | 'web' | 'none';
  reason?: string;
}

export async function dispatchDeviceNotification(
  kind: ShiftNotificationKind,
  shiftTime: string,
  onSelectFromWebNotification?: (kind: ShiftNotificationKind) => void,
  capOverride?: CapacitorLocalNotificationsPlugin | null
): Promise<DispatchNotificationResult> {
  const title =
    kind === 'start'
      ? `Sổ Chấm Công · Đến giờ vào ca (${shiftTime})`
      : `Sổ Chấm Công · Đã tan ca (${shiftTime})`;
  const body =
    kind === 'start'
      ? 'Ấn vào thông báo để tự động chấm công ngày hôm nay.'
      : 'Hôm nay bạn tăng ca mấy giờ? Ấn để chọn nhanh số giờ.';

  const capNotif = capOverride !== undefined ? capOverride : getCapacitorLocalNotifications();
  if (capNotif?.schedule) {
    try {
      if (capNotif.checkPermissions) {
        const check = await capNotif.checkPermissions();
        let status = normalizeCapDisplayPermission(check?.display);
        if (status !== 'granted' && capNotif.requestPermissions) {
          const req = await capNotif.requestPermissions();
          status = normalizeCapDisplayPermission(req?.display);
        }
        if (status !== 'granted') {
          return { ok: false, channel: 'none', reason: 'permission_denied' };
        }
      }

      await ensureAndroidNotificationChannel(capNotif);
      if (capNotif.registerActionTypes) {
        try {
          await capNotif.registerActionTypes({
            types: [
              {
                id: 'SHIFT_START_ACTION',
                actions: [{ id: 'AUTO_CHECKIN_TODAY', title: 'Chấm công ngay (1 công)', foreground: true }],
              },
              {
                id: 'SHIFT_END_ACTION',
                actions: [{ id: 'OPEN_OT_PROMPT', title: 'Chọn giờ tăng ca', foreground: true }],
              },
            ],
          });
        } catch {
          // Non-fatal on OEMs that reject custom action types
        }
      }

      const notifId = kind === 'start' ? 9101 : 9102;
      const baseNotif = {
        id: notifId,
        title,
        body,
        channelId: ANDROID_SHIFT_CHANNEL_ID,
        smallIcon: 'ic_stat_sochamcong',
        actionTypeId: kind === 'start' ? 'SHIFT_START_ACTION' : 'SHIFT_END_ACTION',
        extra: { kind },
      };

      try {
        // Schedule 400ms in the future without allowWhileIdle so Android never throws SecurityException
        await capNotif.schedule({
          notifications: [
            {
              ...baseNotif,
              schedule: { at: new Date(Date.now() + 400) },
            },
          ],
        });
        return { ok: true, channel: 'capacitor' };
      } catch {
        // Fallback: retry without schedule (fires immediately on Capacitor builds that permit direct notify)
        await capNotif.schedule({
          notifications: [baseNotif],
        });
        return { ok: true, channel: 'capacitor' };
      }
    } catch (err) {
      return {
        ok: false,
        channel: 'none',
        reason: err instanceof Error ? err.message : 'native_schedule_error',
      };
    }
  }

  if (typeof Notification === 'undefined') {
    return { ok: false, channel: 'none', reason: 'unsupported' };
  }
  if (Notification.permission !== 'granted') {
    return { ok: false, channel: 'none', reason: 'permission_denied' };
  }

  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.showNotification) {
        await reg.showNotification(title, {
          body,
          icon: '/icon-192.png',
          badge: '/icon-192.png',
          tag: `sochamcong-${kind}`,
          data: { kind },
          actions:
            kind === 'start'
              ? [{ action: 'auto_checkin', title: 'Chấm công ngay' }]
              : [{ action: 'ask_ot', title: 'Nhập giờ tăng ca' }],
        } as NotificationOptions);
        return { ok: true, channel: 'sw' };
      }
    }

    const notif = new Notification(title, {
      body,
      icon: '/icon-192.png',
      tag: `sochamcong-${kind}`,
    });
    notif.onclick = () => {
      window.focus();
      onSelectFromWebNotification?.(kind);
      notif.close();
    };
    return { ok: true, channel: 'web' };
  } catch (err) {
    return {
      ok: false,
      channel: 'none',
      reason: err instanceof Error ? err.message : 'web_notification_failed',
    };
  }
}
