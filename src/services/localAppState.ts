import {
  AppStatePayload,
  calculateFoodGrade,
  ConsumptionEntry,
  DailyGoals,
  generatePlainSummary,
  MealSlot,
  NutritionFacts,
  ProductCategory,
  ProductItem,
  QuizAttempt,
  ReminderItem,
  SheetConnectionConfig,
} from '../types/nutrition';
import { DEFAULT_GOALS, DEFAULT_REMINDERS, SEED_PRODUCTS } from '../data/seedData';

const STORAGE_KEY = 'labelcerdas_app_state_v1';

const VALID_CATEGORIES: ProductCategory[] = [
  'Minuman',
  'Sereal & Camilan',
  'Susu & Yogurt',
  'Mi & Makanan Instan',
  'Bumbu & Saus',
];

const VALID_MEAL_SLOTS: MealSlot[] = [
  'Sarapan',
  'Makan Siang',
  'Makan Malam',
  'Camilan',
];

function safeStr(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen);
}

function safeNum(val: unknown, maxVal = 100000, fallback = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(n, maxVal);
}

function sanitizeNutrition(raw: Partial<NutritionFacts> | undefined): NutritionFacts {
  return {
    calories: Math.round(safeNum(raw?.calories, 10000, 0) * 10) / 10,
    sugarG: Math.round(safeNum(raw?.sugarG, 1000, 0) * 10) / 10,
    sodiumMg: Math.round(safeNum(raw?.sodiumMg, 50000, 0) * 10) / 10,
    saturatedFatG: Math.round(safeNum(raw?.saturatedFatG, 500, 0) * 10) / 10,
    totalFatG: Math.round(safeNum(raw?.totalFatG, 500, 0) * 10) / 10,
    proteinG: Math.round(safeNum(raw?.proteinG, 500, 0) * 10) / 10,
    fiberG: Math.round(safeNum(raw?.fiberG, 500, 0) * 10) / 10,
    carbsG: Math.round(safeNum(raw?.carbsG, 1000, 0) * 10) / 10,
  };
}

function sanitizeProduct(
  raw: Record<string, unknown>,
  sourceOverride?: ProductItem['source']
): ProductItem | null {
  const name = safeStr(raw.name, 140);
  if (!name) return null;
  const brand = safeStr(raw.brand, 100, 'Umum') || 'Umum';
  const categoryRaw = safeStr(raw.category, 60) as ProductCategory;
  const category: ProductCategory = VALID_CATEGORIES.includes(categoryRaw)
    ? categoryRaw
    : 'Sereal & Camilan';
  const servingSize = safeStr(raw.servingSize, 40, '100 g') || '100 g';
  const servingWeightG = safeNum(raw.servingWeightG, 5000, 100) || 100;
  const servingsPerPack = safeNum(raw.servingsPerPack, 200, 1) || 1;
  const nutrition = sanitizeNutrition(raw.nutrition as Partial<NutritionFacts>);
  const graded = calculateFoodGrade(nutrition, servingWeightG, category);
  const rawId = safeStr(raw.id, 100);
  const id =
    rawId && /^[a-zA-Z0-9_-]+$/.test(rawId)
      ? rawId
      : `prod-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const imageUrlRaw = safeStr(raw.imageUrl, 300);
  const imageUrl =
    imageUrlRaw && (imageUrlRaw.startsWith('/src/assets/') || imageUrlRaw.startsWith('https://'))
      ? imageUrlRaw
      : undefined;

  return {
    id,
    name,
    brand,
    category,
    servingSize,
    servingWeightG,
    servingsPerPack,
    nutrition,
    grade: graded.grade,
    gradeScore: graded.score,
    isHealthierChoice: graded.isHealthierChoice,
    summary:
      safeStr(raw.summary, 400) ||
      generatePlainSummary(name, nutrition, graded.grade, servingsPerPack),
    notes: safeStr(raw.notes, 200) || undefined,
    imageUrl,
    source:
      sourceOverride ||
      ((['seed', 'ai-scan', 'sheet', 'manual'].includes(String(raw.source))
        ? raw.source
        : 'manual') as ProductItem['source']),
    updatedAt: new Date().toISOString(),
  };
}

function createInitialConsumption(): ConsumptionEntry[] {
  const now = new Date();
  const morning = new Date(now);
  morning.setHours(7, 45, 0, 0);
  const lunch = new Date(now);
  lunch.setHours(12, 30, 0, 0);

  const granola = SEED_PRODUCTS.find((p) => p.id === 'prod-granola-oat-almond') || SEED_PRODUCTS[0];
  const tea = SEED_PRODUCTS.find((p) => p.id === 'prod-teh-madu-melati') || SEED_PRODUCTS[1];

  return [
    {
      id: 'log-seed-1',
      productId: granola.id,
      productName: granola.name,
      brand: granola.brand,
      category: granola.category,
      grade: granola.grade,
      isHealthierChoice: granola.isHealthierChoice,
      servingsConsumed: 1,
      mealSlot: 'Sarapan',
      consumedAt: morning.toISOString(),
      nutritionTotal: { ...granola.nutrition },
    },
    {
      id: 'log-seed-2',
      productId: tea.id,
      productName: tea.name,
      brand: tea.brand,
      category: tea.category,
      grade: tea.grade,
      isHealthierChoice: tea.isHealthierChoice,
      servingsConsumed: 1,
      mealSlot: 'Makan Siang',
      consumedAt: lunch.toISOString(),
      nutritionTotal: { ...tea.nutrition },
    },
  ];
}

export function createDefaultLocalState(): AppStatePayload {
  return {
    products: SEED_PRODUCTS.map((p) => ({ ...p, nutrition: { ...p.nutrition } })),
    consumption: createInitialConsumption(),
    goals: { ...DEFAULT_GOALS },
    reminders: DEFAULT_REMINDERS.map((r) => ({ ...r })),
    quizAttempts: [],
    completedLessons: [],
    sheetConfig: {
      spreadsheetId: '',
      spreadsheetTitle: '',
      sheetTitle: '',
      publicCsvUrl: '',
      autoSyncSeconds: 0,
      mode: 'none',
    },
    lastUpdated: new Date().toISOString(),
  };
}

export function loadLocalState(): AppStatePayload {
  const defaults = createDefaultLocalState();
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return defaults;
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw) as Partial<AppStatePayload>;
    return {
      products:
        Array.isArray(parsed.products) && parsed.products.length > 0
          ? parsed.products
          : defaults.products,
      consumption: Array.isArray(parsed.consumption) ? parsed.consumption : defaults.consumption,
      goals: parsed.goals ? { ...defaults.goals, ...parsed.goals } : defaults.goals,
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : defaults.reminders,
      quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : [],
      completedLessons: Array.isArray(parsed.completedLessons) ? parsed.completedLessons : [],
      sheetConfig: parsed.sheetConfig
        ? { ...defaults.sheetConfig, ...parsed.sheetConfig }
        : defaults.sheetConfig,
      lastUpdated: parsed.lastUpdated || new Date().toISOString(),
    };
  } catch {
    return defaults;
  }
}

export function saveLocalState(state: AppStatePayload): AppStatePayload {
  const updated: AppStatePayload = {
    ...state,
    lastUpdated: new Date().toISOString(),
  };
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    }
  } catch {
    // Ignore storage quota or private mode restrictions
  }
  return updated;
}

export function localLogConsumption(
  current: AppStatePayload,
  payload: {
    productId: string;
    productName: string;
    brand: string;
    category: ProductCategory;
    servingWeightG: number;
    nutritionPerServing: NutritionFacts;
    servingsConsumed: number;
    mealSlot: MealSlot;
  }
): AppStatePayload {
  const servingsConsumed = Math.max(0.25, Math.min(20, safeNum(payload.servingsConsumed, 20, 1)));
  const category: ProductCategory = VALID_CATEGORIES.includes(payload.category)
    ? payload.category
    : 'Sereal & Camilan';
  const mealSlot: MealSlot = VALID_MEAL_SLOTS.includes(payload.mealSlot)
    ? payload.mealSlot
    : 'Camilan';
  const perServing = sanitizeNutrition(payload.nutritionPerServing);
  const servingWeightG = safeNum(payload.servingWeightG, 5000, 100) || 100;
  const graded = calculateFoodGrade(perServing, servingWeightG, category);

  const entry: ConsumptionEntry = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    productId: safeStr(payload.productId, 100, 'custom'),
    productName: safeStr(payload.productName, 140, 'Produk Kemasan'),
    brand: safeStr(payload.brand, 100, 'Umum') || 'Umum',
    category,
    grade: graded.grade,
    isHealthierChoice: graded.isHealthierChoice,
    servingsConsumed,
    mealSlot,
    consumedAt: new Date().toISOString(),
    nutritionTotal: {
      calories: Math.round(perServing.calories * servingsConsumed * 10) / 10,
      sugarG: Math.round(perServing.sugarG * servingsConsumed * 10) / 10,
      sodiumMg: Math.round(perServing.sodiumMg * servingsConsumed * 10) / 10,
      saturatedFatG: Math.round(perServing.saturatedFatG * servingsConsumed * 10) / 10,
      totalFatG: Math.round(perServing.totalFatG * servingsConsumed * 10) / 10,
      proteinG: Math.round(perServing.proteinG * servingsConsumed * 10) / 10,
      fiberG: Math.round(perServing.fiberG * servingsConsumed * 10) / 10,
      carbsG: Math.round(perServing.carbsG * servingsConsumed * 10) / 10,
    },
  };

  return saveLocalState({
    ...current,
    consumption: [entry, ...current.consumption],
  });
}

export function localDeleteConsumption(current: AppStatePayload, id: string): AppStatePayload {
  return saveLocalState({
    ...current,
    consumption: current.consumption.filter((c) => c.id !== id),
  });
}

export function localSaveProduct(
  current: AppStatePayload,
  rawProduct: Partial<ProductItem>
): { product: ProductItem; state: AppStatePayload } {
  const clean = sanitizeProduct(rawProduct as Record<string, unknown>);
  if (!clean) {
    throw new Error('Nama produk wajib diisi.');
  }
  const existingIdx = current.products.findIndex((p) => p.id === clean.id);
  const nextProducts = [...current.products];
  if (existingIdx >= 0) {
    nextProducts[existingIdx] = clean;
  } else {
    nextProducts.unshift(clean);
  }
  const nextState = saveLocalState({
    ...current,
    products: nextProducts,
  });
  return { product: clean, state: nextState };
}

export function localDeleteProduct(current: AppStatePayload, id: string): AppStatePayload {
  return saveLocalState({
    ...current,
    products: current.products.filter((p) => p.id !== id),
  });
}

export function localSyncProducts(
  current: AppStatePayload,
  incomingList: ProductItem[],
  mode: 'replace' | 'merge',
  sheetConfig?: Partial<SheetConnectionConfig>
): AppStatePayload {
  const sanitized: ProductItem[] = [];
  for (const item of incomingList.slice(0, 500)) {
    if (item && typeof item === 'object') {
      const clean = sanitizeProduct(item as unknown as Record<string, unknown>, 'sheet');
      if (clean) sanitized.push(clean);
    }
  }
  if (sanitized.length === 0) {
    throw new Error('Tidak ada baris produk valid yang ditemukan di spreadsheet.');
  }

  let nextProducts: ProductItem[];
  if (mode === 'replace') {
    nextProducts = sanitized;
  } else {
    const map = new Map(current.products.map((p) => [p.id, p]));
    for (const item of sanitized) {
      map.set(item.id, item);
    }
    nextProducts = Array.from(map.values());
  }

  const nextSheetConfig: SheetConnectionConfig = sheetConfig
    ? {
        ...current.sheetConfig,
        spreadsheetId: safeStr(sheetConfig.spreadsheetId, 140, current.sheetConfig.spreadsheetId),
        spreadsheetTitle: safeStr(
          sheetConfig.spreadsheetTitle,
          140,
          current.sheetConfig.spreadsheetTitle
        ),
        sheetTitle: safeStr(sheetConfig.sheetTitle, 100, current.sheetConfig.sheetTitle),
        publicCsvUrl: safeStr(
          sheetConfig.publicCsvUrl,
          500,
          current.sheetConfig.publicCsvUrl || ''
        ),
        autoSyncSeconds: safeNum(
          sheetConfig.autoSyncSeconds,
          3600,
          current.sheetConfig.autoSyncSeconds
        ),
        lastSyncedAt: new Date().toISOString(),
        mode:
          sheetConfig.mode === 'google-oauth' || sheetConfig.mode === 'public-csv'
            ? sheetConfig.mode
            : current.sheetConfig.mode,
      }
    : current.sheetConfig;

  return saveLocalState({
    ...current,
    products: nextProducts,
    sheetConfig: nextSheetConfig,
  });
}

export function localUpdateSheetConfig(
  current: AppStatePayload,
  config: SheetConnectionConfig
): AppStatePayload {
  return saveLocalState({
    ...current,
    sheetConfig: {
      spreadsheetId: safeStr(config.spreadsheetId, 140),
      spreadsheetTitle: safeStr(config.spreadsheetTitle, 140),
      sheetTitle: safeStr(config.sheetTitle, 100),
      publicCsvUrl: safeStr(config.publicCsvUrl, 500),
      autoSyncSeconds: safeNum(config.autoSyncSeconds, 3600, 0),
      lastSyncedAt: config.lastSyncedAt || current.sheetConfig.lastSyncedAt,
      mode:
        config.mode === 'google-oauth' || config.mode === 'public-csv' ? config.mode : 'none',
    },
  });
}

export function localUpdateGoals(current: AppStatePayload, goals: DailyGoals): AppStatePayload {
  return saveLocalState({
    ...current,
    goals: {
      calories: Math.max(800, safeNum(goals.calories, 6000, DEFAULT_GOALS.calories)),
      sugarG: Math.max(10, safeNum(goals.sugarG, 200, DEFAULT_GOALS.sugarG)),
      sodiumMg: Math.max(500, safeNum(goals.sodiumMg, 6000, DEFAULT_GOALS.sodiumMg)),
      saturatedFatG: Math.max(5, safeNum(goals.saturatedFatG, 100, DEFAULT_GOALS.saturatedFatG)),
      proteinG: Math.max(20, safeNum(goals.proteinG, 300, DEFAULT_GOALS.proteinG)),
      fiberG: Math.max(10, safeNum(goals.fiberG, 100, DEFAULT_GOALS.fiberG)),
    },
  });
}

export function localUpdateReminders(
  current: AppStatePayload,
  reminders: ReminderItem[]
): AppStatePayload {
  const cleanReminders: ReminderItem[] = reminders.slice(0, 12).map((r, idx) => ({
    id: safeStr(r.id, 60) || `rem-${idx}-${Date.now()}`,
    title: safeStr(r.title, 80) || 'Pengingat Label Gizi',
    message:
      safeStr(r.message, 200) || 'Periksa label gizi sebelum mengonsumsi produk kemasan.',
    time: /^\d{2}:\d{2}$/.test(String(r.time)) ? String(r.time) : '08:00',
    enabled: Boolean(r.enabled),
  }));
  return saveLocalState({
    ...current,
    reminders: cleanReminders,
  });
}

export function localToggleLesson(current: AppStatePayload, lessonId: string): AppStatePayload {
  const exists = current.completedLessons.includes(lessonId);
  const completedLessons = exists
    ? current.completedLessons.filter((id) => id !== lessonId)
    : [...current.completedLessons, lessonId];
  return saveLocalState({
    ...current,
    completedLessons,
  });
}

export function localSaveQuizAttempt(
  current: AppStatePayload,
  payload: { score: number; totalQuestions: number; weakTopics: string[] }
): AppStatePayload {
  const totalQuestions = Math.max(1, Math.round(safeNum(payload.totalQuestions, 50, 8)));
  const score = Math.min(Math.round(safeNum(payload.score, 50, 0)), totalQuestions);
  const attempt: QuizAttempt = {
    id: `quiz-${Date.now()}`,
    score,
    totalQuestions,
    percentage: Math.round((score / totalQuestions) * 100),
    completedAt: new Date().toISOString(),
    weakTopics: Array.isArray(payload.weakTopics)
      ? payload.weakTopics.slice(0, 10).map((t) => safeStr(t, 60)).filter(Boolean)
      : [],
  };
  return saveLocalState({
    ...current,
    quizAttempts: [attempt, ...current.quizAttempts].slice(0, 20),
  });
}

export { STORAGE_KEY as LOCAL_STATE_STORAGE_KEY };
