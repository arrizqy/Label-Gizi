import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';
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
} from './src/types/nutrition.ts';
import {
  DEFAULT_GOALS,
  DEFAULT_REMINDERS,
  SEED_PRODUCTS,
} from './src/data/seedData.ts';

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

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

function createDefaultState(): AppStatePayload {
  return {
    products: SEED_PRODUCTS,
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

function loadState(): AppStatePayload {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(STORE_FILE)) {
      const initial = createDefaultState();
      fs.writeFileSync(STORE_FILE, JSON.stringify(initial, null, 2), 'utf-8');
      return initial;
    }
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AppStatePayload>;
    const defaults = createDefaultState();
    return {
      products: Array.isArray(parsed.products) && parsed.products.length > 0 ? parsed.products : defaults.products,
      consumption: Array.isArray(parsed.consumption) ? parsed.consumption : defaults.consumption,
      goals: parsed.goals ? { ...defaults.goals, ...parsed.goals } : defaults.goals,
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : defaults.reminders,
      quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : [],
      completedLessons: Array.isArray(parsed.completedLessons) ? parsed.completedLessons : [],
      sheetConfig: parsed.sheetConfig ? { ...defaults.sheetConfig, ...parsed.sheetConfig } : defaults.sheetConfig,
      lastUpdated: parsed.lastUpdated || new Date().toISOString(),
    };
  } catch (err) {
    console.error('Failed to load store.json, using defaults:', err);
    return createDefaultState();
  }
}

let appState: AppStatePayload = loadState();
const sseClients = new Set<Response>();

function saveAndBroadcast(reason: string): void {
  appState.lastUpdated = new Date().toISOString();
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(appState, null, 2), 'utf-8');
    fs.renameSync(tmpFile, STORE_FILE);
  } catch (err) {
    console.error('Failed to persist store.json:', err);
  }

  const payload = `event: state-updated\ndata: ${JSON.stringify({
    reason,
    lastUpdated: appState.lastUpdated,
    state: appState,
  })}\n\n`;

  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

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

function sanitizeProduct(raw: Record<string, unknown>, sourceOverride?: ProductItem['source']): ProductItem | null {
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
    source: sourceOverride || ((['seed', 'ai-scan', 'sheet', 'manual'].includes(String(raw.source))
      ? raw.source
      : 'manual') as ProductItem['source']),
    updatedAt: new Date().toISOString(),
  };
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi di Secrets server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function validateAllowedSheetCsvUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('URL spreadsheet publik harus menggunakan protokol HTTPS.');
  }
  const host = parsed.hostname.toLowerCase();
  const allowedHosts = ['docs.google.com', 'sheets.googleapis.com'];
  const isGoogleUserContent = host.endsWith('.googleusercontent.com');
  if (!allowedHosts.includes(host) && !isGoogleUserContent) {
    throw new Error('Hanya URL resmi Google Sheets (docs.google.com) yang diizinkan.');
  }
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host === '169.254.169.254'
  ) {
    throw new Error('Alamat URL tidak valid.');
  }
  return parsed;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // SSE Real-time Stream
  app.get('/api/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    res.write(
      `event: connected\ndata: ${JSON.stringify({
        lastUpdated: appState.lastUpdated,
      })}\n\n`
    );
    sseClients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  // Get full synchronized state
  app.get('/api/state', (_req: Request, res: Response) => {
    res.json(appState);
  });

  // Gemini Vision Nutrition Label Analysis
  app.post('/api/analyze-label', async (req: Request, res: Response) => {
    try {
      const imageBase64 = safeStr(req.body?.imageBase64, 9_500_000);
      const mimeType = safeStr(req.body?.mimeType, 60, 'image/jpeg');
      const hint = safeStr(req.body?.hint, 200);

      if (!imageBase64) {
        res.status(400).json({ error: 'Gambar produk atau label gizi wajib disertakan.' });
        return;
      }

      const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
      const cleanMime = allowedMimes.includes(mimeType) ? mimeType : 'image/jpeg';

      const ai = getGeminiClient();
      const promptText = `Anda adalah ahli gizi klinis Indonesia. Analisis gambar produk makanan/minuman kemasan atau tabel Informasi Nilai Gizi ini.
Ekstrak nama produk, merek, kategori, takaran saji, jumlah sajian per kemasan, dan kandungan nutrisi per sajian (kalori dalam kkal, gula g, natrium mg, lemak jenuh g, lemak total g, protein g, serat g, karbohidrat g).
Jika gambar hanya menampilkan bagian depan kemasan tanpa tabel gizi yang terlihat jelas, kenali produknya dan estimasikan nilai gizi standar kemasan tersebut secara akurat serta tandai di ringkasan bahwa angka merupakan estimasi dari tampilan kemasan.
Berikan ringkasan Bahasa Indonesia yang sangat mudah dipahami masyarakat awam (misal setara berapa sendok teh gula atau % batas garam harian Kemenkes G4 G1 L5), poin positif/perhatian, dan alternatif lebih sehat.${hint ? ` Konteks tambahan pengguna: ${hint}` : ''}`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: cleanMime,
                  data: imageBase64,
                },
              },
              { text: promptText },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              productName: { type: Type.STRING },
              brand: { type: Type.STRING },
              category: {
                type: Type.STRING,
                description:
                  'Salah satu dari: Minuman, Sereal & Camilan, Susu & Yogurt, Mi & Makanan Instan, Bumbu & Saus',
              },
              servingSize: { type: Type.STRING },
              servingWeightG: { type: Type.NUMBER },
              servingsPerPack: { type: Type.NUMBER },
              calories: { type: Type.NUMBER },
              sugarG: { type: Type.NUMBER },
              sodiumMg: { type: Type.NUMBER },
              saturatedFatG: { type: Type.NUMBER },
              totalFatG: { type: Type.NUMBER },
              proteinG: { type: Type.NUMBER },
              fiberG: { type: Type.NUMBER },
              carbsG: { type: Type.NUMBER },
              plainSummary: { type: Type.STRING },
              positivePoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              cautionPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              healthierAlternativeSuggestion: { type: Type.STRING },
            },
            required: [
              'productName',
              'brand',
              'category',
              'servingSize',
              'servingWeightG',
              'servingsPerPack',
              'calories',
              'sugarG',
              'sodiumMg',
              'saturatedFatG',
              'totalFatG',
              'proteinG',
              'fiberG',
              'carbsG',
              'plainSummary',
              'positivePoints',
              'cautionPoints',
              'healthierAlternativeSuggestion',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const category: ProductCategory = VALID_CATEGORIES.includes(parsed.category)
        ? parsed.category
        : 'Sereal & Camilan';
      const servingWeightG = safeNum(parsed.servingWeightG, 5000, 100) || 100;
      const servingsPerPack = safeNum(parsed.servingsPerPack, 100, 1) || 1;
      const nutrition = sanitizeNutrition({
        calories: parsed.calories,
        sugarG: parsed.sugarG,
        sodiumMg: parsed.sodiumMg,
        saturatedFatG: parsed.saturatedFatG,
        totalFatG: parsed.totalFatG,
        proteinG: parsed.proteinG,
        fiberG: parsed.fiberG,
        carbsG: parsed.carbsG,
      });

      const graded = calculateFoodGrade(nutrition, servingWeightG, category);
      const highlights: { type: 'positive' | 'caution'; text: string }[] = [
        ...(Array.isArray(parsed.positivePoints) ? parsed.positivePoints : [])
          .slice(0, 3)
          .map((text: unknown) => ({ type: 'positive' as const, text: safeStr(text, 180) })),
        ...(Array.isArray(parsed.cautionPoints) ? parsed.cautionPoints : [])
          .slice(0, 3)
          .map((text: unknown) => ({ type: 'caution' as const, text: safeStr(text, 180) })),
      ].filter((h) => h.text.length > 0);

      res.json({
        productName: safeStr(parsed.productName, 140, 'Produk Kemasan Terpindai'),
        brand: safeStr(parsed.brand, 100, 'Kemasan'),
        category,
        servingSize: safeStr(parsed.servingSize, 40, `${servingWeightG} g`),
        servingWeightG,
        servingsPerPack,
        nutrition,
        grade: graded.grade,
        gradeScore: graded.score,
        isHealthierChoice: graded.isHealthierChoice,
        plainSummary:
          safeStr(parsed.plainSummary, 500) ||
          generatePlainSummary(
            safeStr(parsed.productName, 140, 'Produk'),
            nutrition,
            graded.grade,
            servingsPerPack
          ),
        highlights,
        healthierAlternativeSuggestion: safeStr(
          parsed.healthierAlternativeSuggestion,
          280,
          'Pilih varian tanpa tambahan gula atau dengan kandungan serat lebih tinggi.'
        ),
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menganalisis label gizi.';
      console.error('Gemini analyze-label error:', error);
      res.status(500).json({ error: msg });
    }
  });

  // Add or update single product
  app.post('/api/products', (req: Request, res: Response) => {
    const product = sanitizeProduct(req.body || {});
    if (!product) {
      res.status(400).json({ error: 'Nama produk wajib diisi.' });
      return;
    }
    const existingIdx = appState.products.findIndex((p) => p.id === product.id);
    if (existingIdx >= 0) {
      appState.products[existingIdx] = product;
    } else {
      appState.products.unshift(product);
    }
    saveAndBroadcast('product-upserted');
    res.json({ product, state: appState });
  });

  // Sync full product list from Spreadsheet / CSV
  app.post('/api/products/sync', (req: Request, res: Response) => {
    const incomingList = req.body?.products;
    const mode = req.body?.mode === 'replace' ? 'replace' : 'merge';
    if (!Array.isArray(incomingList)) {
      res.status(400).json({ error: 'Daftar produk tidak valid.' });
      return;
    }

    const sanitized: ProductItem[] = [];
    for (const item of incomingList.slice(0, 500)) {
      if (item && typeof item === 'object') {
        const clean = sanitizeProduct(item as Record<string, unknown>, 'sheet');
        if (clean) sanitized.push(clean);
      }
    }

    if (sanitized.length === 0) {
      res.status(400).json({ error: 'Tidak ada baris produk valid yang ditemukan di spreadsheet.' });
      return;
    }

    if (mode === 'replace') {
      appState.products = sanitized;
    } else {
      const map = new Map(appState.products.map((p) => [p.id, p]));
      for (const item of sanitized) {
        map.set(item.id, item);
      }
      appState.products = Array.from(map.values());
    }

    if (req.body?.sheetConfig && typeof req.body.sheetConfig === 'object') {
      const sc = req.body.sheetConfig as Partial<SheetConnectionConfig>;
      appState.sheetConfig = {
        ...appState.sheetConfig,
        spreadsheetId: safeStr(sc.spreadsheetId, 140, appState.sheetConfig.spreadsheetId),
        spreadsheetTitle: safeStr(sc.spreadsheetTitle, 140, appState.sheetConfig.spreadsheetTitle),
        sheetTitle: safeStr(sc.sheetTitle, 100, appState.sheetConfig.sheetTitle),
        publicCsvUrl: safeStr(sc.publicCsvUrl, 500, appState.sheetConfig.publicCsvUrl || ''),
        autoSyncSeconds: safeNum(sc.autoSyncSeconds, 3600, appState.sheetConfig.autoSyncSeconds),
        lastSyncedAt: new Date().toISOString(),
        mode:
          sc.mode === 'google-oauth' || sc.mode === 'public-csv'
            ? sc.mode
            : appState.sheetConfig.mode,
      };
    }

    saveAndBroadcast('products-synced');
    res.json({ syncedCount: sanitized.length, state: appState });
  });

  app.delete('/api/products/:id', (req: Request, res: Response) => {
    const id = safeStr(req.params.id, 100);
    appState.products = appState.products.filter((p) => p.id !== id);
    saveAndBroadcast('product-deleted');
    res.json({ state: appState });
  });

  // Safe SSRF-checked fetch for public Google Sheets CSV URL
  app.post('/api/sheets/fetch-public-csv', async (req: Request, res: Response) => {
    try {
      const rawUrl = safeStr(req.body?.url, 600);
      if (!rawUrl) {
        res.status(400).json({ error: 'URL spreadsheet publik wajib diisi.' });
        return;
      }
      const validatedUrl = validateAllowedSheetCsvUrl(rawUrl);

      // Convert standard Google Sheets edit URL to CSV export URL if user pasted normal link
      let fetchTarget = validatedUrl.toString();
      const match = validatedUrl.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
      if (match?.[1] && !validatedUrl.searchParams.has('output') && !validatedUrl.pathname.endsWith('/export')) {
        fetchTarget = `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=csv`;
      }

      const response = await fetch(fetchTarget, {
        headers: { Accept: 'text/csv,text/plain' },
      });
      if (!response.ok) {
        res.status(400).json({
          error: `Gagal mengambil CSV (${response.status}). Pastikan akses spreadsheet publik disetel ke "Anyone with the link can view".`,
        });
        return;
      }
      const text = await response.text();
      if (text.length > 2_000_000) {
        res.status(413).json({ error: 'Ukuran file CSV melebihi batas 2MB.' });
        return;
      }
      res.json({ csvText: text });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'URL tidak valid.';
      res.status(400).json({ error: msg });
    }
  });

  // Consumption history endpoints
  app.post('/api/consumption', (req: Request, res: Response) => {
    const body = req.body || {};
    const productName = safeStr(body.productName, 140);
    if (!productName) {
      res.status(400).json({ error: 'Nama produk konsumsi wajib diisi.' });
      return;
    }

    const servingsConsumed = Math.max(0.25, Math.min(20, safeNum(body.servingsConsumed, 20, 1)));
    const categoryRaw = safeStr(body.category, 60) as ProductCategory;
    const category: ProductCategory = VALID_CATEGORIES.includes(categoryRaw)
      ? categoryRaw
      : 'Sereal & Camilan';
    const mealSlotRaw = safeStr(body.mealSlot, 30) as MealSlot;
    const mealSlot: MealSlot = VALID_MEAL_SLOTS.includes(mealSlotRaw)
      ? mealSlotRaw
      : 'Camilan';

    const perServing = sanitizeNutrition(body.nutritionPerServing);
    const servingWeightG = safeNum(body.servingWeightG, 5000, 100) || 100;
    const graded = calculateFoodGrade(perServing, servingWeightG, category);

    const nutritionTotal: NutritionFacts = {
      calories: Math.round(perServing.calories * servingsConsumed * 10) / 10,
      sugarG: Math.round(perServing.sugarG * servingsConsumed * 10) / 10,
      sodiumMg: Math.round(perServing.sodiumMg * servingsConsumed * 10) / 10,
      saturatedFatG: Math.round(perServing.saturatedFatG * servingsConsumed * 10) / 10,
      totalFatG: Math.round(perServing.totalFatG * servingsConsumed * 10) / 10,
      proteinG: Math.round(perServing.proteinG * servingsConsumed * 10) / 10,
      fiberG: Math.round(perServing.fiberG * servingsConsumed * 10) / 10,
      carbsG: Math.round(perServing.carbsG * servingsConsumed * 10) / 10,
    };

    const entry: ConsumptionEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId: safeStr(body.productId, 100, 'custom'),
      productName,
      brand: safeStr(body.brand, 100, 'Umum') || 'Umum',
      category,
      grade: graded.grade,
      isHealthierChoice: graded.isHealthierChoice,
      servingsConsumed,
      mealSlot,
      consumedAt: safeStr(body.consumedAt, 40) || new Date().toISOString(),
      nutritionTotal,
    };

    appState.consumption.unshift(entry);
    saveAndBroadcast('consumption-logged');
    res.json({ entry, state: appState });
  });

  app.delete('/api/consumption/:id', (req: Request, res: Response) => {
    const id = safeStr(req.params.id, 100);
    appState.consumption = appState.consumption.filter((c) => c.id !== id);
    saveAndBroadcast('consumption-deleted');
    res.json({ state: appState });
  });

  // Daily Goals
  app.put('/api/goals', (req: Request, res: Response) => {
    const g = req.body || {};
    const goals: DailyGoals = {
      calories: Math.max(800, safeNum(g.calories, 6000, DEFAULT_GOALS.calories)),
      sugarG: Math.max(10, safeNum(g.sugarG, 200, DEFAULT_GOALS.sugarG)),
      sodiumMg: Math.max(500, safeNum(g.sodiumMg, 6000, DEFAULT_GOALS.sodiumMg)),
      saturatedFatG: Math.max(5, safeNum(g.saturatedFatG, 100, DEFAULT_GOALS.saturatedFatG)),
      proteinG: Math.max(20, safeNum(g.proteinG, 300, DEFAULT_GOALS.proteinG)),
      fiberG: Math.max(10, safeNum(g.fiberG, 100, DEFAULT_GOALS.fiberG)),
    };
    appState.goals = goals;
    saveAndBroadcast('goals-updated');
    res.json({ state: appState });
  });

  // Daily Reminders
  app.put('/api/reminders', (req: Request, res: Response) => {
    const list = req.body?.reminders;
    if (!Array.isArray(list)) {
      res.status(400).json({ error: 'Format pengingat tidak valid.' });
      return;
    }
    const cleanReminders: ReminderItem[] = list
      .slice(0, 12)
      .map((r: Record<string, unknown>, idx: number) => ({
        id: safeStr(r.id, 60) || `rem-${idx}-${Date.now()}`,
        title: safeStr(r.title, 80) || 'Pengingat Label Gizi',
        message: safeStr(r.message, 200) || 'Periksa label gizi sebelum mengonsumsi produk kemasan.',
        time: /^\d{2}:\d{2}$/.test(String(r.time)) ? String(r.time) : '08:00',
        enabled: Boolean(r.enabled),
      }));
    appState.reminders = cleanReminders;
    saveAndBroadcast('reminders-updated');
    res.json({ state: appState });
  });

  // Quiz attempts
  app.post('/api/quiz-attempts', (req: Request, res: Response) => {
    const body = req.body || {};
    const score = Math.round(safeNum(body.score, 50, 0));
    const totalQuestions = Math.max(1, Math.round(safeNum(body.totalQuestions, 50, 8)));
    const attempt: QuizAttempt = {
      id: `quiz-${Date.now()}`,
      score: Math.min(score, totalQuestions),
      totalQuestions,
      percentage: Math.round((Math.min(score, totalQuestions) / totalQuestions) * 100),
      completedAt: new Date().toISOString(),
      weakTopics: Array.isArray(body.weakTopics)
        ? body.weakTopics.slice(0, 10).map((t: unknown) => safeStr(t, 60)).filter(Boolean)
        : [],
    };
    appState.quizAttempts.unshift(attempt);
    appState.quizAttempts = appState.quizAttempts.slice(0, 20);
    saveAndBroadcast('quiz-completed');
    res.json({ attempt, state: appState });
  });

  // Completed education lessons
  app.post('/api/lessons/toggle', (req: Request, res: Response) => {
    const lessonId = safeStr(req.body?.lessonId, 80);
    if (!lessonId) {
      res.status(400).json({ error: 'ID pelajaran wajib diisi.' });
      return;
    }
    if (appState.completedLessons.includes(lessonId)) {
      appState.completedLessons = appState.completedLessons.filter((id) => id !== lessonId);
    } else {
      appState.completedLessons.push(lessonId);
    }
    saveAndBroadcast('lesson-toggled');
    res.json({ state: appState });
  });

  // Sheet connection metadata
  app.put('/api/sheet-config', (req: Request, res: Response) => {
    const sc = req.body || {};
    appState.sheetConfig = {
      spreadsheetId: safeStr(sc.spreadsheetId, 140),
      spreadsheetTitle: safeStr(sc.spreadsheetTitle, 140),
      sheetTitle: safeStr(sc.sheetTitle, 100),
      publicCsvUrl: safeStr(sc.publicCsvUrl, 500),
      autoSyncSeconds: safeNum(sc.autoSyncSeconds, 3600, 0),
      lastSyncedAt: sc.lastSyncedAt ? safeStr(sc.lastSyncedAt, 40) : appState.sheetConfig.lastSyncedAt,
      mode:
        sc.mode === 'google-oauth' || sc.mode === 'public-csv' ? sc.mode : 'none',
    };
    saveAndBroadcast('sheet-config-updated');
    res.json({ state: appState });
  });

  // Vite middleware in development, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LabelCerdas server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
