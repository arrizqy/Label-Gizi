import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  Camera,
  FileSpreadsheet,
  HeartPulse,
  ScanLine,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  AppStatePayload,
  DailyGoals,
  MealSlot,
  ProductCategory,
  ProductItem,
  ReminderItem,
  SheetConnectionConfig,
} from './types/nutrition';
import { EDUCATION_LESSONS } from './data/seedData';
import { googleSignIn, initAuth, logout } from './services/firebaseAuth';
import {
  LOCAL_STATE_STORAGE_KEY,
  loadLocalState,
  localDeleteConsumption,
  localDeleteProduct,
  localLogConsumption,
  localSaveProduct,
  localSaveQuizAttempt,
  localSyncProducts,
  localToggleLesson,
  localUpdateGoals,
  localUpdateReminders,
  localUpdateSheetConfig,
  saveLocalState,
} from './services/localAppState';
import { ScannerCatalogView } from './components/ScannerCatalogView';
import { EducationView } from './components/EducationView';
import { ActivityQuizView } from './components/ActivityQuizView';
import { HealthDashboardView } from './components/HealthDashboardView';
import { DatabaseSheetsView } from './components/DatabaseSheetsView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

type ActiveTab = 'scanner' | 'education' | 'activity' | 'dashboard' | 'database';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('scanner');
  const [cameraTrigger, setCameraTrigger] = useState(0);
  const [appState, setAppState] = useState<AppStatePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Google Workspace OAuth state (token held strictly in memory)
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(null);

  // Daily reminder notification state
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );
  const [activeToast, setActiveToast] = useState<{ title: string; message: string } | null>(null);
  const firedRemindersRef = useRef<Set<string>>(new Set());

  const backendModeRef = useRef<'server' | 'local'>('local');
  const eventSourceRef = useRef<EventSource | null>(null);

  const subscribeServerEvents = useCallback(() => {
    if (eventSourceRef.current) return;
    const eventSource = new EventSource('/api/events');
    eventSource.addEventListener('state-updated', (event: MessageEvent) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload?.state) {
          const nextState = payload.state as AppStatePayload;
          setAppState(nextState);
          saveLocalState(nextState);
        }
      } catch {
        // Ignore malformed event frame
      }
    });
    eventSourceRef.current = eventSource;
  }, []);

  const fetchInitialState = useCallback(async () => {
    try {
      const res = await fetch('/api/state', { headers: { Accept: 'application/json' } });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = (await res.json()) as AppStatePayload;
        if (data && Array.isArray(data.products)) {
          backendModeRef.current = 'server';
          setAppState(data);
          saveLocalState(data);
          subscribeServerEvents();
          setLoadError(null);
          return;
        }
      }
    } catch {
      // Static hosting (e.g. Netlify) or offline mode: fall through to local persistent state
    }

    backendModeRef.current = 'local';
    const localData = loadLocalState();
    setAppState(localData);
    setLoadError(null);
  }, [subscribeServerEvents]);

  useEffect(() => {
    let mounted = true;
    fetchInitialState().finally(() => {
      if (mounted) setLoading(false);
    });

    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === LOCAL_STATE_STORAGE_KEY && backendModeRef.current === 'local') {
        setAppState(loadLocalState());
      }
    };
    window.addEventListener('storage', handleStorageSync);

    return () => {
      mounted = false;
      window.removeEventListener('storage', handleStorageSync);
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };
  }, [fetchInitialState]);

  useEffect(() => {
    const unsubscribe = initAuth(
      (user, token) => {
        setGoogleUser(user);
        setGoogleAccessToken(token);
      },
      (user) => {
        setGoogleUser(user);
        setGoogleAccessToken(null);
      }
    );
    return () => unsubscribe();
  }, []);

  const triggerNotification = useCallback((title: string, message: string) => {
    setActiveToast({ title, message });
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(`LabelCerdas: ${title}`, { body: message });
      } catch {
        // Ignore if notification constructor fails in restricted iframe
      }
    }
  }, []);

  // Minute-tick daily reminder scheduler
  useEffect(() => {
    if (!appState?.reminders?.length) return;
    const checkReminders = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      const dateKey = now.toISOString().slice(0, 10);

      for (const rem of appState.reminders) {
        if (!rem.enabled) continue;
        const fireKey = `${dateKey}-${rem.id}-${rem.time}`;
        if (rem.time === hhmm && !firedRemindersRef.current.has(fireKey)) {
          firedRemindersRef.current.add(fireKey);
          triggerNotification(rem.title, rem.message);
        }
      }
    };

    checkReminders();
    const timer = setInterval(checkReminders, 20000);
    return () => clearInterval(timer);
  }, [appState?.reminders, triggerNotification]);

  const handleRequestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotificationPermission(perm);
    if (perm === 'granted') {
      triggerNotification(
        'Pengingat Harian Aktif',
        'LabelCerdas akan mengingatkan Anda untuk memeriksa label gizi dan batas GGL harian.'
      );
    }
  };

  const handleGoogleSignIn = async () => {
    const res = await googleSignIn();
    setGoogleUser(res.user);
    setGoogleAccessToken(res.accessToken);
  };

  const handleGoogleLogout = async () => {
    await logout();
    setGoogleUser(null);
    setGoogleAccessToken(null);
  };

  const getCurrentStateSnapshot = useCallback(
    (): AppStatePayload => appState ?? loadLocalState(),
    [appState]
  );

  const tryServerMutation = useCallback(
    async <T,>(url: string, method: 'POST' | 'PUT' | 'DELETE', body?: unknown): Promise<T | null> => {
      if (backendModeRef.current !== 'server') return null;
      try {
        const res = await fetch(url, {
          method,
          headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          backendModeRef.current = 'local';
          return null;
        }
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Gagal menyimpan perubahan.');
        }
        return data as T;
      } catch (err) {
        if (err instanceof TypeError) {
          backendModeRef.current = 'local';
          return null;
        }
        throw err;
      }
    },
    []
  );

  const handleLogConsumption = async (payload: {
    productId: string;
    productName: string;
    brand: string;
    category: ProductCategory;
    servingWeightG: number;
    nutritionPerServing: ProductItem['nutrition'];
    servingsConsumed: number;
    mealSlot: MealSlot;
  }) => {
    const serverRes = await tryServerMutation<{ state?: AppStatePayload }>(
      '/api/consumption',
      'POST',
      payload
    );
    if (serverRes?.state) {
      setAppState(serverRes.state);
      saveLocalState(serverRes.state);
      return;
    }
    const next = localLogConsumption(getCurrentStateSnapshot(), payload);
    setAppState(next);
  };

  const handleDeleteConsumption = async (id: string) => {
    const serverRes = await tryServerMutation<{ state?: AppStatePayload }>(
      `/api/consumption/${encodeURIComponent(id)}`,
      'DELETE'
    );
    if (serverRes?.state) {
      setAppState(serverRes.state);
      saveLocalState(serverRes.state);
      return;
    }
    const next = localDeleteConsumption(getCurrentStateSnapshot(), id);
    setAppState(next);
  };

  const handleSaveProduct = async (product: Partial<ProductItem>): Promise<ProductItem> => {
    const serverRes = await tryServerMutation<{ product: ProductItem; state?: AppStatePayload }>(
      '/api/products',
      'POST',
      product
    );
    if (serverRes?.state) {
      setAppState(serverRes.state);
      saveLocalState(serverRes.state);
      return serverRes.product;
    }
    const localRes = localSaveProduct(getCurrentStateSnapshot(), product);
    setAppState(localRes.state);
    return localRes.product;
  };

  const handleDeleteProduct = async (id: string) => {
    const serverRes = await tryServerMutation<{ state?: AppStatePayload }>(
      `/api/products/${encodeURIComponent(id)}`,
      'DELETE'
    );
    if (serverRes?.state) {
      setAppState(serverRes.state);
      saveLocalState(serverRes.state);
      return;
    }
    const next = localDeleteProduct(getCurrentStateSnapshot(), id);
    setAppState(next);
  };

  const handleSyncProducts = useCallback(
    async (
      products: ProductItem[],
      mode: 'replace' | 'merge',
      sheetConfig?: Partial<SheetConnectionConfig>
    ) => {
      const serverRes = await tryServerMutation<{ state?: AppStatePayload }>(
        '/api/products/sync',
        'POST',
        { products, mode, sheetConfig }
      );
      if (serverRes?.state) {
        setAppState(serverRes.state);
        saveLocalState(serverRes.state);
        return;
      }
      setAppState((prev) =>
        localSyncProducts(prev ?? loadLocalState(), products, mode, sheetConfig)
      );
    },
    [tryServerMutation]
  );

  const handleUpdateSheetConfig = async (config: SheetConnectionConfig) => {
    const serverRes = await tryServerMutation<{ state?: AppStatePayload }>(
      '/api/sheet-config',
      'PUT',
      config
    );
    if (serverRes?.state) {
      setAppState(serverRes.state);
      saveLocalState(serverRes.state);
      return;
    }
    const next = localUpdateSheetConfig(getCurrentStateSnapshot(), config);
    setAppState(next);
  };

  const handleUpdateGoals = async (goals: DailyGoals) => {
    const serverRes = await tryServerMutation<{ state?: AppStatePayload }>(
      '/api/goals',
      'PUT',
      goals
    );
    if (serverRes?.state) {
      setAppState(serverRes.state);
      saveLocalState(serverRes.state);
      return;
    }
    const next = localUpdateGoals(getCurrentStateSnapshot(), goals);
    setAppState(next);
  };

  const handleUpdateReminders = async (reminders: ReminderItem[]) => {
    const serverRes = await tryServerMutation<{ state?: AppStatePayload }>(
      '/api/reminders',
      'PUT',
      { reminders }
    );
    if (serverRes?.state) {
      setAppState(serverRes.state);
      saveLocalState(serverRes.state);
      return;
    }
    const next = localUpdateReminders(getCurrentStateSnapshot(), reminders);
    setAppState(next);
  };

  const handleToggleLesson = async (lessonId: string) => {
    const serverRes = await tryServerMutation<{ state?: AppStatePayload }>(
      '/api/lessons/toggle',
      'POST',
      { lessonId }
    );
    if (serverRes?.state) {
      setAppState(serverRes.state);
      saveLocalState(serverRes.state);
      return;
    }
    const next = localToggleLesson(getCurrentStateSnapshot(), lessonId);
    setAppState(next);
  };

  const handleSaveQuizAttempt = async (payload: {
    score: number;
    totalQuestions: number;
    weakTopics: string[];
  }) => {
    const serverRes = await tryServerMutation<{ state?: AppStatePayload }>(
      '/api/quiz-attempts',
      'POST',
      payload
    );
    if (serverRes?.state) {
      setAppState(serverRes.state);
      saveLocalState(serverRes.state);
      return;
    }
    const next = localSaveQuizAttempt(getCurrentStateSnapshot(), payload);
    setAppState(next);
  };

  const navigateTab = (tab: string) => {
    if (
      tab === 'scanner' ||
      tab === 'education' ||
      tab === 'activity' ||
      tab === 'dashboard' ||
      tab === 'database'
    ) {
      setCameraTrigger(0);
      setActiveTab(tab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const jumpToScanner = () => {
    setActiveTab('scanner');
    setCameraTrigger((c) => c + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navItems: {
    id: ActiveTab;
    label: string;
    mobileLabel: string;
    mobileTitle: string;
    Icon: React.FC<{ className?: string }>;
  }[] = [
    {
      id: 'scanner',
      label: 'Pemindai & Produk',
      mobileLabel: 'Pindai',
      mobileTitle: 'Pindai & Produk',
      Icon: ScanLine,
    },
    {
      id: 'education',
      label: 'Edukasi Gizi',
      mobileLabel: 'Edukasi',
      mobileTitle: 'Edukasi Label',
      Icon: BookOpen,
    },
    {
      id: 'activity',
      label: 'Aktivitas & Kuis',
      mobileLabel: 'Kuis',
      mobileTitle: 'Aktivitas & Kuis',
      Icon: Award,
    },
    {
      id: 'dashboard',
      label: 'Dashboard',
      mobileLabel: 'Kesehatan',
      mobileTitle: 'Analisis Kesehatan',
      Icon: HeartPulse,
    },
    {
      id: 'database',
      label: 'Database & Sheet',
      mobileLabel: 'Sheet',
      mobileTitle: 'Database & Sheet',
      Icon: FileSpreadsheet,
    },
  ];

  const activeNavMeta = navItems.find((item) => item.id === activeTab) || navItems[0];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Desktop 3-Zone Top Navigation Bar */}
      <header className="hidden md:block bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigateTab('scanner')}
            className="text-xl font-display font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            LabelCerdas
          </button>

          {/* Zone 2: 5 Single-Line Navigation Links */}
          <nav className="flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTab(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  activeTab === item.id
                    ? 'border-emerald-600 text-slate-900 font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={jumpToScanner}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Pindai Label
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Smartphone Top App Bar (48px height, <=15% combined sticky cap) */}
      <header className="md:hidden sticky top-0 z-30 h-12 bg-white/90 backdrop-blur-md border-b border-slate-200 px-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigateTab('scanner')}
          className="text-base font-display font-bold tracking-tight text-emerald-700 whitespace-nowrap shrink-0 min-h-[40px] flex items-center px-1"
        >
          LabelCerdas
        </button>

        <span className="text-sm font-semibold text-slate-900 truncate">
          {activeNavMeta.mobileTitle}
        </span>

        <div className="flex items-center justify-end shrink-0">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={jumpToScanner}
            aria-label="Pindai Label Kamera"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 active:scale-[0.96] transition-transform"
          >
            <Camera className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* In-App Daily Reminder Notification Toast (sits cleanly above bottom tab bar on mobile) */}
      {activeToast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-5 right-4 left-4 sm:left-auto z-50 sm:max-w-sm bg-slate-900 text-white rounded-2xl p-4 shadow-xl border border-slate-700 flex items-start gap-3"
        >
          <Bell className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-1 flex-1 min-w-0">
            <p className="text-sm font-bold">{activeToast.title}</p>
            <p className="text-xs text-slate-300 leading-relaxed">{activeToast.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setActiveToast(null)}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
            aria-label="Tutup pengingat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <OfflineIndicator />

      {/* Main Content Container (pb-24 on mobile leaves clear breathing room above fixed bottom tab bar) */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-24 md:py-10">
        {loading ? (
          <div className="space-y-5 animate-pulse">
            <div className="h-56 bg-slate-200 rounded-2xl" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="h-40 bg-slate-200 rounded-2xl" />
              <div className="h-40 bg-slate-200 rounded-2xl" />
              <div className="h-40 bg-slate-200 rounded-2xl" />
            </div>
          </div>
        ) : loadError || !appState ? (
          <div className="bg-white border border-red-200 rounded-2xl p-8 text-center space-y-3">
            <p className="text-base font-bold text-slate-900">Gagal memuat aplikasi</p>
            <p className="text-sm text-slate-600">{loadError}</p>
            <button
              type="button"
              onClick={fetchInitialState}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer"
            >
              Coba Lagi
            </button>
          </div>
        ) : (
          <>
            {activeTab === 'scanner' && (
              <ScannerCatalogView
                products={appState.products}
                cameraTrigger={cameraTrigger}
                onLogConsumption={handleLogConsumption}
                onSaveProduct={handleSaveProduct}
                onNavigateTab={navigateTab}
              />
            )}

            {activeTab === 'education' && (
              <EducationView
                completedLessons={appState.completedLessons}
                onToggleLesson={handleToggleLesson}
              />
            )}

            {activeTab === 'activity' && (
              <ActivityQuizView
                quizAttempts={appState.quizAttempts}
                onSaveQuizAttempt={handleSaveQuizAttempt}
              />
            )}

            {activeTab === 'dashboard' && (
              <HealthDashboardView
                consumption={appState.consumption}
                goals={appState.goals}
                reminders={appState.reminders}
                quizAttempts={appState.quizAttempts}
                completedLessonsCount={appState.completedLessons.length}
                totalLessonsCount={EDUCATION_LESSONS.length}
                sheetConfig={appState.sheetConfig}
                lastUpdated={appState.lastUpdated}
                notificationPermission={notificationPermission}
                onRequestNotificationPermission={handleRequestNotificationPermission}
                onSendTestNotification={() =>
                  triggerNotification(
                    'Pengingat Label Gizi',
                    'Jangan lupa cek takaran saji & batas gula harian (maksimal 50 g / 4 sdm).'
                  )
                }
                onUpdateReminders={handleUpdateReminders}
                onUpdateGoals={handleUpdateGoals}
                onDeleteConsumption={handleDeleteConsumption}
                onNavigateTab={navigateTab}
              />
            )}

            {activeTab === 'database' && (
              <DatabaseSheetsView
                products={appState.products}
                sheetConfig={appState.sheetConfig}
                googleUser={googleUser}
                googleAccessToken={googleAccessToken}
                onGoogleSignIn={handleGoogleSignIn}
                onGoogleLogout={handleGoogleLogout}
                onSyncProducts={handleSyncProducts}
                onSaveProduct={handleSaveProduct}
                onDeleteProduct={handleDeleteProduct}
                onUpdateSheetConfig={handleUpdateSheetConfig}
              />
            )}
          </>
        )}
      </main>

      {/* Desktop Quiet Footer (hidden on mobile where bottom tab bar serves as thumb anchor) */}
      <footer className="hidden md:block bg-white border-t border-slate-200 mt-12">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 py-6 flex items-center justify-between gap-4 text-xs text-slate-500">
          <p>LabelCerdas · Edukasi Informasi Nilai Gizi &amp; Food Grading Kemasan</p>
          <p>Mengacu batas GGL Kemenkes RI (Gula 50 g · Natrium 2000 mg · Lemak 67 g per hari)</p>
        </div>
      </footer>

      {/* Fixed Mobile Smartphone Bottom Tab Bar (64px height + safe-area) */}
      <nav
        aria-label="Navigasi Smartphone"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-16 px-1">
          {navItems.map(({ id, mobileLabel, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => navigateTab(id)}
                className={`min-h-[48px] flex flex-col items-center justify-center rounded-xl transition-all active:scale-[0.95] cursor-pointer ${
                  isActive
                    ? 'text-emerald-700 bg-emerald-50/80'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                <span
                  className={`text-[10px] tracking-tight mt-1 whitespace-nowrap ${
                    isActive ? 'font-bold' : 'font-medium'
                  }`}
                >
                  {mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
