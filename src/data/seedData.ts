import {
  calculateFoodGrade,
  DailyGoals,
  ProductCategory,
  ProductItem,
  ReminderItem,
} from '../types/nutrition.ts';

interface RawSeedProduct {
  id: string;
  name: string;
  brand: string;
  category: ProductCategory;
  servingSize: string;
  servingWeightG: number;
  servingsPerPack: number;
  calories: number;
  sugarG: number;
  sodiumMg: number;
  saturatedFatG: number;
  totalFatG: number;
  proteinG: number;
  fiberG: number;
  carbsG: number;
  summary: string;
  notes?: string;
  imageUrl?: string;
}

const RAW_SEED_PRODUCTS: RawSeedProduct[] = [
  {
    id: 'prod-oat-milk-unsweetened',
    name: 'Susu Oat Tanpa Tambahan Gula',
    brand: 'OatPure Nusantara',
    category: 'Minuman',
    servingSize: '250 ml',
    servingWeightG: 250,
    servingsPerPack: 4,
    calories: 105,
    sugarG: 1.0,
    sodiumMg: 85,
    saturatedFatG: 0.4,
    totalFatG: 3.0,
    proteinG: 3.0,
    fiberG: 2.0,
    carbsG: 16.0,
    summary:
      'Tanpa gula tambahan dengan serat beta-glukan oat. Aman untuk konsumsi rutin sebagai pengganti minuman manis.',
    notes: 'Grade A · Pilihan Lebih Sehat',
  },
  {
    id: 'prod-greek-yogurt-plain',
    name: 'Yogurt Yunani Plain Rendah Lemak',
    brand: 'LactoFit',
    category: 'Susu & Yogurt',
    servingSize: '150 g',
    servingWeightG: 150,
    servingsPerPack: 1,
    calories: 110,
    sugarG: 4.5,
    sodiumMg: 65,
    saturatedFatG: 1.5,
    totalFatG: 2.5,
    proteinG: 14.0,
    fiberG: 0,
    carbsG: 6.5,
    summary:
      'Sangat tinggi protein (14g) dengan gula alami laktosa rendah. Mendukung rasa kenyang lebih lama.',
    notes: 'Sumber protein & probiotik alami',
  },
  {
    id: 'prod-granola-oat-almond',
    name: 'Granola Oat & Almond Panggang',
    brand: 'Daily Oat',
    category: 'Sereal & Camilan',
    servingSize: '45 g',
    servingWeightG: 45,
    servingsPerPack: 10,
    calories: 195,
    sugarG: 4.0,
    sodiumMg: 45,
    saturatedFatG: 1.2,
    totalFatG: 6.5,
    proteinG: 5.5,
    fiberG: 4.8,
    carbsG: 28.0,
    summary:
      'Tinggi serat pangan (4.8g) dan lemak sehat dari almond dengan gula tambahan minimal. Cocok untuk sarapan.',
    notes: '1 kemasan isi 10 takaran saji',
    imageUrl: '/src/assets/images/sample_granola_pouch_1795764444189.jpg',
  },
  {
    id: 'prod-teh-hijau-tawar',
    name: 'Teh Hijau Seduh Dingin Tanpa Gula',
    brand: 'Sencha Segar',
    category: 'Minuman',
    servingSize: '350 ml',
    servingWeightG: 350,
    servingsPerPack: 1,
    calories: 0,
    sugarG: 0,
    sodiumMg: 15,
    saturatedFatG: 0,
    totalFatG: 0,
    proteinG: 0,
    fiberG: 0,
    carbsG: 0,
    summary:
      '0 kkal dan 0g gula. Pilihan hidrasi terbaik dibanding minuman teh kemasan berpemanis.',
    notes: 'Bebas gula & bebas kalori',
  },
  {
    id: 'prod-biskuit-gandum-utuh',
    name: 'Krekers Gandum Utuh & Biji Chia',
    brand: 'GrainHouse',
    category: 'Sereal & Camilan',
    servingSize: '30 g',
    servingWeightG: 30,
    servingsPerPack: 6,
    calories: 135,
    sugarG: 1.5,
    sodiumMg: 130,
    saturatedFatG: 0.8,
    totalFatG: 4.0,
    proteinG: 3.5,
    fiberG: 3.2,
    carbsG: 21.0,
    summary:
      'Menggunakan tepung gandum utuh kaya serat dengan kadar garam dan gula terkontrol per sajian.',
    notes: 'Tinggi serat pangan',
  },
  {
    id: 'prod-teh-madu-melati',
    name: 'Teh Melati Madu Kemasan Botol',
    brand: 'FloraTea',
    category: 'Minuman',
    servingSize: '250 ml',
    servingWeightG: 250,
    servingsPerPack: 2,
    calories: 90,
    sugarG: 21.0,
    sodiumMg: 25,
    saturatedFatG: 0,
    totalFatG: 0,
    proteinG: 0,
    fiberG: 0,
    carbsG: 22.0,
    summary:
      '1 botol berisi 2 sajian! Menghabiskan 1 botol berarti mengonsumsi 42g gula (~10.5 sendok teh), mendekati batas maksimal gula harian 50g.',
    notes: 'Waspada ukuran sajian 2x per botol',
    imageUrl: '/src/assets/images/sample_sweet_tea_bottle_1795764444728.jpg',
  },
  {
    id: 'prod-kopi-susu-gula-aren',
    name: 'Kopi Susu Gula Aren Siap Minum',
    brand: 'KopiKemas',
    category: 'Minuman',
    servingSize: '220 ml',
    servingWeightG: 220,
    servingsPerPack: 1,
    calories: 170,
    sugarG: 22.0,
    sodiumMg: 95,
    saturatedFatG: 3.5,
    totalFatG: 5.0,
    proteinG: 3.5,
    fiberG: 0,
    carbsG: 27.0,
    summary:
      'Mengandung 22g gula (5.5 sdt) dan lemak jenuh krimer 3.5g dalam satu botol. Sebaiknya dibatasi atau pilih varian less sugar.',
    notes: '44% batas gula harian per botol',
  },
  {
    id: 'prod-mi-instan-goreng',
    name: 'Mi Instan Goreng Klasik',
    brand: 'MiNusantara',
    category: 'Mi & Makanan Instan',
    servingSize: '85 g',
    servingWeightG: 85,
    servingsPerPack: 1,
    calories: 380,
    sugarG: 6.0,
    sodiumMg: 1090,
    saturatedFatG: 7.0,
    totalFatG: 14.0,
    proteinG: 8.0,
    fiberG: 2.0,
    carbsG: 54.0,
    summary:
      'Natrium sangat tinggi (1090mg = 54% batas garam harian) serta lemak jenuh 7g. Tambahkan sayuran segar & kurangi setengah bumbu jika dikonsumsi.',
    notes: 'Natrium tinggi >50% AKG harian',
  },
  {
    id: 'prod-keripik-kentang-asin',
    name: 'Keripik Kentang Rasa Barbekyu',
    brand: 'CrunchJoy',
    category: 'Sereal & Camilan',
    servingSize: '20 g',
    servingWeightG: 20,
    servingsPerPack: 4,
    calories: 110,
    sugarG: 1.5,
    sodiumMg: 195,
    saturatedFatG: 3.2,
    totalFatG: 6.5,
    proteinG: 1.2,
    fiberG: 0.8,
    carbsG: 11.5,
    summary:
      'Takaran saji tertulis kecil (20g), padahal 1 bungkus isi 4 sajian = 440 kkal dan 780mg natrium serta tinggi lemak jenuh.',
    notes: 'Perhatikan porsi per bungkus (4x sajian)',
  },
  {
    id: 'prod-yogurt-stroberi-botol',
    name: 'Minuman Yogurt Rasa Stroberi',
    brand: 'BerryMilk',
    category: 'Susu & Yogurt',
    servingSize: '200 ml',
    servingWeightG: 200,
    servingsPerPack: 1,
    calories: 145,
    sugarG: 20.0,
    sodiumMg: 85,
    saturatedFatG: 1.8,
    totalFatG: 2.5,
    proteinG: 4.5,
    fiberG: 0.3,
    carbsG: 26.0,
    summary:
      'Meskipun berlabel yogurt, varian rasa buah kemasan sering mengandung 20g gula tambahan (5 sdt). Bandingkan dengan yogurt plain.',
    notes: 'Gula tambahan cukup tinggi',
  },
  {
    id: 'prod-saus-sambal-botol',
    name: 'Saus Sambal Ekstra Pedas',
    brand: 'RasaDapur',
    category: 'Bumbu & Saus',
    servingSize: '15 g',
    servingWeightG: 15,
    servingsPerPack: 20,
    calories: 20,
    sugarG: 3.5,
    sodiumMg: 310,
    saturatedFatG: 0,
    totalFatG: 0,
    proteinG: 0.2,
    fiberG: 0.3,
    carbsG: 4.5,
    summary:
      '1 sendok makan (15g) menyumbang 310mg natrium. Penggunaan berlebihan pada makanan berkuah atau gorengan mempercepat batas garam harian.',
    notes: 'Kontrol takaran sendok makan',
  },
  {
    id: 'prod-edamame-panggang',
    name: 'Kacang Edamame Panggang Rendah Garam',
    brand: 'GreenSnap',
    category: 'Sereal & Camilan',
    servingSize: '35 g',
    servingWeightG: 35,
    servingsPerPack: 2,
    calories: 145,
    sugarG: 1.2,
    sodiumMg: 75,
    saturatedFatG: 0.6,
    totalFatG: 4.5,
    proteinG: 13.0,
    fiberG: 5.0,
    carbsG: 11.0,
    summary:
      'Camilan padat gizi: 13g protein nabati dan 5g serat per sajian dengan kadar natrium dan lemak jenuh yang sangat rendah.',
    notes: 'Grade A · Camilan tinggi protein & serat',
  },
];

export const SEED_PRODUCTS: ProductItem[] = RAW_SEED_PRODUCTS.map((raw) => {
  const nutrition = {
    calories: raw.calories,
    sugarG: raw.sugarG,
    sodiumMg: raw.sodiumMg,
    saturatedFatG: raw.saturatedFatG,
    totalFatG: raw.totalFatG,
    proteinG: raw.proteinG,
    fiberG: raw.fiberG,
    carbsG: raw.carbsG,
  };
  const graded = calculateFoodGrade(nutrition, raw.servingWeightG, raw.category);
  return {
    id: raw.id,
    name: raw.name,
    brand: raw.brand,
    category: raw.category,
    servingSize: raw.servingSize,
    servingWeightG: raw.servingWeightG,
    servingsPerPack: raw.servingsPerPack,
    nutrition,
    grade: graded.grade,
    gradeScore: graded.score,
    isHealthierChoice: graded.isHealthierChoice,
    summary: raw.summary,
    notes: raw.notes,
    imageUrl: raw.imageUrl,
    source: 'seed',
    updatedAt: '2026-11-26T08:00:00.000Z',
  };
});

export const DEFAULT_GOALS: DailyGoals = {
  calories: 2000,
  sugarG: 50, // Kemenkes RI max 50g / 4 sdm
  sodiumMg: 2000, // Kemenkes RI max 2000mg garam/natrium (1 sdt garam)
  saturatedFatG: 20, // ~10% dari 2000 kkal
  proteinG: 60,
  fiberG: 25,
};

export const DEFAULT_REMINDERS: ReminderItem[] = [
  {
    id: 'rem-sarapan',
    title: 'Cek Label Sarapan',
    message: 'Waktunya cek takaran saji dan kadar gula pada menu sarapan kemasan Anda.',
    time: '07:30',
    enabled: true,
  },
  {
    id: 'rem-siang',
    title: 'Pantau Batas GGL Siang',
    message: 'Ingat rumus G4 G1 L5: cek asupan garam dan minuman manis Anda siang ini.',
    time: '13:00',
    enabled: true,
  },
  {
    id: 'rem-malam',
    title: 'Evaluasi Konsumsi Harian',
    message: 'Catat camilan atau minuman sore ke Riwayat Konsumsi dan tinjau dashboard Anda.',
    time: '20:00',
    enabled: false,
  },
];

export interface EducationLesson {
  id: string;
  number: string;
  title: string;
  subtitle: string;
  keyRule: string;
  points: string[];
  practicalTip: string;
}

export const EDUCATION_LESSONS: EducationLesson[] = [
  {
    id: 'lesson-serving-size',
    number: '01',
    title: 'Jebakan Takaran Saji & Jumlah Sajian',
    subtitle: 'Angka di tabel gizi bukan selalu untuk satu kemasan penuh.',
    keyRule: 'Total Gizi Kemasan = Nilai per Sajian × Sajian per Kemasan',
    points: [
      'Banyak botol minuman (500 ml) menulis takaran saji 250 ml (2 sajian per kemasan). Jika diminum habis, gula dan kalori dikalikan dua.',
      'Camilan renyah sering memakai takaran saji 20 g padahal isi bersih 80 g (4 sajian).',
      'Selalu periksa baris paling atas pada tabel Informasi Nilai Gizi sebelum melihat angka kalori.',
    ],
    practicalTip:
      'Kalikan angka gula dan natrium dengan jumlah sajian jika Anda berencana menghabiskan seluruh kemasan sekaligus.',
  },
  {
    id: 'lesson-ggl',
    number: '02',
    title: 'Rumus Kemenkes RI: G4 · G1 · L5',
    subtitle: 'Batas aman harian Gula, Garam, dan Lemak orang dewasa.',
    keyRule: 'Gula ≤ 50 g (4 sdm) · Garam/Natrium ≤ 2000 mg (1 sdt) · Lemak Total ≤ 67 g (5 sdm)',
    points: [
      'Gula: 1 sendok teh setara ~4 gram gula. Minuman dengan 24 g gula sudah setara 6 sendok teh.',
      'Natrium: Batas aman natrium harian adalah 2.000 mg. Satu bungkus mi instan dapat menyumbang lebih dari 50% batas ini.',
      'Lemak Jenuh: Usahakan tidak melebihi 20 g per hari (10% total energi) untuk menjaga kesehatan pembuluh darah.',
    ],
    practicalTip:
      'Gunakan indikator % AKG (Angka Kecukupan Gizi): angka ≤ 5% tergolong rendah, sedangkan ≥ 20% tergolong tinggi untuk satu porsi.',
  },
  {
    id: 'lesson-hidden-sugar',
    number: '03',
    title: 'Mengenali Nama Samaran Gula di Komposisi',
    subtitle: 'Daftar komposisi diurutkan dari bahan terbanyak hingga tersedikit.',
    keyRule: 'Jika gula atau pemanis berada di urutan 1–3, produk cenderung tinggi gula.',
    points: [
      'Perhatikan istilah: Sukrosa, Sirup Jagung Tinggi Fruktosa (HFCS), Dekstrosa, Maltosa, Maltodekstrin, Gula Invert, dan Konsentrat Sari Buah.',
      'Klaim "Tanpa Gula Pasir" bukan berarti bebas pemanis—cek apakah ada sirup glukosa atau madu pekat.',
      'Produk gurih seperti saus sambal, roti tawar, dan yogurt rasa buah sering menyembunyikan gula tambahan.',
    ],
    practicalTip:
      'Bandingkan jumlah "Gula Total" (g) dengan daftar komposisi untuk memastikan apakah manisnya berasal dari buah/susu alami atau gula tambahan.',
  },
  {
    id: 'lesson-food-grading',
    number: '04',
    title: 'Memahami Food Grading (Grade A–E) & Pilihan Lebih Sehat',
    subtitle: 'Sistem penilaian ringkas per 100 g / 100 ml agar adil antar produk.',
    keyRule: 'Grade A & B = Pilihan Lebih Sehat · Grade C = Wajar · Grade D & E = Batasi',
    points: [
      'Poin penalti diberikan berdasarkan kepadatan energi, gula, lemak jenuh, dan natrium per 100 g/ml.',
      'Poin pengurang (positif) diberikan jika produk kaya serat pangan dan protein.',
      'Normalisasi per 100 g/ml mencegah produsen mengecilkan takaran saji agar label terlihat "rendah kalori".',
    ],
    practicalTip:
      'Saat memilih produk dalam kategori yang sama (misal dua merek yogurt), selalu pilih Grade yang lebih tinggi (A atau B).',
  },
];

export interface ComparisonChallenge {
  id: string;
  title: string;
  scenario: string;
  optionA: {
    name: string;
    servingInfo: string;
    calories: number;
    sugarG: number;
    sodiumMg: number;
    saturatedFatG: number;
    fiberG: number;
    proteinG: number;
    grade: 'A' | 'B' | 'C' | 'D' | 'E';
  };
  optionB: {
    name: string;
    servingInfo: string;
    calories: number;
    sugarG: number;
    sodiumMg: number;
    saturatedFatG: number;
    fiberG: number;
    proteinG: number;
    grade: 'A' | 'B' | 'C' | 'D' | 'E';
  };
  correctChoice: 'A' | 'B';
  explanation: string;
}

export const COMPARISON_CHALLENGES: ComparisonChallenge[] = [
  {
    id: 'cmp-yogurt',
    title: 'Memilih Camilan Yogurt Harian',
    scenario: 'Anda ingin sarapan cepat dengan yogurt kemasan berukuran sama (150–200 g). Mana pilihan yang lebih sehat?',
    optionA: {
      name: 'Yogurt Rasa Stroberi Kemasan',
      servingInfo: '1 botol (200 ml · 1 sajian)',
      calories: 145,
      sugarG: 20,
      sodiumMg: 85,
      saturatedFatG: 1.8,
      fiberG: 0.3,
      proteinG: 4.5,
      grade: 'D',
    },
    optionB: {
      name: 'Greek Yogurt Plain Rendah Lemak',
      servingInfo: '1 cup (150 g · 1 sajian)',
      calories: 110,
      sugarG: 4.5,
      sodiumMg: 65,
      saturatedFatG: 1.5,
      fiberG: 0,
      proteinG: 14,
      grade: 'A',
    },
    correctChoice: 'B',
    explanation:
      'Greek Yogurt Plain (Grade A) memiliki protein 3x lebih tinggi (14 g vs 4.5 g) dan gula 4x lebih rendah (4.5 g vs 20 g) karena tanpa sirup buah tambahan.',
  },
  {
    id: 'cmp-tea',
    title: 'Minuman Teh Siap Saji',
    scenario: 'Anda haus di siang hari dan memilih teh dalam botol 350–500 ml. Mana pilihan lebih sehat?',
    optionA: {
      name: 'Teh Hijau Seduh Tanpa Gula',
      servingInfo: '350 ml (1 sajian)',
      calories: 0,
      sugarG: 0,
      sodiumMg: 15,
      saturatedFatG: 0,
      fiberG: 0,
      proteinG: 0,
      grade: 'A',
    },
    optionB: {
      name: 'Teh Melati Madu Botol',
      servingInfo: '250 ml per sajian (2 sajian/botol)',
      calories: 90,
      sugarG: 21,
      sodiumMg: 25,
      saturatedFatG: 0,
      fiberG: 0,
      proteinG: 0,
      grade: 'D',
    },
    correctChoice: 'A',
    explanation:
      'Teh Melati Madu memiliki 2 sajian per botol sehingga total gulanya 42 g (~10.5 sdt)! Teh Hijau Tanpa Gula (Grade A) memberi hidrasi tanpa lonjakan gula darah.',
  },
  {
    id: 'cmp-snack',
    title: 'Camilan Sore di Kantor',
    scenario: 'Perut mulai lapar pukul 16.00. Bandingkan dua camilan kemasan berikut:',
    optionA: {
      name: 'Keripik Kentang Rasa Barbekyu',
      servingInfo: '20 g per sajian (4 sajian/bungkus)',
      calories: 110,
      sugarG: 1.5,
      sodiumMg: 195,
      saturatedFatG: 3.2,
      fiberG: 0.8,
      proteinG: 1.2,
      grade: 'D',
    },
    optionB: {
      name: 'Edamame Panggang Rendah Garam',
      servingInfo: '35 g per sajian (2 sajian/bungkus)',
      calories: 145,
      sugarG: 1.2,
      sodiumMg: 75,
      saturatedFatG: 0.6,
      fiberG: 5,
      proteinG: 13,
      grade: 'A',
    },
    correctChoice: 'B',
    explanation:
      'Edamame Panggang (Grade A) menyediakan 13 g protein dan 5 g serat dengan lemak jenuh sangat rendah (0.6 g). Keripik kentang tinggi lemak jenuh dan natrium per 100 g.',
  },
  {
    id: 'cmp-breakfast',
    title: 'Sereal & Pendamping Susu',
    scenario: 'Pilih pendamping susu nabati yang paling ramah gula harian:',
    optionA: {
      name: 'Susu Oat Tanpa Tambahan Gula',
      servingInfo: '250 ml (1 sajian)',
      calories: 105,
      sugarG: 1,
      sodiumMg: 85,
      saturatedFatG: 0.4,
      fiberG: 2,
      proteinG: 3,
      grade: 'A',
    },
    optionB: {
      name: 'Kopi Susu Gula Aren Kemasan',
      servingInfo: '220 ml (1 sajian)',
      calories: 170,
      sugarG: 22,
      sodiumMg: 95,
      saturatedFatG: 3.5,
      fiberG: 0,
      proteinG: 3.5,
      grade: 'D',
    },
    correctChoice: 'A',
    explanation:
      'Susu Oat Tanpa Gula hanya mengandung 1 g gula alami dan 0.4 g lemak jenuh (Grade A), sementara kopi susu kemasan mengandung 22 g gula dan 3.5 g lemak jenuh.',
  },
];

export interface QuizQuestion {
  id: string;
  topic: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 'q1',
    topic: 'Takaran Saji',
    question:
      'Sebuah botol minuman tertulis: "Takaran Saji: 200 ml · 2.5 Sajian per Kemasan · Gula: 12 g per sajian". Jika Anda menghabiskan seluruh isi botol, berapa gram gula yang masuk ke tubuh?',
    options: ['12 gram', '24 gram', '30 gram', '40 gram'],
    correctIndex: 2,
    explanation:
      '12 g gula × 2.5 sajian = 30 gram gula (setara 7.5 sendok teh gula dalam satu botol).',
  },
  {
    id: 'q2',
    topic: 'Batas GGL Harian',
    question:
      'Menurut anjuran Kementerian Kesehatan RI (G4 G1 L5), berapakah batas maksimal konsumsi gula harian untuk orang dewasa?',
    options: ['25 gram (2 sdm)', '50 gram (4 sdm)', '75 gram (6 sdm)', '100 gram (8 sdm)'],
    correctIndex: 1,
    explanation:
      'Anjuran G4 G1 L5 Kemenkes RI menetapkan batas gula maksimal 50 gram (4 sendok makan), garam 2000 mg natrium (1 sdt), dan lemak 67 gram (5 sdm) per hari.',
  },
  {
    id: 'q3',
    topic: 'Natrium & Garam',
    question:
      'Satu bungkus mi instan mengandung 1.100 mg natrium. Persentase tersebut setara dengan berapa persen dari batas maksimal natrium harian (2.000 mg)?',
    options: ['15%', '25%', '55%', '85%'],
    correctIndex: 2,
    explanation:
      '1.100 mg ÷ 2.000 mg = 55% dari batas maksimal natrium harian hanya dari satu porsi mi instan.',
  },
  {
    id: 'q4',
    topic: 'Komposisi Bahan',
    question:
      'Pada daftar komposisi makanan kemasan, bagaimana urutan penulisan bahan baku diatur?',
    options: [
      'Diurutkan berdasarkan abjad A–Z',
      'Diurutkan dari bahan dengan bobot paling banyak ke paling sedikit',
      'Diurutkan dari bahan paling sehat ke paling tidak sehat',
      'Acak sesuai kebijakan produsen',
    ],
    correctIndex: 1,
    explanation:
      'Daftar komposisi wajib diurutkan dari bahan penyusun dengan proporsi bobot terbesar ke terkecil.',
  },
  {
    id: 'q5',
    topic: 'Gula Tersembunyi',
    question:
      'Manakah di antara daftar bahan berikut yang BUKAN merupakan nama lain atau sumber gula tambahan?',
    options: [
      'Sirup Jagung Tinggi Fruktosa (HFCS)',
      'Maltodekstrin / Dekstrosa',
      'Inulin (Serat Akar Chicory)',
      'Sukrosa / Gula Invert',
    ],
    correctIndex: 2,
    explanation:
      'Inulin adalah serat pangan prebiotik, sedangkan HFCS, maltodekstrin, dekstrosa, dan sukrosa adalah bentuk karbohidrat sederhana/pemanis.',
  },
  {
    id: 'q6',
    topic: 'Food Grading',
    question:
      'Mengapa sistem Food Grading (Grade A–E) menghitung nilai gizi per 100 g atau 100 ml, bukan hanya per sajian kemasan?',
    options: [
      'Agar angka kalori terlihat lebih kecil',
      'Agar perbandingan antar produk adil meski ukuran takaran saji dibuat sangat kecil',
      'Karena timbangan pabrik hanya memakai kelipatan 100',
      'Untuk menghapus informasi protein dan serat',
    ],
    correctIndex: 1,
    explanation:
      'Standarisasi per 100 g / 100 ml membuat perbandingan antar merek objektif dan mencegah trik takaran saji mini.',
  },
  {
    id: 'q7',
    topic: 'Interpretasi % AKG',
    question:
      'Saat membaca tabel Informasi Nilai Gizi, aturan praktis menyatakan suatu zat gizi tergolong TINGGI jika % AKG per sajian mencapai:',
    options: ['1% atau kurang', '5% atau kurang', '10% tepat', '20% atau lebih'],
    correctIndex: 3,
    explanation:
      'Aturan praktis 5/20: ≤ 5% AKG berarti rendah, sedangkan ≥ 20% AKG berarti tinggi (bagus untuk serat/protein, perlu diwaspadai untuk gula/natrium/lemak jenuh).',
  },
  {
    id: 'q8',
    topic: 'Pilihan Lebih Sehat',
    question:
      'Produk A mengandung 18 g gula & 0.5 g serat per 100 g (Grade D). Produk B mengandung 3 g gula, 5 g serat, & 12 g protein per 100 g (Grade A). Mana yang layak dipilih untuk konsumsi rutin?',
    options: [
      'Produk A karena rasanya lebih manis dan cepat dicerna',
      'Produk B karena rendah gula serta tinggi serat dan protein',
      'Keduanya sama saja selama kalorinya di bawah 500 kkal',
      'Produk A asalkan diminum bersama air putih',
    ],
    correctIndex: 1,
    explanation:
      'Grade A menandakan profil nutrisi seimbang: gula rendah serta kontribusi serat dan protein yang baik untuk kesehatan metabolik.',
  },
];
