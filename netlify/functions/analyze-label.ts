import { GoogleGenAI, Type } from '@google/genai';
import {
  calculateFoodGrade,
  generatePlainSummary,
  NutritionFacts,
  ProductCategory,
} from '../../src/types/nutrition.ts';

const VALID_CATEGORIES: ProductCategory[] = [
  'Minuman',
  'Sereal & Camilan',
  'Susu & Yogurt',
  'Mi & Makanan Instan',
  'Bumbu & Saus',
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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return jsonResponse(
        {
          error:
            'GEMINI_API_KEY belum diatur di Environment Variables Netlify. Tambahkan GEMINI_API_KEY di dashboard Netlify untuk mengaktifkan analisis AI kamera.',
        },
        500
      );
    }

    const body = (await req.json()) as Record<string, unknown>;
    const imageBase64 = safeStr(body?.imageBase64, 9_500_000);
    const mimeType = safeStr(body?.mimeType, 60, 'image/jpeg');
    const hint = safeStr(body?.hint, 200);

    if (!imageBase64) {
      return jsonResponse({ error: 'Gambar produk atau label gizi wajib disertakan.' }, 400);
    }

    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    const cleanMime = allowedMimes.includes(mimeType) ? mimeType : 'image/jpeg';

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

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

    return jsonResponse({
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
    return jsonResponse({ error: msg }, 500);
  }
};
