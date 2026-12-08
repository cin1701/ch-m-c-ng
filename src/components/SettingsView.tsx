import { useRef, useState } from 'react';
import {
  FolderCheck,
  Bell,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  Edit3,
  Mail,
  Minus,
  Plus,
  RotateCcw,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import {
  AppState,
  BuiltInAllowanceKey,
  DEFAULT_ALLOWANCE_LABELS,
  GeneralConfig,
  SalaryConfig,
} from '../types/attendance';
import { BackupFolderStatus } from '../utils/deviceBackup';
import {
  DevicePermissionsStatus,
  formatWeekdayList,
  openAndroidExactAlarmSettings,
  ShiftNotificationKind,
  WEEKDAY_OPTIONS,
} from '../utils/notifications';
import { formatNumberVN, formatVnd } from '../utils/payroll';

interface SettingsViewProps {
  year: number;
  month: number;
  state: AppState;
  permissionStatus: DevicePermissionsStatus | null;
  backupFolderStatus: BackupFolderStatus | null;
  onRequestEssentialPermissions: () => Promise<void>;
  onRequestBackupFolderPermission: () => Promise<void>;
  onRefreshPermissions: () => Promise<void>;
  onUpdateGeneral: (next: Partial<GeneralConfig>) => void;
  onUpdateSalary: (next: SalaryConfig) => void;
  onExportJson: () => void;
  onShareJson: () => void;
  onImportJsonText: (text: string) => void;
  onExportCsv: () => void;
  onSendBackupGmail: () => void;
  onLoadDemoMonth: () => void;
  onResetAll: () => void;
  onTestNotification: (kind: ShiftNotificationKind) => void;
}

type AccordionKey = 'salary' | 'backup' | 'notification';

function CurrencyInput({
  id,
  label,
  ariaLabel,
  value,
  onChange,
}: {
  id: string;
  label?: string;
  ariaLabel?: string;
  value: number;
  onChange: (val: number) => void;
}) {
  const [focused, setFocused] = useState(false);
  const [raw, setRaw] = useState(String(value));

  const displayVal = focused ? raw : formatNumberVN(value);

  return (
    <div>
      {label && (
        <label htmlFor={id} className="block text-xs font-semibold text-slate-600 mb-1.5">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          aria-label={ariaLabel ?? label}
          value={displayVal}
          onFocus={() => {
            setFocused(true);
            setRaw(value === 0 ? '' : String(value));
          }}
          onChange={(e) => {
            const digits = e.target.value.replace(/[^\d]/g, '');
            setRaw(digits);
            onChange(digits === '' ? 0 : Number(digits));
          }}
          onBlur={() => setFocused(false)}
          className="w-full min-h-[48px] pl-3.5 pr-9 rounded-2xl bg-white/90 border border-slate-200 font-mono-num text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
        />
        <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
          ₫
        </span>
      </div>
    </div>
  );
}

export function SettingsView({
  year,
  month,
  state,
  permissionStatus,
  backupFolderStatus,
  onRequestEssentialPermissions,
  onRequestBackupFolderPermission,
  onRefreshPermissions,
  onUpdateGeneral,
  onUpdateSalary,
  onExportJson,
  onShareJson,
  onImportJsonText,
  onExportCsv,
  onSendBackupGmail,
  onLoadDemoMonth,
  onResetAll,
  onTestNotification,
}: SettingsViewProps) {
  const [activeSection, setActiveSection] = useState<AccordionKey | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const openSection = (key: AccordionKey | null) => {
    setActiveSection(key);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0 });
    }
  };

  const s = state.salary;
  const g = state.general;

  const updateAllowance = (key: BuiltInAllowanceKey, val: number) => {
    onUpdateSalary({
      ...s,
      allowances: { ...s.allowances, [key]: val },
    });
  };

  const updateAllowanceLabel = (key: BuiltInAllowanceKey, name: string) => {
    onUpdateSalary({
      ...s,
      allowanceLabels: {
        ...DEFAULT_ALLOWANCE_LABELS,
        ...(s.allowanceLabels ?? {}),
        [key]: name,
      },
    });
  };

  const addCustomAllowance = () => {
    const nextItem = {
      id: `al_${Date.now().toString(36)}`,
      name: `Phụ cấp khác ${(s.customAllowances?.length ?? 0) + 1}`,
      amount: 0,
    };
    onUpdateSalary({
      ...s,
      customAllowances: [...(s.customAllowances ?? []), nextItem],
    });
  };

  const updateCustomAllowance = (id: string, patch: { name?: string; amount?: number }) => {
    onUpdateSalary({
      ...s,
      customAllowances: (s.customAllowances ?? []).map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    });
  };

  const removeCustomAllowance = (id: string) => {
    onUpdateSalary({
      ...s,
      customAllowances: (s.customAllowances ?? []).filter((item) => item.id !== id),
    });
  };

  const addVrRule = () => {
    const existing = s.vrDeductionRules ?? [];
    const maxDays = existing.reduce((max, r) => Math.max(max, r.days), 0);
    const defaultDeduct =
      existing.length === 0
        ? Math.round(s.allowances.diligence * 0.4) || 200000
        : Math.min(s.allowances.diligence, (existing[existing.length - 1]?.deductAmount ?? 0) + 200000);

    onUpdateSalary({
      ...s,
      vrDeductionRules: [
        ...existing,
        {
          id: `vr_${Date.now().toString(36)}`,
          days: maxDays + 1,
          deductAmount: Math.max(0, defaultDeduct),
        },
      ],
    });
  };

  const updateVrRule = (id: string, patch: { days?: number; deductAmount?: number }) => {
    onUpdateSalary({
      ...s,
      vrDeductionRules: (s.vrDeductionRules ?? []).map((rule) =>
        rule.id === id ? { ...rule, ...patch } : rule
      ),
    });
  };

  const removeVrRule = (id: string) => {
    onUpdateSalary({
      ...s,
      vrDeductionRules: (s.vrDeductionRules ?? []).filter((rule) => rule.id !== id),
    });
  };

  const updateRate = (key: keyof SalaryConfig['overtimeRates'], val: number) => {
    onUpdateSalary({
      ...s,
      overtimeRates: { ...s.overtimeRates, [key]: val },
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportJsonText(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const sectionTitle =
    activeSection === 'salary'
      ? 'Mức lương, Phụ cấp & Hệ số'
      : activeSection === 'backup'
        ? 'Sao lưu JSON/CSV, Gmail & Phép năm'
        : activeSection === 'notification'
          ? 'Thông báo'
          : '';

  const toggleReminderDay = (day: number) => {
    const current = g.reminderDays ?? [];
    const exists = current.includes(day);
    const next = exists ? current.filter((d) => d !== day) : [...current, day];
    const order = [1, 2, 3, 4, 5, 6, 0];
    next.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    onUpdateGeneral({ reminderDays: next });
  };

  if (activeSection === null) {
    return (
      <div className="space-y-3.5">
        <div className="ios-glass rounded-2xl px-4 py-3.5">
          <h2 className="text-base sm:text-lg font-bold text-slate-900">Cài đặt &amp; Tiện ích</h2>
        </div>

        <div className="ios-glass rounded-3xl divide-y divide-slate-200/70 overflow-hidden">
          <button
            type="button"
            onClick={() => openSection('salary')}
            className="w-full min-h-[72px] px-4 sm:px-5 py-4 flex items-center justify-between gap-3 text-left active:bg-white/60 hover:bg-white/50 transition-colors"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-sky-500/12 flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5 text-sky-600" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  1. Mức lương, Phụ cấp &amp; Hệ số
                </h3>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  Tính công: {formatVnd(s.baseSalary + (s.skillSalary || 0))} · Công:{' '}
                  {s.calculationMode === 'standard' ? 'Theo tháng' : `${s.fixedStandardDays} ngày`} · Lương ngày {g.paydayDay}
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => openSection('backup')}
            className="w-full min-h-[72px] px-4 sm:px-5 py-4 flex items-center justify-between gap-3 text-left active:bg-white/60 hover:bg-white/50 transition-colors"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/12 flex items-center justify-center shrink-0">
                <Database className="w-5 h-5 text-emerald-600" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  2. Sao lưu JSON/CSV, Gmail &amp; Phép năm
                </h3>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  Phép năm: {g.annualLeaveQuota} ngày · Xuất/nhập dữ liệu
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => openSection('notification')}
            className="w-full min-h-[72px] px-4 sm:px-5 py-4 flex items-center justify-between gap-3 text-left active:bg-white/60 hover:bg-white/50 transition-colors"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/12 flex items-center justify-center shrink-0">
                <Bell className="w-5 h-5 text-amber-600" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  3. Thông báo
                </h3>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  {g.reminderEnabled ? 'Đang bật' : 'Đang tắt'} · {formatWeekdayList(g.reminderDays)} · Ca {g.shiftStartTime} – {g.shiftEndTime}
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
          </button>
        </div>

        <p className="text-[11px] text-slate-400 text-center pb-2">
          Phiên bản lưu trữ cục bộ v1 · Chạy ngoại tuyến hoàn toàn
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      <div className="ios-glass rounded-2xl px-2.5 py-2 flex items-center gap-2">
        <button
          type="button"
          onClick={() => openSection(null)}
          aria-label="Quay lại Cài đặt"
          className="min-h-[44px] px-2.5 rounded-xl inline-flex items-center gap-1 text-sky-600 hover:bg-white/70 active:bg-white text-sm font-semibold transition-colors shrink-0"
        >
          <ChevronLeft className="w-5 h-5" />
          <span>Cài đặt</span>
        </button>
        <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate pr-2">
          {sectionTitle}
        </h2>
      </div>

      {/* Group 1: Mức lương & Hệ số */}
      {activeSection === 'salary' && (
        <div className="ios-glass rounded-3xl p-4 sm:p-5 space-y-5">
            {/* Payday Quick Select */}
            <div>
              <label htmlFor="cfg-payday" className="block text-xs font-semibold text-slate-600 mb-2">
                Ngày nhận lương hàng tháng
              </label>
              <div className="grid grid-cols-5 gap-2">
                {[5, 10, 15, 25].map((day) => (
                  <button
                    key={day}
                    type="button"
                    onClick={() => onUpdateGeneral({ paydayDay: day })}
                    className={`min-h-[44px] rounded-2xl text-xs font-bold font-mono-num border transition-colors ${
                      g.paydayDay === day
                        ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                        : 'bg-white/90 text-slate-700 border-slate-200 hover:bg-white'
                    }`}
                  >
                    Ngày {day}
                  </button>
                ))}
                <input
                  id="cfg-payday"
                  type="number"
                  min={1}
                  max={28}
                  inputMode="numeric"
                  aria-label="Ngày nhận lương khác"
                  value={g.paydayDay}
                  onChange={(e) =>
                    onUpdateGeneral({
                      paydayDay: Math.min(28, Math.max(1, Number(e.target.value) || 10)),
                    })
                  }
                  className="min-h-[44px] px-2 text-center rounded-2xl bg-white/90 border border-slate-200 font-mono-num text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            {/* Base, Skill & Insurance Salary */}
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <CurrencyInput
                  id="cfg-base-salary"
                  label="Lương cơ bản"
                  value={s.baseSalary}
                  onChange={(v) => onUpdateSalary({ ...s, baseSalary: v })}
                />
                <CurrencyInput
                  id="cfg-skill-salary"
                  label="Lương tay nghề (cộng vào lương CB)"
                  value={s.skillSalary ?? 0}
                  onChange={(v) => onUpdateSalary({ ...s, skillSalary: v })}
                />
              </div>
              <div className="px-3.5 py-2.5 rounded-2xl bg-sky-50/90 border border-sky-200/70 flex items-center justify-between gap-3 text-xs">
                <span className="text-slate-600 font-medium">
                  Tổng lương tính công (CB + Tay nghề)
                </span>
                <span className="font-mono-num font-bold text-sky-800 whitespace-nowrap shrink-0">
                  {formatVnd(s.baseSalary + (s.skillSalary || 0))}
                </span>
              </div>
              <CurrencyInput
                id="cfg-ins-salary"
                label="Mức đóng BHXH"
                value={s.insuranceSalary}
                onChange={(v) => onUpdateSalary({ ...s, insuranceSalary: v })}
              />
            </div>

            {/* Calculation Mode Segmented Touch Picker */}
            <div>
              <span className="block text-xs font-semibold text-slate-600 mb-2">
                Cách chia công chuẩn
              </span>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-200/70">
                <button
                  type="button"
                  onClick={() => onUpdateSalary({ ...s, calculationMode: 'standard' })}
                  className={`min-h-[44px] rounded-xl px-3 text-xs font-semibold transition-all ${
                    s.calculationMode === 'standard'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Theo tháng (trừ CN)
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSalary({ ...s, calculationMode: 'fixed' })}
                  className={`min-h-[44px] rounded-xl px-3 text-xs font-semibold transition-all ${
                    s.calculationMode === 'fixed'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Cố định ({s.fixedStandardDays} ngày)
                </button>
              </div>
            </div>

            {/* Fixed Standard Days & Hours/Day Quick Tap */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="cfg-fixed-days" className="block text-xs font-semibold text-slate-600 mb-2">
                  Số ngày công cố định
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {[24, 26, 27, 28].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() =>
                        onUpdateSalary({ ...s, fixedStandardDays: d, calculationMode: 'fixed' })
                      }
                      className={`min-h-[44px] rounded-xl text-xs font-bold font-mono-num border transition-colors ${
                        s.fixedStandardDays === d
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white/90 text-slate-700 border-slate-200'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                  <input
                    id="cfg-fixed-days"
                    type="number"
                    min={1}
                    max={31}
                    inputMode="numeric"
                    value={s.fixedStandardDays}
                    onChange={(e) =>
                      onUpdateSalary({
                        ...s,
                        fixedStandardDays: Math.max(1, Number(e.target.value) || 26),
                      })
                    }
                    className="min-h-[44px] px-1.5 text-center rounded-xl bg-white/90 border border-slate-200 font-mono-num text-sm text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="cfg-hours-day" className="block text-xs font-semibold text-slate-600 mb-2">
                  Số giờ / công
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {[8, 10, 12].map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => onUpdateSalary({ ...s, hoursPerDay: h })}
                      className={`min-h-[44px] rounded-xl text-xs font-bold font-mono-num border transition-colors ${
                        s.hoursPerDay === h
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white/90 text-slate-700 border-slate-200'
                      }`}
                    >
                      {h}h
                    </button>
                  ))}
                  <input
                    id="cfg-hours-day"
                    type="number"
                    min={1}
                    max={16}
                    inputMode="numeric"
                    value={s.hoursPerDay}
                    onChange={(e) =>
                      onUpdateSalary({
                        ...s,
                        hoursPerDay: Math.max(1, Number(e.target.value) || 8),
                      })
                    }
                    className="min-h-[44px] px-1.5 text-center rounded-xl bg-white/90 border border-slate-200 font-mono-num text-sm text-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* Allowances & Diligence VR Rules */}
            <div className="pt-2 border-t border-slate-200/70 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-slate-700">Phụ cấp hàng tháng</h4>
                <span className="text-[11px] text-slate-400">Chạm tên để đổi</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    'diligence',
                    'position',
                    'transport',
                    'housing',
                    'toxic',
                  ] as const
                ).map((key) => {
                  const labelVal = s.allowanceLabels?.[key] ?? DEFAULT_ALLOWANCE_LABELS[key];
                  return (
                    <div
                      key={key}
                      className="rounded-2xl bg-white/60 border border-slate-200/80 p-3 space-y-2"
                    >
                      <div className="flex items-center gap-1.5">
                        <input
                          id={`cfg-al-name-${key}`}
                          type="text"
                          aria-label={`Tên ${DEFAULT_ALLOWANCE_LABELS[key]}`}
                          value={labelVal}
                          onChange={(e) => updateAllowanceLabel(key, e.target.value)}
                          onBlur={(e) => {
                            if (!e.target.value.trim()) {
                              updateAllowanceLabel(key, DEFAULT_ALLOWANCE_LABELS[key]);
                            }
                          }}
                          className="flex-1 min-w-0 bg-transparent text-xs font-bold text-slate-700 border-b border-transparent focus:border-sky-500 focus:outline-none py-0.5"
                        />
                        <Edit3 className="w-3.5 h-3.5 text-slate-400 shrink-0 pointer-events-none" />
                      </div>
                      <CurrencyInput
                        id={`cfg-al-${key}`}
                        ariaLabel={labelVal}
                        value={s.allowances[key]}
                        onChange={(v) => updateAllowance(key, v)}
                      />
                    </div>
                  );
                })}

                {(s.customAllowances ?? []).map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-white/75 border border-sky-200/80 p-3 space-y-2"
                  >
                    <div className="flex items-center gap-1.5">
                      <input
                        id={`cfg-al-custom-name-${item.id}`}
                        type="text"
                        aria-label={`Tên phụ cấp khác ${idx + 1}`}
                        value={item.name}
                        placeholder="Nhập tên phụ cấp..."
                        onChange={(e) => updateCustomAllowance(item.id, { name: e.target.value })}
                        className="flex-1 min-w-0 bg-transparent text-xs font-bold text-slate-800 border-b border-slate-200 focus:border-sky-500 focus:outline-none py-0.5"
                      />
                      <button
                        type="button"
                        onClick={() => removeCustomAllowance(item.id)}
                        aria-label={`Xóa ${item.name || 'phụ cấp khác'}`}
                        className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-rose-500 hover:bg-rose-50 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <CurrencyInput
                      id={`cfg-al-custom-val-${item.id}`}
                      ariaLabel={`Số tiền ${item.name || 'phụ cấp khác'}`}
                      value={item.amount}
                      onChange={(v) => updateCustomAllowance(item.id, { amount: v })}
                    />
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={addCustomAllowance}
                className="w-full min-h-[48px] px-4 rounded-2xl border border-dashed border-sky-400 bg-sky-50/70 hover:bg-sky-50 text-sky-700 text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm phụ cấp khác</span>
              </button>

              {/* Meal Allowance Toggle & Mode */}
              <div className="rounded-2xl bg-white/70 border border-slate-200/80 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-1 min-w-0">
                    <input
                      id="cfg-al-name-meal"
                      type="text"
                      aria-label={`Tên ${DEFAULT_ALLOWANCE_LABELS.meal}`}
                      value={s.allowanceLabels?.meal ?? DEFAULT_ALLOWANCE_LABELS.meal}
                      onChange={(e) => updateAllowanceLabel('meal', e.target.value)}
                      onBlur={(e) => {
                        if (!e.target.value.trim()) {
                          updateAllowanceLabel('meal', DEFAULT_ALLOWANCE_LABELS.meal);
                        }
                      }}
                      className="flex-1 min-w-0 bg-transparent text-xs font-bold text-slate-800 border-b border-transparent focus:border-sky-500 focus:outline-none py-0.5"
                    />
                    <Edit3 className="w-3.5 h-3.5 text-slate-400 shrink-0 pointer-events-none" />
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500 shrink-0">Tiền cơm</span>
                </div>

                <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-200/70">
                  <button
                    type="button"
                    onClick={() => onUpdateSalary({ ...s, mealEnabled: false })}
                    className={`min-h-[44px] rounded-xl px-3 text-xs font-semibold transition-all ${
                      !(s.mealEnabled ?? true)
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    Không trả tiền cơm
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSalary({ ...s, mealEnabled: true })}
                    className={`min-h-[44px] rounded-xl px-3 text-xs font-semibold transition-all ${
                      s.mealEnabled ?? true
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    Có trả tiền cơm
                  </button>
                </div>

                {(s.mealEnabled ?? true) && (
                  <div className="space-y-3 pt-1">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onUpdateSalary({ ...s, mealMode: 'daily' })}
                        className={`min-h-[44px] rounded-xl px-3 text-xs font-semibold border transition-colors ${
                          (s.mealMode ?? 'daily') === 'daily'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        Theo ngày đi làm
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateSalary({ ...s, mealMode: 'monthly' })}
                        className={`min-h-[44px] rounded-xl px-3 text-xs font-semibold border transition-colors ${
                          s.mealMode === 'monthly'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        Theo tháng cố định
                      </button>
                    </div>

                    {(s.mealMode ?? 'daily') === 'monthly' ? (
                      <CurrencyInput
                        id="cfg-al-meal"
                        label="Tiền cơm hàng tháng (₫/tháng)"
                        value={s.allowances.meal}
                        onChange={(v) => updateAllowance('meal', v)}
                      />
                    ) : (
                      <CurrencyInput
                        id="cfg-meal-per-day"
                        label="Tiền cơm mỗi ngày công (₫/ngày)"
                        value={s.mealPerDay ?? 30000}
                        onChange={(v) => onUpdateSalary({ ...s, mealPerDay: v })}
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Overtime > 2h Support / Meal Toggle */}
              <div className="rounded-2xl bg-sky-50/70 border border-sky-200/80 p-3.5 space-y-3">
                <div>
                  <h5 className="text-xs font-bold text-slate-800">
                    Tăng ca trên {s.otMealThresholdHours ?? 2}h có trả tiền thêm không?
                  </h5>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Cộng thêm vào phiếu lương cho mỗi ngày có giờ tăng ca đạt ngưỡng
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-200/70">
                  <button
                    type="button"
                    onClick={() => onUpdateSalary({ ...s, otMealEnabled: false })}
                    className={`min-h-[44px] rounded-xl px-3 text-xs font-semibold transition-all ${
                      !s.otMealEnabled
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    Không trả thêm
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSalary({ ...s, otMealEnabled: true })}
                    className={`min-h-[44px] rounded-xl px-3 text-xs font-semibold transition-all ${
                      s.otMealEnabled
                        ? 'bg-sky-600 text-white shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    Có trả thêm
                  </button>
                </div>

                {s.otMealEnabled && (
                  <div className="space-y-3 pt-1">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <span className="block text-xs font-semibold text-slate-600 mb-1.5">
                          Điều kiện giờ tăng ca
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => onUpdateSalary({ ...s, otMealCondition: 'gt' })}
                            className={`min-h-[44px] rounded-xl px-2 text-xs font-semibold border transition-colors ${
                              (s.otMealCondition ?? 'gt') === 'gt'
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-200'
                            }`}
                          >
                            Trên (&gt;) {s.otMealThresholdHours ?? 2}h
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateSalary({ ...s, otMealCondition: 'gte' })}
                            className={`min-h-[44px] rounded-xl px-2 text-xs font-semibold border transition-colors ${
                              s.otMealCondition === 'gte'
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-200'
                            }`}
                          >
                            Từ (≥) {s.otMealThresholdHours ?? 2}h
                          </button>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="cfg-ot-meal-hours"
                          className="block text-xs font-semibold text-slate-600 mb-1.5"
                        >
                          Mốc giờ tăng ca (giờ)
                        </label>
                        <input
                          id="cfg-ot-meal-hours"
                          type="number"
                          min={0.5}
                          max={12}
                          step="0.5"
                          inputMode="decimal"
                          value={s.otMealThresholdHours ?? 2}
                          onChange={(e) =>
                            onUpdateSalary({
                              ...s,
                              otMealThresholdHours: Math.max(0.5, Number(e.target.value) || 2),
                            })
                          }
                          className="w-full min-h-[44px] px-3 rounded-2xl bg-white/90 border border-slate-200 font-mono-num text-sm text-slate-900"
                        />
                      </div>
                    </div>

                    <CurrencyInput
                      id="cfg-ot-meal-amount"
                      label="Số tiền trả mỗi ngày đạt ngưỡng (₫/ngày)"
                      value={s.otMealAmountPerDay ?? 25000}
                      onChange={(v) => onUpdateSalary({ ...s, otMealAmountPerDay: v })}
                    />
                  </div>
                )}
              </div>

              {/* VR Diligence Deduction Rules */}
              <div className="rounded-2xl bg-amber-50/75 border border-amber-200/80 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h5 className="text-xs font-bold text-slate-800">
                      Trừ chuyên cần khi nghỉ Việc riêng (VR)
                    </h5>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {(s.vrDeductionRules ?? []).length === 0
                        ? 'Mặc định: nghỉ VR/PB/KP sẽ mất toàn bộ chuyên cần'
                        : 'Áp dụng mức trừ tương ứng theo số ngày nghỉ VR'}
                    </p>
                  </div>
                </div>

                {(s.vrDeductionRules ?? []).length > 0 && (
                  <div className="space-y-2.5">
                    {(s.vrDeductionRules ?? []).map((rule, idx) => (
                      <div
                        key={rule.id}
                        className="rounded-2xl bg-white/90 border border-amber-200/70 p-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2"
                      >
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-xs font-medium text-slate-600">Từ</span>
                          <input
                            type="number"
                            min={0.5}
                            step="0.5"
                            inputMode="decimal"
                            aria-label={`Số ngày nghỉ VR mức ${idx + 1}`}
                            value={rule.days}
                            onChange={(e) =>
                              updateVrRule(rule.id, {
                                days: Math.max(0.5, Number(e.target.value) || 0.5),
                              })
                            }
                            className="w-16 min-h-[44px] px-2 text-center rounded-xl bg-white border border-slate-200 font-mono-num text-sm font-bold text-slate-900"
                          />
                          <span className="text-xs font-medium text-slate-600">ngày VR → trừ</span>
                        </div>
                        <div className="flex-1 min-w-[120px]">
                          <CurrencyInput
                            id={`cfg-vr-deduct-${rule.id}`}
                            ariaLabel={`Số tiền trừ mức ${idx + 1}`}
                            value={rule.deductAmount}
                            onChange={(v) => updateVrRule(rule.id, { deductAmount: v })}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => removeVrRule(rule.id)}
                          aria-label={`Xóa mức trừ VR ${idx + 1}`}
                          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-rose-500 hover:bg-rose-50 shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={addVrRule}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white hover:bg-amber-100/60 border border-amber-300 text-amber-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Thêm mức trừ ngày VR</span>
                </button>
              </div>
            </div>

            {/* 8 OT Rates */}
            <div className="pt-2 border-t border-slate-200/70">
              <h4 className="text-xs font-bold text-slate-700 mb-3">Hệ số tăng ca &amp; ca đêm (8 mức %)</h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(
                  [
                    { key: 'dayNormal', label: 'TC thường (Ngày %)' },
                    { key: 'daySunday', label: 'Chủ nhật (Ngày %)' },
                    { key: 'dayHoliday', label: 'Ngày lễ (Ngày %)' },
                    { key: 'nightAllowance', label: 'Phụ cấp đêm (+%)' },
                    { key: 'nightNormal', label: 'TC thường (Đêm %)' },
                    { key: 'nightSunday', label: 'Chủ nhật (Đêm %)' },
                    { key: 'nightHoliday', label: 'Ngày lễ (Đêm %)' },
                    { key: 'specialRate', label: 'Mức bổ sung (%)' },
                  ] as const
                ).map((item) => (
                  <div key={item.key}>
                    <label
                      htmlFor={`rate-${item.key}`}
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      {item.label}
                    </label>
                    <input
                      id={`rate-${item.key}`}
                      type="number"
                      min={0}
                      max={600}
                      inputMode="numeric"
                      value={s.overtimeRates[item.key]}
                      onChange={(e) => updateRate(item.key, Number(e.target.value) || 0)}
                      className="w-full min-h-[44px] px-3 rounded-2xl bg-white/90 border border-slate-200 font-mono-num text-sm text-slate-900"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Insurance & Tax */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-3 border-t border-slate-200/70">
              <div>
                <label htmlFor="cfg-bhxh" className="block text-xs font-semibold text-slate-600 mb-1.5">
                  BHXH + BHYT + BHTN (%)
                </label>
                <input
                  id="cfg-bhxh"
                  type="number"
                  step="0.5"
                  inputMode="decimal"
                  value={s.bhxhRate}
                  onChange={(e) => onUpdateSalary({ ...s, bhxhRate: Number(e.target.value) || 0 })}
                  className="w-full min-h-[48px] px-3.5 rounded-2xl bg-white/90 border border-slate-200 font-mono-num text-sm text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="cfg-bhyt-arrears" className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Truy thu BHYT (%)
                </label>
                <input
                  id="cfg-bhyt-arrears"
                  type="number"
                  step="0.5"
                  inputMode="decimal"
                  value={s.bhytArrearsRate}
                  onChange={(e) =>
                    onUpdateSalary({ ...s, bhytArrearsRate: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[48px] px-3.5 rounded-2xl bg-white/90 border border-slate-200 font-mono-num text-sm text-slate-900"
                />
              </div>
              <CurrencyInput
                id="cfg-union"
                label="Kinh phí Công đoàn"
                value={s.unionFee}
                onChange={(v) => onUpdateSalary({ ...s, unionFee: v })}
              />
              <div>
                <span className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Người phụ thuộc &amp; TNCN
                </span>
                <div className="flex items-center gap-2">
                  <div className="flex items-center rounded-2xl bg-white/90 border border-slate-200 overflow-hidden">
                    <button
                      type="button"
                      aria-label="Giảm người phụ thuộc"
                      onClick={() =>
                        onUpdateSalary({ ...s, dependents: Math.max(0, s.dependents - 1) })
                      }
                      className="min-h-[46px] min-w-[42px] flex items-center justify-center text-slate-700 hover:bg-slate-100"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-8 text-center font-mono-num text-sm font-bold text-slate-900">
                      {s.dependents}
                    </span>
                    <button
                      type="button"
                      aria-label="Tăng người phụ thuộc"
                      onClick={() =>
                        onUpdateSalary({ ...s, dependents: Math.min(20, s.dependents + 1) })
                      }
                      className="min-h-[46px] min-w-[42px] flex items-center justify-center text-slate-700 hover:bg-slate-100"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateSalary({ ...s, enablePitTax: !s.enablePitTax })}
                    className={`flex-1 min-h-[48px] px-3 rounded-2xl text-xs font-semibold border transition-colors ${
                      s.enablePitTax
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {s.enablePitTax ? 'Tính TNCN' : 'Tắt TNCN'}
                  </button>
                </div>
              </div>
            </div>
        </div>
      )}

      {/* Group 2: Sao lưu, Nhập/Xuất JSON, Gmail & Phép năm */}
      {activeSection === 'backup' && (
        <div className="ios-glass rounded-3xl p-4 sm:p-5 space-y-5">
            <div>
              <label htmlFor="cfg-leave-quota" className="block text-xs font-semibold text-slate-600 mb-2">
                Hạn mức Phép năm (ngày/năm)
              </label>
              <div className="grid grid-cols-5 gap-2 max-w-md">
                {[12, 14, 15, 18].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onUpdateGeneral({ annualLeaveQuota: q })}
                    className={`min-h-[44px] rounded-2xl text-xs font-bold font-mono-num border transition-colors ${
                      g.annualLeaveQuota === q
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white/90 text-slate-700 border-slate-200'
                    }`}
                  >
                    {q} ngày
                  </button>
                ))}
                <input
                  id="cfg-leave-quota"
                  type="number"
                  min={0}
                  max={60}
                  inputMode="numeric"
                  value={g.annualLeaveQuota}
                  onChange={(e) =>
                    onUpdateGeneral({
                      annualLeaveQuota: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="min-h-[44px] px-2 text-center rounded-2xl bg-white/90 border border-slate-200 font-mono-num text-sm text-slate-900"
                />
              </div>
            </div>

            {/* Backup Folder Permission Status & Picker */}
            <div className="rounded-2xl bg-white/85 border border-slate-200/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/12 text-emerald-700 flex items-center justify-center shrink-0">
                  <FolderCheck className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-slate-900">
                    Quyền thư mục sao lưu trên thiết bị
                  </h4>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                    {backupFolderStatus?.granted
                      ? `Đã cấp quyền lưu trực tiếp vào thư mục "${backupFolderStatus.folderName ?? 'đã chọn'}".`
                      : backupFolderStatus?.canPickFolder
                        ? 'Chưa chọn thư mục sao lưu. Khi bấm Xuất JSON/CSV hoặc bấm nút bên cạnh, máy sẽ hỏi quyền truy cập thư mục.'
                        : 'Thiết bị sẽ lưu tệp sao lưu về thư mục Tải xuống mặc định hoặc chia sẻ qua ứng dụng khác.'}
                  </p>
                </div>
              </div>

              {backupFolderStatus?.canPickFolder ? (
                <button
                  type="button"
                  onClick={() => void onRequestBackupFolderPermission()}
                  className="min-h-[44px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                >
                  {backupFolderStatus.granted ? 'Đổi thư mục lưu' : 'Cấp quyền thư mục'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onShareJson}
                  className="min-h-[44px] px-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Chia sẻ file sao lưu</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={onExportJson}
                className="min-h-[48px] px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Xuất file JSON</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[48px] px-4 rounded-2xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Upload className="w-4 h-4" />
                <span>Nhập file JSON</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
                aria-label="Chọn file sao lưu JSON"
              />

              <button
                type="button"
                onClick={onExportCsv}
                className="min-h-[48px] px-4 rounded-2xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Xuất CSV ({String(month).padStart(2, '0')}/{year})</span>
              </button>

              <button
                type="button"
                onClick={onSendBackupGmail}
                className="min-h-[48px] px-4 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Mail className="w-4 h-4" />
                <span>Gửi sao lưu Gmail</span>
              </button>
            </div>

            <div className="pt-3 border-t border-slate-200/70 grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onLoadDemoMonth}
                className="min-h-[48px] px-4 rounded-2xl bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-800 border border-emerald-200 text-xs font-semibold inline-flex items-center justify-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                <span>Nạp dữ liệu mẫu tháng {month}/{year}</span>
              </button>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="min-h-[48px] px-4 rounded-2xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold inline-flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Xóa toàn bộ dữ liệu</span>
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onResetAll();
                      setConfirmReset(false);
                    }}
                    className="min-h-[48px] px-4 rounded-2xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
                  >
                    Xác nhận xóa hết
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="min-h-[48px] px-3 rounded-2xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold"
                  >
                    Hủy
                  </button>
                </div>
              )}
            </div>
        </div>
      )}

      {/* Group 3: Thông báo */}
      {activeSection === 'notification' && (
        <div className="ios-glass rounded-3xl p-4 sm:p-5 space-y-5">
          {/* Enable Notification Toggle */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Thông báo trên thiết bị</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tự động hiện thông báo vào ca để chấm công nhanh và hỏi giờ tăng ca sau khi tan ca.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                const nextVal = !g.reminderEnabled;
                if (nextVal) {
                  await onRequestEssentialPermissions();
                }
                onUpdateGeneral({ reminderEnabled: nextVal });
              }}
              className={`min-h-[46px] px-4 rounded-2xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                g.reminderEnabled
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {g.reminderEnabled ? 'Đang bật thông báo' : 'Bật thông báo'}
            </button>
          </div>

          {/* Weekday Schedule */}
          <div className="pt-4 border-t border-slate-200/70 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600">
                Các thứ sẽ thông báo
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onUpdateGeneral({ reminderDays: [1, 2, 3, 4, 5] })}
                  className="min-h-[34px] px-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-700"
                >
                  T2 – T6
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateGeneral({ reminderDays: [1, 2, 3, 4, 5, 6] })}
                  className="min-h-[34px] px-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-700"
                >
                  T2 – T7
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateGeneral({ reminderDays: [1, 2, 3, 4, 5, 6, 0] })}
                  className="min-h-[34px] px-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-700"
                >
                  Cả tuần
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {WEEKDAY_OPTIONS.map((opt) => {
                const selected = (g.reminderDays ?? []).includes(opt.day);
                return (
                  <button
                    key={opt.day}
                    type="button"
                    aria-pressed={selected}
                    aria-label={opt.fullLabel}
                    onClick={() => toggleReminderDay(opt.day)}
                    className={`min-h-[44px] rounded-2xl text-xs font-bold border transition-colors ${
                      selected
                        ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                        : 'bg-white/90 text-slate-600 border-slate-200 hover:bg-white'
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Shift Start & End Times */}
          <div className="pt-4 border-t border-slate-200/70 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="cfg-shift-start" className="block text-xs font-semibold text-slate-600 mb-1.5">
                Thời gian bắt đầu ca
              </label>
              <input
                id="cfg-shift-start"
                type="time"
                value={g.shiftStartTime}
                onChange={(e) => onUpdateGeneral({ shiftStartTime: e.target.value })}
                className="w-full min-h-[48px] px-3.5 rounded-2xl bg-white/90 border border-slate-200 font-mono-num text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Hiện thông báo để ấn vào là tự động chấm công ngày hôm đó.
              </p>
            </div>

            <div>
              <label htmlFor="cfg-shift-end" className="block text-xs font-semibold text-slate-600 mb-1.5">
                Thời gian tan ca
              </label>
              <input
                id="cfg-shift-end"
                type="time"
                value={g.shiftEndTime}
                onChange={(e) =>
                  onUpdateGeneral({
                    shiftEndTime: e.target.value,
                    reminderTime: e.target.value,
                  })
                }
                className="w-full min-h-[48px] px-3.5 rounded-2xl bg-white/90 border border-slate-200 font-mono-num text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Sau hết ca, thông báo hỏi hôm nay tăng ca mấy giờ để lưu nhanh.
              </p>
            </div>
          </div>

          {/* Device Permissions & Background Stability */}
          <div className="pt-4 border-t border-slate-200/70 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-slate-800">
                  Quyền trên điện thoại &amp; Chạy ổn định
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Cấp quyền thông báo và lưu trữ bền vững để không bị mất dữ liệu hoặc trễ nhắc ca.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onRequestEssentialPermissions()}
                className="min-h-[44px] px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
              >
                Xin quyền thông báo &amp; ổn định
              </button>
            </div>

            <div className="rounded-2xl bg-white/85 border border-slate-200/80 divide-y divide-slate-200/70 text-xs">
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <span className="font-medium text-slate-700 whitespace-nowrap shrink-0">
                  Thông báo thiết bị
                </span>
                <span className="font-semibold text-slate-900 text-right">
                  {permissionStatus?.notification === 'granted'
                    ? 'Đã cho phép'
                    : permissionStatus?.notification === 'denied'
                      ? 'Đang bị chặn (bật trong Cài đặt máy)'
                      : permissionStatus?.notification === 'default'
                        ? 'Chưa cấp quyền'
                        : 'Chưa hỗ trợ'}
                </span>
              </div>

              <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <span className="font-medium text-slate-700 whitespace-nowrap shrink-0">
                  Lưu trữ bền vững
                </span>
                <span className="font-semibold text-slate-900 text-right">
                  {permissionStatus?.storagePersisted === true
                    ? 'Đã bảo vệ ngoại tuyến'
                    : permissionStatus?.storagePersisted === false
                      ? 'Chưa kích hoạt'
                      : 'Tự động theo máy'}
                </span>
              </div>

              {permissionStatus?.isNativeAndroid && permissionStatus.exactAlarm !== 'n/a' && (
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <span className="font-medium text-slate-700 whitespace-nowrap shrink-0">
                    Hẹn giờ đúng giờ (Android)
                  </span>
                  {permissionStatus.exactAlarm === 'granted' ? (
                    <span className="font-semibold text-slate-900">Đã cho phép</span>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        await openAndroidExactAlarmSettings();
                        await onRefreshPermissions();
                      }}
                      className="min-h-[34px] px-3 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[11px] font-semibold"
                    >
                      Mở cài đặt hẹn giờ
                    </button>
                  )}
                </div>
              )}

              {backupFolderStatus?.canPickFolder && (
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <span className="font-medium text-slate-700 whitespace-nowrap shrink-0">
                    Thư mục sao lưu
                  </span>
                  {backupFolderStatus.granted ? (
                    <span className="font-semibold text-slate-900 text-right truncate">
                      {backupFolderStatus.folderName ?? 'Đã cấp quyền'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void onRequestBackupFolderPermission()}
                      className="min-h-[34px] px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-semibold whitespace-nowrap shrink-0"
                    >
                      Cấp quyền thư mục
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Test Interactive Device Notification Actions */}
          <div className="pt-4 border-t border-slate-200/70 space-y-2.5">
            <span className="block text-xs font-semibold text-slate-600">
              Kiểm tra bảng thông báo trên thiết bị
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onTestNotification('start')}
                className="min-h-[46px] px-4 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition-colors"
              >
                Thử thông báo vào ca ({g.shiftStartTime})
              </button>
              <button
                type="button"
                onClick={() => onTestNotification('end')}
                className="min-h-[46px] px-4 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 transition-colors"
              >
                Thử thông báo tan ca · Hỏi tăng ca
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
