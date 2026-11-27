import {
  calculateFoodGrade,
  generatePlainSummary,
  NutritionFacts,
  ProductCategory,
  ProductItem,
} from '../types/nutrition';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export const SHEET_HEADERS = [
  'id',
  'nama_produk',
  'merek',
  'kategori',
  'takaran_saji',
  'bobot_sajian_g_ml',
  'sajian_per_kemasan',
  'kalori_kkal',
  'gula_g',
  'natrium_mg',
  'lemak_jenuh_g',
  'lemak_total_g',
  'protein_g',
  'serat_g',
  'karbohidrat_g',
  'grade',
  'pilihan_lebih_sehat',
  'catatan',
];

const VALID_CATEGORIES: ProductCategory[] = [
  'Minuman',
  'Sereal & Camilan',
  'Susu & Yogurt',
  'Mi & Makanan Instan',
  'Bumbu & Saus',
];

function normalizeCategory(raw: string | undefined): ProductCategory {
  const val = (raw ?? '').trim().toLowerCase();
  if (val.includes('minum') || val.includes('teh') || val.includes('kopi') || val.includes('beverage')) {
    return 'Minuman';
  }
  if (val.includes('susu') || val.includes('yogurt') || val.includes('dairy')) {
    return 'Susu & Yogurt';
  }
  if (val.includes('mi') || val.includes('instan') || val.includes('noodle')) {
    return 'Mi & Makanan Instan';
  }
  if (val.includes('bumbu') || val.includes('saus') || val.includes('sauce')) {
    return 'Bumbu & Saus';
  }
  const exact = VALID_CATEGORIES.find((c) => c.toLowerCase() === val);
  return exact ?? 'Sereal & Camilan';
}

function parseNumberSafe(raw: unknown, fallback = 0): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) return raw;
  const cleaned = String(raw ?? '')
    .replace(',', '.')
    .replace(/[^\d.]/g, '');
  const num = parseFloat(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{15,120}$/.test(trimmed)) return trimmed;
  return null;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  sheets: { sheetId: number; title: string }[];
}

export async function getSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<SpreadsheetMetadata> {
  const res = await fetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(
      spreadsheetId
    )}?fields=spreadsheetId,properties.title,sheets.properties(sheetId,title)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(
      err?.error?.message || `Gagal membaca metadata spreadsheet (${res.status}).`
    );
  }
  const data = await res.json();
  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Spreadsheet Produk',
    sheets: (data.sheets || []).map((s: { properties: { sheetId: number; title: string } }) => ({
      sheetId: s.properties.sheetId,
      title: s.properties.title,
    })),
  };
}

export function productToSheetRow(product: ProductItem): (string | number)[] {
  return [
    product.id,
    product.name,
    product.brand,
    product.category,
    product.servingSize,
    product.servingWeightG,
    product.servingsPerPack,
    product.nutrition.calories,
    product.nutrition.sugarG,
    product.nutrition.sodiumMg,
    product.nutrition.saturatedFatG,
    product.nutrition.totalFatG,
    product.nutrition.proteinG,
    product.nutrition.fiberG,
    product.nutrition.carbsG,
    product.grade,
    product.isHealthierChoice ? 'Ya' : 'Tidak',
    product.notes || '',
  ];
}

export function rowsToProducts(rows: unknown[][], source: 'sheet' | 'manual' = 'sheet'): ProductItem[] {
  if (!rows || rows.length < 2) return [];
  const headerRow = rows[0].map((cell) => String(cell ?? '').trim().toLowerCase());

  const findCol = (candidates: string[], fallbackIdx: number): number => {
    const idx = headerRow.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));
    return idx >= 0 ? idx : fallbackIdx;
  };

  const colId = findCol(['id'], 0);
  const colName = findCol(['nama_produk', 'nama', 'name', 'produk'], 1);
  const colBrand = findCol(['merek', 'brand'], 2);
  const colCat = findCol(['kategori', 'category'], 3);
  const colServing = findCol(['takaran_saji', 'serving_size', 'sajian'], 4);
  const colWeight = findCol(['bobot_sajian', 'serving_weight', 'bobot'], 5);
  const colPerPack = findCol(['sajian_per_kemasan', 'servings_per_pack'], 6);
  const colCal = findCol(['kalori', 'calories', 'energi'], 7);
  const colSugar = findCol(['gula', 'sugar'], 8);
  const colSodium = findCol(['natrium', 'sodium', 'garam'], 9);
  const colSatFat = findCol(['lemak_jenuh', 'saturated_fat'], 10);
  const colTotalFat = findCol(['lemak_total', 'total_fat', 'lemak'], 11);
  const colProtein = findCol(['protein'], 12);
  const colFiber = findCol(['serat', 'fiber'], 13);
  const colCarbs = findCol(['karbohidrat', 'carbs'], 14);
  const colNotes = findCol(['catatan', 'notes'], 17);

  const parsed: ProductItem[] = [];
  const nowIso = new Date().toISOString();

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((c) => String(c ?? '').trim() === '')) continue;

    const name = String(row[colName] ?? '').trim();
    if (!name) continue;

    const rawId = String(row[colId] ?? '').trim();
    const id =
      rawId && /^[a-zA-Z0-9_-]{3,80}$/.test(rawId)
        ? rawId
        : `sheet-${i}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}`;

    const brand = String(row[colBrand] ?? 'Umum').trim() || 'Umum';
    const category = normalizeCategory(String(row[colCat] ?? ''));
    const servingSize = String(row[colServing] ?? '100 g').trim() || '100 g';
    const servingWeightG = parseNumberSafe(row[colWeight], 100) || 100;
    const servingsPerPack = parseNumberSafe(row[colPerPack], 1) || 1;

    const nutrition: NutritionFacts = {
      calories: parseNumberSafe(row[colCal], 0),
      sugarG: parseNumberSafe(row[colSugar], 0),
      sodiumMg: parseNumberSafe(row[colSodium], 0),
      saturatedFatG: parseNumberSafe(row[colSatFat], 0),
      totalFatG: parseNumberSafe(row[colTotalFat], 0),
      proteinG: parseNumberSafe(row[colProtein], 0),
      fiberG: parseNumberSafe(row[colFiber], 0),
      carbsG: parseNumberSafe(row[colCarbs], 0),
    };

    const graded = calculateFoodGrade(nutrition, servingWeightG, category);
    const notes = String(row[colNotes] ?? '').trim();

    parsed.push({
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
      summary: generatePlainSummary(name, nutrition, graded.grade, servingsPerPack),
      notes: notes || undefined,
      source,
      updatedAt: nowIso,
    });
  }

  return parsed;
}

export async function pullProductsFromSheet(
  spreadsheetId: string,
  sheetTitle: string,
  accessToken: string
): Promise<ProductItem[]> {
  const safeRange = `'${sheetTitle.replace(/'/g, "''")}'!A1:R500`;
  const res = await fetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      safeRange
    )}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(
      err?.error?.message || `Gagal menarik data dari Google Sheets (${res.status}).`
    );
  }
  const data = await res.json();
  return rowsToProducts(data.values || [], 'sheet');
}

export async function pushProductsToSheet(
  spreadsheetId: string,
  sheetTitle: string,
  products: ProductItem[],
  accessToken: string
): Promise<void> {
  const safeTitle = `'${sheetTitle.replace(/'/g, "''")}'`;
  // Clear existing range first so deleted rows don't linger
  const clearRes = await fetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      `${safeTitle}!A1:R500`
    )}:clear`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    }
  );
  if (!clearRes.ok) {
    const err = await clearRes.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Gagal membersihkan sheet (${clearRes.status}).`);
  }

  const values = [SHEET_HEADERS, ...products.map(productToSheetRow)];
  const updateRes = await fetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      `${safeTitle}!A1`
    )}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values }),
    }
  );
  if (!updateRes.ok) {
    const err = await updateRes.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Gagal memperbarui Google Sheets (${updateRes.status}).`);
  }
}

export async function createTemplateSpreadsheet(
  accessToken: string,
  initialProducts: ProductItem[]
): Promise<{ spreadsheetId: string; title: string; sheetTitle: string; spreadsheetUrl: string }> {
  const sheetTitle = 'Produk Gizi';
  const createRes = await fetch(SHEETS_API_BASE, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title: 'Database Produk LabelCerdas',
      },
      sheets: [
        {
          properties: {
            title: sheetTitle,
          },
        },
      ],
    }),
  });

  if (!createRes.ok) {
    const err = await createRes.json().catch(() => ({}));
    throw new Error(
      err?.error?.message || `Gagal membuat spreadsheet baru (${createRes.status}).`
    );
  }

  const created = await createRes.json();
  const spreadsheetId = created.spreadsheetId as string;

  await pushProductsToSheet(spreadsheetId, sheetTitle, initialProducts, accessToken);

  return {
    spreadsheetId,
    title: created.properties?.title || 'Database Produk LabelCerdas',
    sheetTitle,
    spreadsheetUrl:
      created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
  };
}

export function parseCsvText(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentField += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentField += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',' || char === ';') {
      currentRow.push(currentField);
      currentField = '';
    } else if (char === '\r' && nextChar === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
      i++;
    } else if (char === '\n' || char === '\r') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += char;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  return rows;
}

export function parseCsvToProducts(csvText: string): ProductItem[] {
  const matrix = parseCsvText(csvText);
  return rowsToProducts(matrix, 'sheet');
}

export function productsToCsv(products: ProductItem[]): string {
  const escapeCell = (val: string | number): string => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [
    SHEET_HEADERS.map(escapeCell).join(','),
    ...products.map((p) => productToSheetRow(p).map(escapeCell).join(',')),
  ];
  return lines.join('\n');
}
