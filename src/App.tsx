import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  ClipboardList,
  ExternalLink,
  FileSpreadsheet,
  Mail,
  Settings,
  X,
} from 'lucide-react';
import { AttendanceGrid } from './components/AttendanceGrid';
import { DayEntrySheet, EntryFocusField } from './components/DayEntrySheet';
import { DevicePermissionBanner } from './components/DevicePermissionBanner';
import { HolidayModal } from './components/HolidayModal';
import { PayslipView } from './components/PayslipView';
import { SettingsView } from './components/SettingsView';
import { ShiftNotificationModal } from './components/ShiftNotificationModal';
import { StatsView } from './components/StatsView';
import { Toast, ToastMessage } from './components/Toast';
import {
  AppState,
  AppTab,
  DayRecord,
  DEFAULT_APP_STATE,
  GeneralConfig,
  PayslipItemOverride,
  SalaryConfig,
  ShiftType,
} from './types/attendance';
import {
  BackupFolderStatus,
  getBackupFolderStatus,
  requestBackupFolderPermission,
  saveBackupFileToDevice,
  shareBackupFileOnDevice,
} from './utils/deviceBackup';
import { getHolidayForDate, HolidayInfo } from './utils/lunarCalendar';
import {
  applyAutoWorkAttendance,
  applyShiftEndOvertime,
  DevicePermissionsStatus,
  dispatchDeviceNotification,
  evaluateShiftNotificationTrigger,
  getCapacitorLocalNotifications,
  getDevicePermissionsStatus,
  requestEssentialDevicePermissions,
  ShiftNotificationKind,
  syncCapacitorShiftNotifications,
} from './utils/notifications';
import {
  calculatePayslip,
  formatVnd,
  getMonthDays,
  MonthDayMeta,
} from './utils/payroll';
import {
  buildAttendanceCsv,
  buildDemoAttendanceForMonth,
  getTodayIsoLocal,
  loadAppState,
  saveAppState,
  STORAGE_KEY,
  validateJsonBackup,
} from './utils/storage';

function initInitialState(): AppState {
  if (typeof window !== 'undefined' && window.localStorage) {
    const existing = window.localStorage.getItem(STORAGE_KEY);
    if (existing) {
      return loadAppState();
    }
  }
  const loaded = loadAppState();
  if (Object.keys(loaded.attendance).length === 0) {
    const now = new Date();
    const todayIso = getTodayIsoLocal();
    const demo = buildDemoAttendanceForMonth(now.getFullYear(), now.getMonth() + 1);
    delete demo[todayIso]; // Leave today ready for quick logging
    const seeded: AppState = {
      ...loaded,
      attendance: demo,
    };
    saveAppState(seeded);
    return seeded;
  }
  return loaded;
}

export default function App() {
  const todayIso = getTodayIsoLocal();
  const nowInit = new Date();

  const [state, setState] = useState<AppState>(() => initInitialState());
  const [activeTab, setActiveTab] = useState<AppTab>('attendance');
  const [selectedYear, setSelectedYear] = useState<number>(nowInit.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(nowInit.getMonth() + 1);

  const [editingDay, setEditingDay] = useState<{
    meta: MonthDayMeta;
    field: EntryFocusField;
  } | null>(null);
  const [holidayModalOpen, setHolidayModalOpen] = useState(false);
  const [gmailModalOpen, setGmailModalOpen] = useState(false);
  const [highlightedDate, setHighlightedDate] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [activeShiftNotif, setActiveShiftNotif] = useState<ShiftNotificationKind | null>(null);
  const [permStatus, setPermStatus] = useState<DevicePermissionsStatus | null>(null);
  const [backupFolderStatus, setBackupFolderStatus] = useState<BackupFolderStatus | null>(null);
  const [permRequesting, setPermRequesting] = useState(false);
  const [permBannerDismissed, setPermBannerDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem('socong_permission_prompt_dismissed_v1') === '1';
  });

  const lastStartNotifiedDateRef = useRef<string | null>(null);
  const lastEndNotifiedDateRef = useRef<string | null>(null);

  const showToast = useCallback((type: ToastMessage['type'], text: string) => {
    setToast({ id: Date.now(), type, text });
  }, []);

  const refreshPermissions = useCallback(async () => {
    const [status, folderStatus] = await Promise.all([
      getDevicePermissionsStatus(),
      getBackupFolderStatus(),
    ]);
    setPermStatus(status);
    setBackupFolderStatus(folderStatus);
    return status;
  }, []);

  useEffect(() => {
    let active = true;
    void refreshPermissions().then(async (status) => {
      if (!active) return;
      if (
        status.isNativeAndroid &&
        status.notification === 'default' &&
        typeof window !== 'undefined' &&
        window.localStorage?.getItem('socong_native_perm_requested_v1') !== '1'
      ) {
        window.localStorage?.setItem('socong_native_perm_requested_v1', '1');
        const next = await requestEssentialDevicePermissions();
        if (!active) return;
        setPermStatus(next);
        if (next.notification === 'granted') {
          setState((prev) => ({
            ...prev,
            general: { ...prev.general, reminderEnabled: true },
          }));
          window.localStorage?.setItem('socong_permission_prompt_dismissed_v1', '1');
          setPermBannerDismissed(true);
        }
      }
    });
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshPermissions();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshPermissions]);

  const handleRequestEssentialPermissions = useCallback(async () => {
    setPermRequesting(true);
    try {
      const next = await requestEssentialDevicePermissions();
      setPermStatus(next);

      if (next.notification === 'granted') {
        setState((prev) => ({
          ...prev,
          general: { ...prev.general, reminderEnabled: true },
        }));
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem('socong_permission_prompt_dismissed_v1', '1');
        }
        setPermBannerDismissed(true);
        showToast(
          'success',
          next.storagePersisted
            ? 'Đã cấp quyền thông báo và bảo vệ dữ liệu ổn định trên máy'
            : 'Đã cấp quyền thông báo trên thiết bị'
        );
      } else if (next.notification === 'denied') {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem('socong_permission_prompt_dismissed_v1', '1');
        }
        setPermBannerDismissed(true);
        showToast(
          'error',
          'Quyền thông báo đang bị chặn. Hãy mở Cài đặt ứng dụng trên điện thoại để bật lại.'
        );
      } else {
        showToast(
          'info',
          next.storagePersisted
            ? 'Đã kích hoạt lưu trữ bền vững ngoại tuyến trên máy'
            : 'Thiết bị chưa hỗ trợ thông báo hệ thống tại môi trường này'
        );
      }
    } finally {
      setPermRequesting(false);
    }
  }, [showToast]);

  const handleDismissPermissionBanner = useCallback(() => {
    setPermBannerDismissed(true);
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem('socong_permission_prompt_dismissed_v1', '1');
    }
  }, []);

  const handleRequestBackupFolderPermission = useCallback(async () => {
    const res = await requestBackupFolderPermission();
    const updated = await getBackupFolderStatus();
    setBackupFolderStatus(updated);

    if (res.granted) {
      showToast(
        'success',
        res.folderName
          ? `Đã cấp quyền lưu sao lưu vào thư mục "${res.folderName}"`
          : 'Đã cấp quyền thư mục sao lưu trên thiết bị'
      );
    } else if (res.cancelled) {
      showToast('info', 'Bạn đã hủy chọn thư mục sao lưu');
    } else if (!res.supported) {
      showToast(
        'info',
        'Trình duyệt hiện tại tự động tải tệp về mục Tải xuống của máy'
      );
    } else {
      showToast(
        'error',
        res.error ?? 'Chưa thể cấp quyền thư mục trên thiết bị này'
      );
    }
  }, [showToast]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Persist every change automatically to localStorage
  useEffect(() => {
    saveAppState(state);
  }, [state]);

  // Reset scroll to top when switching tabs
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [activeTab]);

  // Sync native Capacitor LocalNotifications when settings or permission change
  useEffect(() => {
    void syncCapacitorShiftNotifications(state.general);
  }, [
    state.general.reminderEnabled,
    state.general.reminderDays,
    state.general.shiftStartTime,
    state.general.shiftEndTime,
    permStatus?.notification,
    permStatus?.exactAlarm,
  ]);

  const handleAutoCheckInToday = useCallback(
    (shift: ShiftType = 'day') => {
      const currentIso = getTodayIsoLocal();
      lastStartNotifiedDateRef.current = currentIso;
      setState((prev) => {
        const nextRec = applyAutoWorkAttendance(prev.attendance[currentIso], currentIso, shift);
        return {
          ...prev,
          attendance: {
            ...prev.attendance,
            [currentIso]: nextRec,
          },
        };
      });
      setActiveShiftNotif(null);
      setActiveTab('attendance');
      setHighlightedDate(currentIso);
      showToast(
        'success',
        `Đã tự động chấm 1 công (${shift === 'night' ? 'Ca đêm' : 'Ca ngày'}) hôm nay`
      );
    },
    [showToast]
  );

  const handleSaveShiftEndOvertime = useCallback(
    (hours: number) => {
      const currentIso = getTodayIsoLocal();
      const now = new Date();
      const isHoliday = Boolean(getHolidayForDate(currentIso));
      lastEndNotifiedDateRef.current = currentIso;

      setState((prev) => {
        const nextRec = applyShiftEndOvertime(
          prev.attendance[currentIso],
          currentIso,
          hours,
          { dayOfWeek: now.getDay(), isHoliday },
          prev.attendance[currentIso]?.shift ?? 'day'
        );
        const nextAttendance = { ...prev.attendance };
        if (nextRec === null) {
          delete nextAttendance[currentIso];
        } else {
          nextAttendance[currentIso] = nextRec;
        }
        return {
          ...prev,
          attendance: nextAttendance,
        };
      });

      setActiveShiftNotif(null);
      setActiveTab('attendance');
      setHighlightedDate(currentIso);
      showToast(
        'success',
        hours > 0
          ? `Đã lưu tăng ca ${hours} giờ cho ngày hôm nay`
          : 'Đã xác nhận không tăng ca hôm nay'
      );
    },
    [showToast]
  );

  // Trigger interactive notification card + device/browser notification
  const triggerShiftNotification = useCallback(
    (kind: ShiftNotificationKind, isManualTest = false) => {
      const shiftTime =
        kind === 'start' ? state.general.shiftStartTime : state.general.shiftEndTime;

      setActiveShiftNotif(kind);
      void dispatchDeviceNotification(kind, shiftTime, (clickedKind) => {
        setActiveShiftNotif(clickedKind);
      }).then((result) => {
        if (!isManualTest) return;
        void refreshPermissions();
        if (result.ok && result.channel === 'capacitor') {
          showToast('success', 'Đã gửi thông báo ra thanh trạng thái trên điện thoại');
        } else if (!result.ok && result.reason === 'permission_denied') {
          showToast(
            'error',
            'Ứng dụng chưa có quyền thông báo trên máy. Hãy cấp quyền ở mục Quyền trên điện thoại.'
          );
        } else if (!result.ok && permStatus?.isNativeAndroid) {
          showToast(
            'error',
            'Không thể gửi thông báo hệ thống trên Android. Hãy kiểm tra quyền Thông báo & Hẹn giờ.'
          );
        }
      });
    },
    [
      state.general.shiftEndTime,
      state.general.shiftStartTime,
      refreshPermissions,
      showToast,
      permStatus?.isNativeAndroid,
    ]
  );

  // Listen to Service Worker / URL / Capacitor notification click actions
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const params = new URLSearchParams(window.location.search);
    const notifAction = params.get('notifAction');
    const notifKind = params.get('notifKind');
    if (notifAction === 'auto_checkin') {
      handleAutoCheckInToday('day');
      window.history.replaceState({}, '', window.location.pathname);
    } else if (notifKind === 'start' || notifKind === 'end') {
      setActiveShiftNotif(notifKind);
      window.history.replaceState({}, '', window.location.pathname);
    }

    const onSwMessage = (event: MessageEvent) => {
      const payload = event.data as { type?: string; kind?: string; action?: string } | undefined;
      if (payload?.type !== 'SHIFT_NOTIFICATION_ACTION') return;
      if (payload.action === 'auto_checkin') {
        handleAutoCheckInToday('day');
      } else if (payload.kind === 'end' || payload.kind === 'start') {
        setActiveShiftNotif(payload.kind);
      }
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }

    let capListenerHandle: { remove: () => Promise<void> } | null = null;
    const capNotif = getCapacitorLocalNotifications();
    if (capNotif?.addListener) {
      void capNotif
        .addListener('localNotificationActionPerformed', (event) => {
          const kind = event?.notification?.extra?.kind;
          if (event?.actionId === 'AUTO_CHECKIN_TODAY' || kind === 'start') {
            if (event?.actionId === 'AUTO_CHECKIN_TODAY') {
              handleAutoCheckInToday('day');
            } else {
              setActiveShiftNotif('start');
            }
          } else if (event?.actionId === 'OPEN_OT_PROMPT' || kind === 'end') {
            setActiveShiftNotif('end');
          }
        })
        .then((handle) => {
          capListenerHandle = handle;
        })
        .catch(() => {
          // Ignore listener failures
        });
    }

    return () => {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
      void capListenerHandle?.remove();
    };
  }, [handleAutoCheckInToday]);

  // Scheduled notification evaluator (checks every 20 seconds)
  useEffect(() => {
    if (!state.general.reminderEnabled) return;

    const checkSchedule = () => {
      const now = new Date();
      const currentIso = getTodayIsoLocal();
      const kind = evaluateShiftNotificationTrigger({
        now,
        todayIso: currentIso,
        general: state.general,
        todayRecord: state.attendance[currentIso],
        lastStartSentDate: lastStartNotifiedDateRef.current,
        lastEndSentDate: lastEndNotifiedDateRef.current,
      });

      if (kind === 'start') {
        lastStartNotifiedDateRef.current = currentIso;
        triggerShiftNotification('start');
      } else if (kind === 'end') {
        lastEndNotifiedDateRef.current = currentIso;
        triggerShiftNotification('end');
      }
    };

    checkSchedule();
    const interval = window.setInterval(checkSchedule, 20000);
    return () => window.clearInterval(interval);
  }, [state.general, state.attendance, triggerShiftNotification]);

  const handleChangeMonth = (delta: number) => {
    const dt = new Date(selectedYear, selectedMonth - 1 + delta, 1);
    setSelectedYear(dt.getFullYear());
    setSelectedMonth(dt.getMonth() + 1);
    setHighlightedDate(null);
  };

  const handleJumpToday = () => {
    const now = new Date();
    setSelectedYear(now.getFullYear());
    setSelectedMonth(now.getMonth() + 1);
    setHighlightedDate(todayIso);
    setActiveTab('attendance');
    window.setTimeout(() => {
      document.getElementById(`day-row-${todayIso}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 80);
  };

  const handleSelectHoliday = (holiday: HolidayInfo) => {
    const [yStr, mStr] = holiday.date.split('-');
    setSelectedYear(Number(yStr));
    setSelectedMonth(Number(mStr));
    setHighlightedDate(holiday.date);
    setHolidayModalOpen(false);
    setActiveTab('attendance');
    showToast('info', `Đã chuyển tới ${holiday.name} (${holiday.date.split('-').reverse().join('/')})`);
    window.setTimeout(() => {
      document.getElementById(`day-row-${holiday.date}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 100);
  };

  const handleSaveDay = (date: string, nextRecord: DayRecord | null) => {
    setState((prev) => {
      const nextAttendance = { ...prev.attendance };
      if (nextRecord === null) {
        delete nextAttendance[date];
      } else {
        nextAttendance[date] = nextRecord;
      }
      return {
        ...prev,
        attendance: nextAttendance,
      };
    });
    setEditingDay(null);
    showToast('success', nextRecord ? `Đã lưu chấm công ${date.split('-').reverse().join('/')}` : 'Đã xóa dữ liệu ngày');
  };

  const handleUpdateOverride = (
    monthKey: string,
    itemId: string,
    override: PayslipItemOverride | null
  ) => {
    setState((prev) => {
      const nextOverrides = { ...prev.payslipOverrides };
      const monthMap = { ...(nextOverrides[monthKey] ?? {}) };
      if (override === null) {
        delete monthMap[itemId];
      } else {
        monthMap[itemId] = override;
      }
      if (Object.keys(monthMap).length === 0) {
        delete nextOverrides[monthKey];
      } else {
        nextOverrides[monthKey] = monthMap;
      }
      return {
        ...prev,
        payslipOverrides: nextOverrides,
      };
    });
    showToast('success', 'Đã cập nhật dòng phiếu lương');
  };

  const handleUpdateGeneral = (patch: Partial<GeneralConfig>) => {
    setState((prev) => ({
      ...prev,
      general: { ...prev.general, ...patch },
    }));
  };

  const handleUpdateSalary = (nextSalary: SalaryConfig) => {
    setState((prev) => ({
      ...prev,
      salary: nextSalary,
    }));
  };

  const saveExportFile = async (
    name: string,
    content: string,
    mimeType: string,
    fallbackLabel: string
  ) => {
    const res = await saveBackupFileToDevice(name, content, mimeType);
    const updatedFolder = await getBackupFolderStatus();
    setBackupFolderStatus(updatedFolder);

    if (res.ok) {
      if (res.method === 'android-folder' || res.method === 'web-folder') {
        showToast(
          'success',
          `Đã lưu ${res.filename} vào thư mục "${res.folderName ?? 'đã chọn'}"`
        );
      } else if (res.method === 'android-picker' || res.method === 'android-documents') {
        showToast(
          'success',
          `Đã lưu ${res.filename} vào bộ nhớ thiết bị`
        );
      } else {
        showToast('success', `${fallbackLabel} ${res.filename}`);
      }
    } else if (res.cancelled) {
      showToast('info', 'Đã hủy lưu tệp vào bộ nhớ thiết bị');
    } else {
      showToast('error', res.error ?? 'Không thể lưu tệp vào bộ nhớ thiết bị');
    }
  };

  const handleExportCsv = async () => {
    const csv = buildAttendanceCsv(selectedYear, selectedMonth, state.attendance);
    const name = `bang-cong-${selectedYear}-${String(selectedMonth).padStart(2, '0')}.csv`;
    await saveExportFile(name, csv, 'text/csv;charset=utf-8;', 'Đã xuất file');
  };

  const handleExportJson = async () => {
    const json = JSON.stringify(state, null, 2);
    const name = `sao-luu-sochamcong-${getTodayIsoLocal()}.json`;
    await saveExportFile(name, json, 'application/json;charset=utf-8;', 'Đã tải xuống file sao lưu');
  };

  const handleShareJson = async () => {
    const json = JSON.stringify(state, null, 2);
    const name = `sao-luu-sochamcong-${getTodayIsoLocal()}.json`;
    const res = await shareBackupFileOnDevice(name, json, 'application/json');
    if (!res.ok) {
      await saveExportFile(name, json, 'application/json;charset=utf-8;', 'Đã lưu file sao lưu');
    }
  };

  const handleImportJsonText = (text: string) => {
    const res = validateJsonBackup(text);
    if (!res.valid || !res.state) {
      showToast('error', res.error ?? 'File JSON không hợp lệ');
      return;
    }
    setState(res.state);
    showToast('success', 'Đã khôi phục toàn bộ dữ liệu từ file JSON');
  };

  const handleLoadDemoMonth = () => {
    const demo = buildDemoAttendanceForMonth(selectedYear, selectedMonth);
    setState((prev) => ({
      ...prev,
      attendance: {
        ...prev.attendance,
        ...demo,
      },
    }));
    showToast('success', `Đã nạp dữ liệu chấm công mẫu cho tháng ${selectedMonth}/${selectedYear}`);
  };

  const handleResetAll = () => {
    const fresh = structuredClone(DEFAULT_APP_STATE);
    setState(fresh);
    saveAppState(fresh);
    showToast('info', 'Đã xóa toàn bộ dữ liệu về mặc định');
  };

  const payslipPreview = useMemo(
    () => calculatePayslip(selectedYear, selectedMonth, state),
    [selectedYear, selectedMonth, state]
  );

  const gmailSubject = encodeURIComponent(
    `[Sổ Chấm Công] Sao lưu dữ liệu ${selectedMonth}/${selectedYear}`
  );
  const gmailSummaryBody = encodeURIComponent(
    `Sao lưu dữ liệu Sổ Chấm Công\n` +
      `Tháng ${selectedMonth}/${selectedYear}: ${payslipPreview.summary.totalWorkDays} công · ` +
      `Tăng ca ${payslipPreview.summary.totalOtHours}h · Thực lãnh ${formatVnd(payslipPreview.totals.netPay)}\n\n` +
      `--- DỮ LIỆU JSON SAO LƯU ---\n` +
      JSON.stringify(state).slice(0, 1400) +
      (JSON.stringify(state).length > 1400
        ? '\n...(File JSON đầy đủ đã được tải/sao chép để bạn đính kèm vào email)'
        : '')
  );

  const navItems: Array<{ id: AppTab; label: string; icon: typeof ClipboardList }> = [
    { id: 'attendance', label: 'Chấm công', icon: ClipboardList },
    { id: 'payslip', label: 'Phiếu lương', icon: FileSpreadsheet },
    { id: 'stats', label: 'Thống kê', icon: BarChart3 },
    { id: 'settings', label: 'Cài đặt', icon: Settings },
  ];

  return (
    <div className="min-h-dvh flex flex-col">
      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 lg:px-8 pt-3 sm:pt-4 pb-28">
        {activeTab === 'attendance' &&
          !permBannerDismissed &&
          permStatus &&
          permStatus.notification === 'default' && (
            <DevicePermissionBanner
              busy={permRequesting}
              onGrantAll={() => void handleRequestEssentialPermissions()}
              onDismiss={handleDismissPermissionBanner}
            />
          )}

        {activeTab === 'attendance' && (
          <AttendanceGrid
            year={selectedYear}
            month={selectedMonth}
            todayIso={todayIso}
            highlightedDate={highlightedDate}
            attendance={state.attendance}
            general={state.general}
            onChangeMonth={handleChangeMonth}
            onJumpToday={handleJumpToday}
            onOpenHolidayModal={() => setHolidayModalOpen(true)}
            onExportCsv={handleExportCsv}
            onSelectCell={(meta, field) => setEditingDay({ meta, field })}
          />
        )}

        {activeTab === 'payslip' && (
          <PayslipView
            year={selectedYear}
            month={selectedMonth}
            state={state}
            onChangeMonth={handleChangeMonth}
            onUpdateOverride={handleUpdateOverride}
            onNotify={showToast}
          />
        )}

        {activeTab === 'stats' && (
          <StatsView
            year={selectedYear}
            month={selectedMonth}
            state={state}
            onChangeMonth={handleChangeMonth}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            year={selectedYear}
            month={selectedMonth}
            state={state}
            permissionStatus={permStatus}
            backupFolderStatus={backupFolderStatus}
            onRequestEssentialPermissions={handleRequestEssentialPermissions}
            onRequestBackupFolderPermission={handleRequestBackupFolderPermission}
            onRefreshPermissions={async () => {
              await refreshPermissions();
            }}
            onUpdateGeneral={handleUpdateGeneral}
            onUpdateSalary={handleUpdateSalary}
            onExportJson={() => void handleExportJson()}
            onShareJson={() => void handleShareJson()}
            onImportJsonText={handleImportJsonText}
            onExportCsv={() => void handleExportCsv()}
            onSendBackupGmail={() => setGmailModalOpen(true)}
            onLoadDemoMonth={handleLoadDemoMonth}
            onResetAll={handleResetAll}
            onTestNotification={(kind) => triggerShiftNotification(kind, true)}
          />
        )}
      </main>

      {/* Floating iOS Frosted Glass Bottom Dock */}
      <nav
        aria-label="Thanh điều hướng chính"
        className="no-print fixed bottom-2.5 left-3 right-3 md:left-1/2 md:right-auto md:-translate-x-1/2 md:w-[440px] md:bottom-4 z-40 ios-glass-dock rounded-3xl px-2 py-1 pb-safe"
      >
        <div className="grid grid-cols-4 items-center gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[48px] rounded-2xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'bg-sky-600/12 text-sky-700' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Bottom Sheet for Quick Day Entry */}
      <DayEntrySheet
        dayMeta={editingDay?.meta ?? null}
        record={editingDay ? state.attendance[editingDay.meta.date] : undefined}
        initialField={editingDay?.field ?? 'work'}
        isPayday={editingDay?.meta.dayOfMonth === state.general.paydayDay}
        isToday={editingDay?.meta.date === todayIso}
        otHourPresets={state.general.otHourPresets}
        onUpdateOtPresets={(nextPresets) => handleUpdateGeneral({ otHourPresets: nextPresets })}
        onClose={() => setEditingDay(null)}
        onSave={handleSaveDay}
      />

      {/* Holiday Lookup Modal */}
      <HolidayModal
        open={holidayModalOpen}
        initialYear={selectedYear}
        onClose={() => setHolidayModalOpen(false)}
        onSelectHoliday={handleSelectHoliday}
      />

      {/* Interactive Device Shift Notification Modal */}
      <ShiftNotificationModal
        kind={activeShiftNotif}
        todayIso={todayIso}
        shiftStartTime={state.general.shiftStartTime}
        shiftEndTime={state.general.shiftEndTime}
        otHourPresets={state.general.otHourPresets}
        isSunday={nowInit.getDay() === 0}
        isHoliday={Boolean(getHolidayForDate(todayIso))}
        onAutoCheckIn={handleAutoCheckInToday}
        onSelectOvertimeHours={handleSaveShiftEndOvertime}
        onOpenManualEntry={() => {
          const now = new Date();
          const metaList = getMonthDays(now.getFullYear(), now.getMonth() + 1);
          const todayMeta = metaList.find((m) => m.date === todayIso);
          const field: EntryFocusField =
            activeShiftNotif === 'end'
              ? todayMeta?.holiday
                ? 'holiday'
                : todayMeta?.dayOfWeek === 0
                  ? 'sunday'
                  : 'ot'
              : 'work';
          setActiveShiftNotif(null);
          if (todayMeta) {
            setSelectedYear(now.getFullYear());
            setSelectedMonth(now.getMonth() + 1);
            setActiveTab('attendance');
            setEditingDay({ meta: todayMeta, field });
          }
        }}
        onDismiss={() => setActiveShiftNotif(null)}
      />

      {/* Gmail Backup Modal */}
      {gmailModalOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/40 backdrop-blur-sm p-0 md:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gmail-modal-title"
        >
          <div className="fixed inset-0" onClick={() => setGmailModalOpen(false)} aria-hidden="true" />
          <div className="relative z-10 w-full md:max-w-md ios-glass rounded-t-3xl md:rounded-3xl bg-white/95 overflow-hidden animate-sheet-up">
            <div className="md:hidden pt-3 pb-1 flex justify-center">
              <div className="w-10 h-1.5 rounded-full bg-slate-300" />
            </div>
            <div className="px-5 pt-3 md:pt-5 pb-3 border-b border-slate-200/70 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Mail className="w-5 h-5 text-sky-600" />
                <h3 id="gmail-modal-title" className="text-base font-bold text-slate-900">
                  Gửi sao lưu qua Gmail
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setGmailModalOpen(false)}
                aria-label="Đóng cửa sổ gửi Gmail"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Bạn có thể tải file JSON sao lưu về máy để đính kèm, hoặc mở trực tiếp Gmail với bản tóm tắt công &amp; lương tháng {selectedMonth}/{selectedYear}.
              </p>
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    handleExportJson();
                  }}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-semibold flex items-center justify-center gap-2"
                >
                  1. Tải file JSON để đính kèm
                </button>
                <a
                  href={`https://mail.google.com/mail/?view=cm&fs=1&su=${gmailSubject}&body=${gmailSummaryBody}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center justify-center gap-2"
                >
                  <span>2. Mở Gmail soạn thư ngay</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
                <a
                  href={`mailto:?subject=${gmailSubject}&body=${gmailSummaryBody}`}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center justify-center gap-2"
                >
                  Mở ứng dụng Email mặc định trên máy
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
