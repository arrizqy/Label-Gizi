export type FoodGrade = 'A' | 'B' | 'C' | 'D' | 'E';

export type ProductCategory =
  | 'Minuman'
  | 'Sereal & Camilan'
  | 'Susu & Yogurt'
  | 'Mi & Makanan Instan'
  | 'Bumbu & Saus';

export type MealSlot = 'Sarapan' | 'Makan Siang' | 'Makan Malam' | 'Camilan';

export interface NutritionFacts {
  calories: number; // kkal per sajian
  sugarG: number; // gram per sajian
  sodiumMg: number; // mg per sajian
  saturatedFatG: number; // gram per sajian
  totalFatG: number; // gram per sajian
  proteinG: number; // gram per sajian
  fiberG: number; // gram per sajian
  carbsG: number; // gram per sajian
}

export interface ProductItem {
  id: string;
  name: string;
  brand: string;
  category: ProductCategory;
  servingSize: string; // e.g., "250 ml" or "30 g"
  servingWeightG: number; // numeric weight/volume per serving in g or ml
  servingsPerPack: number;
  nutrition: NutritionFacts;
  grade: FoodGrade;
  gradeScore: number;
  isHealthierChoice: boolean;
  summary: string;
  notes?: string;
  imageUrl?: string;
  source: 'seed' | 'ai-scan' | 'sheet' | 'manual';
  updatedAt: string;
}

export interface ConsumptionEntry {
  id: string;
  productId: string;
  productName: string;
  brand: string;
  category: ProductCategory;
  grade: FoodGrade;
  isHealthierChoice: boolean;
  servingsConsumed: number;
  mealSlot: MealSlot;
  consumedAt: string; // ISO date string
  nutritionTotal: NutritionFacts;
}

export interface DailyGoals {
  calories: number;
  sugarG: number;
  sodiumMg: number;
  saturatedFatG: number;
  proteinG: number;
  fiberG: number;
}

export interface ReminderItem {
  id: string;
  title: string;
  message: string;
  time: string; // HH:MM (24h)
  enabled: boolean;
}

export interface QuizAttempt {
  id: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  completedAt: string;
  weakTopics: string[];
}

export interface SheetConnectionConfig {
  spreadsheetId: string;
  spreadsheetTitle: string;
  sheetTitle: string;
  publicCsvUrl?: string;
  autoSyncSeconds: number; // 0 = manual
  lastSyncedAt?: string;
  mode: 'none' | 'google-oauth' | 'public-csv';
}

export interface AppStatePayload {
  products: ProductItem[];
  consumption: ConsumptionEntry[];
  goals: DailyGoals;
  reminders: ReminderItem[];
  quizAttempts: QuizAttempt[];
  completedLessons: string[];
  sheetConfig: SheetConnectionConfig;
  lastUpdated: string;
}

export interface AnalyzedLabelResult {
  productName: string;
  brand: string;
  category: ProductCategory;
  servingSize: string;
  servingWeightG: number;
  servingsPerPack: number;
  nutrition: NutritionFacts;
  grade: FoodGrade;
  gradeScore: number;
  isHealthierChoice: boolean;
  plainSummary: string;
  highlights: {
    type: 'positive' | 'caution';
    text: string;
  }[];
  healthierAlternativeSuggestion: string;
}

export interface GradeMetaInfo {
  grade: FoodGrade;
  label: string;
  shortVerdict: string;
  badgeClass: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  barColor: string;
}

export const GRADE_META: Record<FoodGrade, GradeMetaInfo> = {
  A: {
    grade: 'A',
    label: 'Pilihan Sangat Sehat',
    shortVerdict: 'Sangat Baik · Pilihan Lebih Sehat',
    badgeClass: 'bg-emerald-600 text-white',
    bgClass: 'bg-emerald-50',
    textClass: 'text-emerald-800',
    borderClass: 'border-emerald-200',
    barColor: '#059669',
  },
  B: {
    grade: 'B',
    label: 'Pilihan Lebih Sehat',
    shortVerdict: 'Baik · Pilihan Lebih Sehat',
    badgeClass: 'bg-lime-600 text-white',
    bgClass: 'bg-lime-50',
    textClass: 'text-lime-800',
    borderClass: 'border-lime-200',
    barColor: '#65A30D',
  },
  C: {
    grade: 'C',
    label: 'Konsumsi Wajar',
    shortVerdict: 'Cukup · Perhatikan Porsi',
    badgeClass: 'bg-amber-500 text-slate-950',
    bgClass: 'bg-amber-50',
    textClass: 'text-amber-900',
    borderClass: 'border-amber-200',
    barColor: '#D97706',
  },
  D: {
    grade: 'D',
    label: 'Batasi Konsumsi',
    shortVerdict: 'Kurang Sehat · Batasi Frekuensi',
    badgeClass: 'bg-orange-600 text-white',
    bgClass: 'bg-orange-50',
    textClass: 'text-orange-900',
    borderClass: 'border-orange-200',
    barColor: '#EA580C',
  },
  E: {
    grade: 'E',
    label: 'Tinggi GGL — Hindari Rutin',
    shortVerdict: 'Tidak Disarankan Rutin',
    badgeClass: 'bg-red-600 text-white',
    bgClass: 'bg-red-50',
    textClass: 'text-red-900',
    borderClass: 'border-red-200',
    barColor: '#DC2626',
  },
};

/**
 * Deterministic Food Grading calculator inspired by Nutri-Score & BPOM GGL guidelines.
 * Evaluates nutrients normalized per 100g / 100ml so products with deceptive small serving sizes
 * are graded fairly.
 */
export function calculateFoodGrade(
  nutrition: NutritionFacts,
  servingWeightG: number,
  category: ProductCategory
): { grade: FoodGrade; score: number; isHealthierChoice: boolean } {
  const baseWeight = servingWeightG > 0 ? servingWeightG : 100;
  const factor = 100 / baseWeight;
  const isBeverage = category === 'Minuman';

  const energyKj100 = nutrition.calories * 4.184 * factor;
  const sugar100 = nutrition.sugarG * factor;
  const satFat100 = nutrition.saturatedFatG * factor;
  const sodium100 = nutrition.sodiumMg * factor;
  const fiber100 = nutrition.fiberG * factor;
  const protein100 = nutrition.proteinG * factor;

  let negPoints = 0;

  if (isBeverage) {
    // Stricter sugar and energy thresholds for beverages
    if (energyKj100 > 270) negPoints += 10;
    else if (energyKj100 > 210) negPoints += 7;
    else if (energyKj100 > 150) negPoints += 5;
    else if (energyKj100 > 90) negPoints += 3;
    else if (energyKj100 > 30) negPoints += 1;

    if (sugar100 > 13.5) negPoints += 10;
    else if (sugar100 > 10.5) negPoints += 8;
    else if (sugar100 > 7.5) negPoints += 6;
    else if (sugar100 > 4.5) negPoints += 4;
    else if (sugar100 > 1.5) negPoints += 2;
    else if (sugar100 > 0) negPoints += 1;
  } else {
    if (energyKj100 > 3350) negPoints += 10;
    else if (energyKj100 > 2680) negPoints += 8;
    else if (energyKj100 > 2010) negPoints += 6;
    else if (energyKj100 > 1340) negPoints += 4;
    else if (energyKj100 > 670) negPoints += 2;
    else if (energyKj100 > 335) negPoints += 1;

    if (sugar100 > 36) negPoints += 10;
    else if (sugar100 > 27) negPoints += 8;
    else if (sugar100 > 18) negPoints += 6;
    else if (sugar100 > 12) negPoints += 4;
    else if (sugar100 > 6) negPoints += 2;
    else if (sugar100 > 3) negPoints += 1;
  }

  if (satFat100 > 10) negPoints += 10;
  else if (satFat100 > 7) negPoints += 7;
  else if (satFat100 > 5) negPoints += 5;
  else if (satFat100 > 3) negPoints += 3;
  else if (satFat100 > 1) negPoints += 1;

  if (sodium100 > 900) negPoints += 10;
  else if (sodium100 > 720) negPoints += 8;
  else if (sodium100 > 540) negPoints += 6;
  else if (sodium100 > 360) negPoints += 4;
  else if (sodium100 > 180) negPoints += 2;
  else if (sodium100 > 90) negPoints += 1;

  let posPoints = 0;
  if (fiber100 > 4.7) posPoints += 5;
  else if (fiber100 > 3.7) posPoints += 4;
  else if (fiber100 > 2.8) posPoints += 3;
  else if (fiber100 > 1.9) posPoints += 2;
  else if (fiber100 > 0.9) posPoints += 1;

  if (protein100 > 8.0) posPoints += 5;
  else if (protein100 > 6.4) posPoints += 4;
  else if (protein100 > 4.8) posPoints += 3;
  else if (protein100 > 3.2) posPoints += 2;
  else if (protein100 > 1.6) posPoints += 1;

  const rawScore = negPoints - posPoints;

  let grade: FoodGrade;
  if (isBeverage) {
    if (sugar100 <= 0.5 && satFat100 <= 0.5 && sodium100 <= 50) grade = 'A';
    else if (rawScore <= 2) grade = 'B';
    else if (rawScore <= 6) grade = 'C';
    else if (rawScore <= 11) grade = 'D';
    else grade = 'E';
  } else {
    if (rawScore <= 0) grade = 'A';
    else if (rawScore <= 3) grade = 'B';
    else if (rawScore <= 10) grade = 'C';
    else if (rawScore <= 18) grade = 'D';
    else grade = 'E';
  }

  return {
    grade,
    score: rawScore,
    isHealthierChoice: grade === 'A' || grade === 'B',
  };
}

export function generatePlainSummary(
  name: string,
  nutrition: NutritionFacts,
  grade: FoodGrade,
  servingsPerPack: number
): string {
  const sugarSpoons = (nutrition.sugarG / 4).toFixed(1);
  const gglFlags: string[] = [];

  if (nutrition.sugarG >= 15) {
    gglFlags.push(`gula tinggi (${nutrition.sugarG}g atau ~${sugarSpoons} sdt per sajian)`);
  } else if (nutrition.sugarG <= 3) {
    gglFlags.push(`rendah gula (${nutrition.sugarG}g)`);
  }

  if (nutrition.sodiumMg >= 500) {
    gglFlags.push(`natrium tinggi (${nutrition.sodiumMg}mg, ${Math.round((nutrition.sodiumMg / 2000) * 100)}% batas harian)`);
  }

  if (nutrition.fiberG >= 3) {
    gglFlags.push(`sumber serat baik (${nutrition.fiberG}g)`);
  }

  if (nutrition.proteinG >= 6) {
    gglFlags.push(`tinggi protein (${nutrition.proteinG}g)`);
  }

  const packWarning =
    servingsPerPack > 1
      ? ` Perhatikan: 1 kemasan berisi ${servingsPerPack} sajian.`
      : '';

  const flagText =
    gglFlags.length > 0
      ? `Mengandung ${gglFlags.join(', ')}.`
      : `Kandungan kalori ${nutrition.calories} kkal per sajian.`;

  if (grade === 'A' || grade === 'B') {
    return `${name} masuk kategori ${GRADE_META[grade].label} (Grade ${grade}). ${flagText}${packWarning}`;
  }
  if (grade === 'C') {
    return `${name} tergolong cukup seimbang (Grade C) jika dikonsumsi sesuai porsi wajar. ${flagText}${packWarning}`;
  }
  return `${name} sebaiknya dibatasi (Grade ${grade}). ${flagText}${packWarning}`;
}
