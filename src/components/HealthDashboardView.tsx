import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Settings2,
  RefreshCw,
} from 'lucide-react';
import {
  ConsumptionEntry,
  DailyGoals,
  FoodGrade,
  GRADE_META,
  MealSlot,
  QuizAttempt,
  ReminderItem,
  SheetConnectionConfig,
} from '../types/nutrition';

interface HealthDashboardViewProps {
  consumption: ConsumptionEntry[];
  goals: DailyGoals;
  reminders: ReminderItem[];
  quizAttempts: QuizAttempt[];
  completedLessonsCount: number;
  totalLessonsCount: number;
  sheetConfig: SheetConnectionConfig;
  lastUpdated: string;
  notificationPermission: NotificationPermission | 'unsupported';
  onRequestNotificationPermission: () => Promise<void>;
  onSendTestNotification: () => void;
  onUpdateReminders: (reminders: ReminderItem[]) => Promise<void>;
  onUpdateGoals: (goals: DailyGoals) => Promise<void>;
  onDeleteConsumption: (id: string) => Promise<void>;
  onNavigateTab: (tab: string) => void;
}

export const HealthDashboardView: React.FC<HealthDashboardViewProps> = ({
  consumption,
  goals,
  reminders,
  quizAttempts,
  completedLessonsCount,
  totalLessonsCount,
  sheetConfig,
  lastUpdated,
  notificationPermission,
  onRequestNotificationPermission,
  onSendTestNotification,
  onUpdateReminders,
  onUpdateGoals,
  onDeleteConsumption,
  onNavigateTab,
}) => {
  const [mealFilter, setMealFilter] = useState<'Semua' | MealSlot>('Semua');
  const [editingGoals, setEditingGoals] = useState(false);
  const [draftGoals, setDraftGoals] = useState<DailyGoals>(goals);
  const [newReminderTitle, setNewReminderTitle] = useState('');
  const [newReminderTime, setNewReminderTime] = useState('15:30');
  const [newReminderMsg, setNewReminderMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const todayKey = new Date().toISOString().slice(0, 10);

  const todayEntries = useMemo(
    () => consumption.filter((c) => c.consumedAt.slice(0, 10) === todayKey),
    [consumption, todayKey]
  );

  const filteredHistory = useMemo(
    () =>
      consumption.filter((c) => (mealFilter === 'Semua' ? true : c.mealSlot === mealFilter)),
    [consumption, mealFilter]
  );

  const todayTotals = useMemo(() => {
    return todayEntries.reduce(
      (acc, entry) => ({
        calories: acc.calories + entry.nutritionTotal.calories,
        sugarG: acc.sugarG + entry.nutritionTotal.sugarG,
        sodiumMg: acc.sodiumMg + entry.nutritionTotal.sodiumMg,
        saturatedFatG: acc.saturatedFatG + entry.nutritionTotal.saturatedFatG,
        proteinG: acc.proteinG + entry.nutritionTotal.proteinG,
        fiberG: acc.fiberG + entry.nutritionTotal.fiberG,
      }),
      { calories: 0, sugarG: 0, sodiumMg: 0, saturatedFatG: 0, proteinG: 0, fiberG: 0 }
    );
  }, [todayEntries]);

  // 7-day trend dataset
  const sevenDayTrend = useMemo(() => {
    const days: { dateKey: string; label: string; calories: number; sugarG: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('id-ID', { weekday: 'short' });
      const entries = consumption.filter((c) => c.consumedAt.slice(0, 10) === key);
      days.push({
        dateKey: key,
        label,
        calories: Math.round(entries.reduce((s, e) => s + e.nutritionTotal.calories, 0)),
        sugarG: Math.round(entries.reduce((s, e) => s + e.nutritionTotal.sugarG, 0) * 10) / 10,
      });
    }
    return days;
  }, [consumption]);

  // Grade distribution across all logged items
  const gradeCounts = useMemo(() => {
    const counts: Record<FoodGrade, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
    consumption.forEach((c) => {
      counts[c.grade] = (counts[c.grade] || 0) + 1;
    });
    return counts;
  }, [consumption]);

  const healthyCount = gradeCounts.A + gradeCounts.B;
  const healthyRatio =
    consumption.length > 0 ? Math.round((healthyCount / consumption.length) * 100) : 0;

  const getLimitStatus = (val: number, max: number, isMinimumGoal = false) => {
    const pct = max > 0 ? Math.round((val / max) * 100) : 0;
    if (isMinimumGoal) {
      if (pct >= 80) {
        return { label: 'TERPENUHI', color: 'text-emerald-700', bar: 'bg-emerald-600', Icon: CheckCircle2 };
      }
      return { label: 'DALAM PROGRES', color: 'text-slate-600', bar: 'bg-sky-600', Icon: CheckCircle2 };
    }
    if (pct > 100) {
      return { label: 'MELEBIHI BATAS', color: 'text-red-700', bar: 'bg-red-600', Icon: ShieldAlert };
    }
    if (pct >= 75) {
      return { label: 'MENDEKATI BATAS', color: 'text-amber-700', bar: 'bg-amber-500', Icon: AlertTriangle };
    }
    return { label: 'AMAN', color: 'text-emerald-700', bar: 'bg-emerald-600', Icon: CheckCircle2 };
  };

  const handleSaveGoals = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateGoals(draftGoals);
      setEditingGoals(false);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleReminder = async (id: string) => {
    const updated = reminders.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r));
    await onUpdateReminders(updated);
  };

  const handleDeleteReminder = async (id: string) => {
    const updated = reminders.filter((r) => r.id !== id);
    await onUpdateReminders(updated);
  };

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReminderTitle.trim()) return;
    const next: ReminderItem = {
      id: `rem-${Date.now()}`,
      title: newReminderTitle.trim(),
      message:
        newReminderMsg.trim() ||
        'Periksa label gizi dan takaran saji sebelum mengonsumsi makanan kemasan.',
      time: newReminderTime,
      enabled: true,
    };
    await onUpdateReminders([...reminders, next]);
    setNewReminderTitle('');
    setNewReminderMsg('');
  };

  const maxTrendSugar = Math.max(goals.sugarG, ...sevenDayTrend.map((d) => d.sugarG), 10);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-emerald-700">
            Dashboard Analisis Kesehatan · Tersinkronisasi Real-Time
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Pantauan GGL Harian &amp; Riwayat Konsumsi
          </h1>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            Pembaruan terakhir:{' '}
            {new Date(lastUpdated).toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })}{' '}
            ·{' '}
            {sheetConfig.mode !== 'none'
              ? `Terhubung ke Sheet: ${sheetConfig.spreadsheetTitle || 'Spreadsheet Publik'}`
              : 'Database lokal aktif'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setDraftGoals(goals);
              setEditingGoals((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap cursor-pointer"
          >
            <Settings2 className="w-4 h-4" />
            Atur Target Harian
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('scanner')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Pindai / Catat Produk
          </button>
        </div>
      </div>

      {/* Optional Daily Target Editor */}
      {editingGoals && (
        <form
          onSubmit={handleSaveGoals}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-slate-900">
            Sesuaikan Batas Gizi Harian Personal
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { key: 'calories' as const, label: 'Kalori (kkal)' },
              { key: 'sugarG' as const, label: 'Batas Gula (g)' },
              { key: 'sodiumMg' as const, label: 'Batas Natrium (mg)' },
              { key: 'saturatedFatG' as const, label: 'Batas Lemak Jenuh (g)' },
              { key: 'proteinG' as const, label: 'Target Protein (g)' },
              { key: 'fiberG' as const, label: 'Target Serat (g)' },
            ].map((field) => (
              <div key={field.key}>
                <label className="block text-xs text-slate-600 mb-1">{field.label}</label>
                <input
                  type="number"
                  min={1}
                  value={draftGoals[field.key]}
                  onChange={(e) =>
                    setDraftGoals((prev) => ({
                      ...prev,
                      [field.key]: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
                />
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingGoals(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Simpan Target
            </button>
          </div>
        </form>
      )}

      {/* Summary KPI Strip (2-col mobile tracker cards with SVG progress rings) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {(() => {
          const calPct = Math.min(100, Math.round((todayTotals.calories / Math.max(1, goals.calories)) * 100));
          const r = 18;
          const circ = 2 * Math.PI * r;
          const offset = circ - (calPct / 100) * circ;
          return (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-xs text-slate-500 truncate">Energi Hari Ini</p>
                <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {Math.round(todayTotals.calories)}
                </p>
                <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                  / {goals.calories} kkal
                </p>
              </div>
              <svg className="w-12 h-12 shrink-0 -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
                <circle cx="22" cy="22" r={r} fill="none" stroke="#e2e8f0" strokeWidth="4" />
                <circle
                  cx="22"
                  cy="22"
                  r={r}
                  fill="none"
                  stroke={calPct > 100 ? '#dc2626' : '#059669'}
                  strokeWidth="4"
                  strokeDasharray={circ}
                  strokeDashoffset={offset}
                  strokeLinecap="round"
                />
              </svg>
            </div>
          );
        })()}

        {(() => {
          const r = 18;
          const circ = 2 * Math.PI * r;
          const offset = circ - (healthyRatio / 100) * circ;
          return (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-xs text-slate-500 truncate">Pilihan Sehat</p>
                <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-emerald-700">
                  {healthyRatio}%
                </p>
                <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                  {healthyCount}/{consumption.length} item A–B
                </p>
              </div>
              <svg className="w-12 h-12 shrink-0 -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
                <circle cx="22" cy="22" r={r} fill="none" stroke="#e2e8f0" strokeWidth="4" />
                <circle
                  cx="22"
                  cy="22"
                  r={r}
                  fill="none"
                  stroke="#059669"
                  strokeWidth="4"
                  strokeDasharray={circ}
                  strokeDashoffset={offset}
                  strokeLinecap="round"
                />
              </svg>
            </div>
          );
        })()}

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-1">
          <p className="text-xs text-slate-500 truncate">Kuis Pemahaman</p>
          <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900">
            {quizAttempts[0] ? `${quizAttempts[0].percentage}%` : '—'}
          </p>
          <p className="text-[11px] text-slate-500">
            Modul: {completedLessonsCount}/{totalLessonsCount} selesai
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-1">
          <p className="text-xs text-slate-500 truncate">Pengingat Aktif</p>
          <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900">
            {reminders.filter((r) => r.enabled).length}{' '}
            <span className="text-xs font-normal text-slate-500">jadwal</span>
          </p>
          <p className="text-[11px] text-slate-500">
            {notificationPermission === 'granted' ? 'Notifikasi aktif' : 'Mode in-app'}
          </p>
        </div>
      </section>

      {/* Daily GGL Progress & 7-Day Trend */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Daily GGL Bars */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Monitor Batas GGL Hari Ini (Gula, Garam, Lemak &amp; Serat)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Mengacu batas harian Kemenkes RI dan target personal Anda.
            </p>
          </div>

          <div className="space-y-4">
            {[
              {
                label: 'Gula Total',
                val: todayTotals.sugarG,
                max: goals.sugarG,
                unit: 'g',
                note: `Setara ${(todayTotals.sugarG / 4).toFixed(1)} sendok teh`,
                isMin: false,
              },
              {
                label: 'Garam (Natrium)',
                val: todayTotals.sodiumMg,
                max: goals.sodiumMg,
                unit: 'mg',
                note: 'Batas aman dewasa 2000 mg/hari',
                isMin: false,
              },
              {
                label: 'Lemak Jenuh',
                val: todayTotals.saturatedFatG,
                max: goals.saturatedFatG,
                unit: 'g',
                note: 'Maksimal ~10% kalori harian',
                isMin: false,
              },
              {
                label: 'Serat Pangan (Target Minimal)',
                val: todayTotals.fiberG,
                max: goals.fiberG,
                unit: 'g',
                note: 'Membantu kontrol gula darah & pencernaan',
                isMin: true,
              },
              {
                label: 'Protein (Target Minimal)',
                val: todayTotals.proteinG,
                max: goals.proteinG,
                unit: 'g',
                note: 'Mendukung metabolisme & rasa kenyang',
                isMin: true,
              },
            ].map((item) => {
              const pct = item.max > 0 ? Math.min(100, Math.round((item.val / item.max) * 100)) : 0;
              const status = getLimitStatus(item.val, item.max, item.isMin);
              const StatusIcon = status.Icon;

              return (
                <div key={item.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <span className="font-semibold text-slate-900">{item.label}</span>
                      <span className="text-slate-400 ml-2">{item.note}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`inline-flex items-center gap-1 font-semibold ${status.color}`}>
                        <StatusIcon className="w-3.5 h-3.5" />
                        {status.label}
                      </span>
                      <span className="font-mono font-bold tabular-nums text-slate-900">
                        {item.val.toFixed(1)} / {item.max} {item.unit}
                      </span>
                    </div>
                  </div>
                  <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${status.bar}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 7-Day Sugar Chart + Grade Distribution */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Tren Gula 7 Hari Terakhir</h2>
            <p className="text-xs text-slate-500">Garis putus menandai batas harian {goals.sugarG} g</p>
          </div>

          <div className="relative h-44 flex items-end justify-between gap-2 pt-4 pb-2 border-b border-slate-200">
            {/* Threshold line */}
            <div
              className="absolute inset-x-0 border-t border-dashed border-amber-500 pointer-events-none"
              style={{
                bottom: `${Math.min(95, (goals.sugarG / maxTrendSugar) * 100)}%`,
              }}
            />
            {sevenDayTrend.map((day) => {
              const heightPct = Math.max(4, Math.round((day.sugarG / maxTrendSugar) * 100));
              const over = day.sugarG > goals.sugarG;
              return (
                <div key={day.dateKey} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-[10px] font-mono tabular-nums text-slate-500">
                    {day.sugarG > 0 ? `${day.sugarG}g` : '0'}
                  </span>
                  <div className="w-full max-w-[32px] h-28 flex items-end justify-center">
                    <div
                      className={`w-full rounded-t-md transition-all ${
                        over ? 'bg-red-500' : day.sugarG > 0 ? 'bg-emerald-600' : 'bg-slate-200'
                      }`}
                      style={{ height: `${day.sugarG > 0 ? heightPct : 6}%` }}
                      title={`${day.dateKey}: ${day.sugarG} g gula, ${day.calories} kkal`}
                    />
                  </div>
                  <span className="text-[11px] font-medium text-slate-600">{day.label}</span>
                </div>
              );
            })}
          </div>

          {/* Grade Distribution */}
          <div className="space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">Distribusi Grade Konsumsi</h3>
            <div className="grid grid-cols-5 gap-2">
              {(['A', 'B', 'C', 'D', 'E'] as FoodGrade[]).map((g) => (
                <div
                  key={g}
                  className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-center"
                >
                  <span
                    className={`inline-block w-6 h-6 leading-6 rounded text-xs font-mono font-bold ${GRADE_META[g].badgeClass}`}
                  >
                    {g}
                  </span>
                  <p className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {gradeCounts[g]}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Personal Consumption History + Daily Reminders */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Consumption History Table */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Riwayat Konsumsi Personal</h2>
              <p className="text-xs text-slate-500">
                Catatan produk kemasan yang Anda konsumsi beserta beban GGL-nya.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
              {(['Semua', 'Sarapan', 'Makan Siang', 'Makan Malam', 'Camilan'] as const).map(
                (slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setMealFilter(slot)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                      mealFilter === slot
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {slot}
                  </button>
                )
              )}
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-slate-200 rounded-xl space-y-2">
              <p className="text-sm font-semibold text-slate-800">
                Belum ada catatan konsumsi untuk filter ini
              </p>
              <button
                type="button"
                onClick={() => onNavigateTab('scanner')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
              >
                Catat Produk Pertama
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredHistory.map((entry) => (
                <div
                  key={entry.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-lg ${GRADE_META[entry.grade].badgeClass} font-mono font-bold text-sm flex items-center justify-center shrink-0 mt-0.5`}
                    >
                      {entry.grade}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {entry.productName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {entry.mealSlot} · {entry.servingsConsumed}x sajian ·{' '}
                        {new Date(entry.consumedAt).toLocaleString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div className="text-right text-xs font-mono tabular-nums text-slate-700">
                      <span className="font-semibold text-slate-900">
                        {Math.round(entry.nutritionTotal.calories)} kkal
                      </span>{' '}
                      · Gula {entry.nutritionTotal.sugarG}g · Na {Math.round(entry.nutritionTotal.sodiumMg)}mg
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteConsumption(entry.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      aria-label={`Hapus ${entry.productName}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Daily Reminder Notifications Panel */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Notifikasi Pengingat Harian</h2>
              <p className="text-xs text-slate-500">
                Pengingat otomatis untuk mengecek label gizi &amp; batas GGL setiap hari.
              </p>
            </div>
            <BellRing className="w-5 h-5 text-emerald-700 shrink-0" />
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-700">
              Izin Browser:{' '}
              <strong>
                {notificationPermission === 'granted'
                  ? 'Aktif'
                  : notificationPermission === 'denied'
                  ? 'Diblokir Browser'
                  : notificationPermission === 'unsupported'
                  ? 'Pengingat In-App Aktif'
                  : 'Belum Diaktifkan'}
              </strong>
            </span>
            <div className="flex items-center gap-2">
              {notificationPermission !== 'granted' && notificationPermission !== 'unsupported' && (
                <button
                  type="button"
                  onClick={onRequestNotificationPermission}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  Aktifkan Notifikasi
                </button>
              )}
              <button
                type="button"
                onClick={onSendTestNotification}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 whitespace-nowrap cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5" />
                Uji Sekarang
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {reminders.map((rem) => (
              <div key={rem.id} className="py-3 flex items-start justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold tabular-nums text-emerald-700">
                      {rem.time}
                    </span>
                    <span className="text-sm font-semibold text-slate-900 truncate">
                      {rem.title}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">{rem.message}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleReminder(rem.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      rem.enabled
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                    }`}
                  >
                    {rem.enabled ? 'Aktif' : 'Nonaktif'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteReminder(rem.id)}
                    className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                    aria-label="Hapus pengingat"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddReminder} className="pt-3 border-t border-slate-100 space-y-2.5">
            <p className="text-xs font-semibold text-slate-700">Tambah Jadwal Pengingat Baru</p>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="time"
                value={newReminderTime}
                onChange={(e) => setNewReminderTime(e.target.value)}
                className="px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-mono"
              />
              <input
                type="text"
                value={newReminderTitle}
                onChange={(e) => setNewReminderTitle(e.target.value)}
                placeholder="Judul pengingat..."
                className="col-span-2 px-3 py-2 rounded-lg border border-slate-200 text-xs"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newReminderMsg}
                onChange={(e) => setNewReminderMsg(e.target.value)}
                placeholder="Pesan pengingat (opsional)..."
                className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-xs"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                Tambah
              </button>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
};
