import React, { useState } from 'react';
import { CheckCircle2, Circle, SlidersHorizontal, BookOpen } from 'lucide-react';
import { EDUCATION_LESSONS } from '../data/seedData';
import { calculateFoodGrade, ProductCategory } from '../types/nutrition';
import { GradeStamp } from './GradeStamp';

interface EducationViewProps {
  completedLessons: string[];
  onToggleLesson: (lessonId: string) => Promise<void>;
}

type LabelPartKey =
  | 'serving'
  | 'energy'
  | 'fat'
  | 'sugar'
  | 'sodium'
  | 'fiberProtein'
  | 'akg';

interface LabelPartDetail {
  key: LabelPartKey;
  title: string;
  headline: string;
  explanation: string;
  metaphor: string;
  rule: string;
}

const LABEL_PARTS: Record<LabelPartKey, LabelPartDetail> = {
  serving: {
    key: 'serving',
    title: 'Takaran Saji & Sajian per Kemasan',
    headline: 'Selalu cek baris paling atas terlebih dahulu',
    explanation:
      'Semua angka kalori, gula, dan garam di bawahnya hanya berlaku untuk 1 takaran saji (125 ml), bukan 1 botol penuh (250 ml). Jika diminum habis, semua angka harus dikali 2.',
    metaphor: '1 botol minuman ini sebenarnya dihitung sebagai 2 porsi minum.',
    rule: 'Total Asupan = Angka Label × Jumlah Sajian yang Dihabiskan',
  },
  energy: {
    key: 'energy',
    title: 'Energi Total (Kalori)',
    headline: 'Bahan bakar harian tubuh Anda',
    explanation:
      'Kebutuhan energi rata-rata orang dewasa Indonesia adalah 2.000–2.150 kkal/hari. Camilan kemasan idealnya menyumbang sekitar 100–200 kkal per waktu ngemil.',
    metaphor: '110 kkal × 2 sajian = 220 kkal, setara ~1 porsi nasi putih sedang (125 g).',
    rule: 'Waspadai minuman manis cair yang menambah kalori tanpa memberi rasa kenyang.',
  },
  fat: {
    key: 'fat',
    title: 'Lemak Total & Lemak Jenuh',
    headline: 'Fokus pada angka Lemak Jenuh, bukan hanya Lemak Total',
    explanation:
      'Lemak tak jenuh dari kacang atau oat baik untuk tubuh, sedangkan lemak jenuh berlebih (minyak sawit olahan, krimer, gorengan kemasan) dapat meningkatkan kolesterol LDL.',
    metaphor: 'Batas lemak jenuh ideal sekitar ≤ 20 g per hari untuk diet 2.000 kkal.',
    rule: 'Pilih produk dengan lemak jenuh ≤ 1.5 g per 100 g atau ≤ 5% AKG.',
  },
  sugar: {
    key: 'sugar',
    title: 'Gula Total',
    headline: 'Setiap 4 gram gula setara 1 sendok teh gula pasir',
    explanation:
      'Batas aman gula tambahan Kemenkes RI adalah 50 g per hari (4 sendok makan). Pada contoh ini, 1 sajian berisi 14 g gula — jika 1 botol (2 sajian) dihabiskan, masuk 28 g gula!',
    metaphor: '28 gram gula dalam satu botol = 7 sendok teh gula pasir.',
    rule: 'Target harian: ≤ 50 g/hari. Untuk minuman kemasan, pilih yang ≤ 5 g/100 ml.',
  },
  sodium: {
    key: 'sodium',
    title: 'Garam (Natrium)',
    headline: 'Natrium tersembunyi di makanan manis maupun gurih',
    explanation:
      'Batas maksimal natrium harian adalah 2.000 mg (setara 1 sendok teh garam dapur). Mengonsumsi produk dengan natrium ≥ 400 mg per sajian membuat kuota harian cepat penuh.',
    metaphor: '1.000 mg natrium = setengah sendok teh garam penuh.',
    rule: 'Pilih makanan kemasan dengan natrium ≤ 120 mg per 100 g untuk kategori rendah garam.',
  },
  fiberProtein: {
    key: 'fiberProtein',
    title: 'Serat Pangan & Protein',
    headline: 'Dua nutrisi pelindung yang menaikkan Food Grade',
    explanation:
      'Serat memperlambat penyerapan gula dan menjaga pencernaan, sementara protein membantu menjaga massa otot dan rasa kenyang lebih lama.',
    metaphor: 'Kebutuhan serat harian orang dewasa: 25–30 gram per hari.',
    rule: 'Produk bernilai baik memiliki ≥ 3 g serat atau ≥ 6 g protein per sajian.',
  },
  akg: {
    key: 'akg',
    title: '% AKG (Angka Kecukupan Gizi)',
    headline: 'Gunakan Patokan 5% Rendah · 20% Tinggi',
    explanation:
      'Persentase AKG menunjukkan seberapa besar satu sajian mengisi kebutuhan gizi harian berdasarkan acuan 2.150 kkal.',
    metaphor: '≤ 5% AKG = Rendah · ≥ 20% AKG = Tinggi.',
    rule: 'Cari % AKG TINGGI untuk serat & protein, dan % AKG RENDAH untuk gula, natrium, & lemak jenuh.',
  },
};

export const EducationView: React.FC<EducationViewProps> = ({
  completedLessons,
  onToggleLesson,
}) => {
  const [activePart, setActivePart] = useState<LabelPartKey>('serving');

  // Interactive Food Grading Simulator State
  const [simCategory, setSimCategory] = useState<ProductCategory>('Sereal & Camilan');
  const [simCalories, setSimCalories] = useState<number>(360);
  const [simSugar, setSimSugar] = useState<number>(8);
  const [simSatFat, setSimSatFat] = useState<number>(1.8);
  const [simSodium, setSimSodium] = useState<number>(140);
  const [simFiber, setSimFiber] = useState<number>(6.5);
  const [simProtein, setSimProtein] = useState<number>(9.5);

  const simResult = calculateFoodGrade(
    {
      calories: simCalories,
      sugarG: simSugar,
      sodiumMg: simSodium,
      saturatedFatG: simSatFat,
      totalFatG: simSatFat * 2,
      proteinG: simProtein,
      fiberG: simFiber,
      carbsG: 45,
    },
    100,
    simCategory
  );

  const applySimulatorPreset = (preset: 'granola' | 'tea' | 'noodle') => {
    if (preset === 'granola') {
      setSimCategory('Sereal & Camilan');
      setSimCalories(390);
      setSimSugar(6);
      setSimSatFat(1.5);
      setSimSodium(95);
      setSimFiber(8.5);
      setSimProtein(11);
    } else if (preset === 'tea') {
      setSimCategory('Minuman');
      setSimCalories(42);
      setSimSugar(10.5);
      setSimSatFat(0);
      setSimSodium(15);
      setSimFiber(0);
      setSimProtein(0);
    } else {
      setSimCategory('Mi & Makanan Instan');
      setSimCalories(445);
      setSimSugar(7);
      setSimSatFat(8.2);
      setSimSodium(1280);
      setSimFiber(2.3);
      setSimProtein(9.4);
    }
  };

  const selectedDetail = LABEL_PARTS[activePart];
  const progressPct = Math.round((completedLessons.length / EDUCATION_LESSONS.length) * 100);

  return (
    <div className="space-y-10">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-emerald-700">
            Modul Edukasi Interaktif · Bedah Informasi Nilai Gizi BPOM
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Cara Cepat Membaca Label Gizi Kemasan
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Klik setiap bagian pada contoh tabel Informasi Nilai Gizi di bawah untuk memahami
            artinya dalam takaran sendok sehari-hari, lalu uji rumus Food Grading secara langsung.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 shrink-0">
          <p className="text-xs text-slate-500">Progres Belajar</p>
          <p className="text-base font-bold font-mono tabular-nums text-slate-900">
            {completedLessons.length}/{EDUCATION_LESSONS.length} Modul ({progressPct}%)
          </p>
        </div>
      </div>

      {/* Zone 1: Interactive Nutrition Label Anatomy (Two-Zone Sandbox) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Interactive BPOM Nutrition Facts Card */}
        <div className="lg:col-span-5 bg-white border-2 border-slate-900 rounded-xl p-5 shadow-sm">
          <div className="border-b-4 border-slate-900 pb-2 mb-3">
            <h2 className="text-lg font-extrabold tracking-tight text-slate-900 uppercase">
              Informasi Nilai Gizi
            </h2>
            <p className="text-xs text-slate-500">Klik baris mana saja untuk melihat penjelasan</p>
          </div>

          <button
            type="button"
            onClick={() => setActivePart('serving')}
            className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors mb-3 cursor-pointer ${
              activePart === 'serving'
                ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <div className="flex justify-between text-xs font-semibold">
              <span>Takaran Saji</span>
              <span className="font-mono tabular-nums">125 ml</span>
            </div>
            <div className="flex justify-between text-xs text-slate-600 mt-0.5">
              <span>Jumlah Sajian per Kemasan</span>
              <span className="font-mono font-bold tabular-nums">2 Sajian</span>
            </div>
          </button>

          <div className="flex justify-between text-[11px] font-semibold text-slate-500 px-3 pb-1 border-b border-slate-300">
            <span>Zat Gizi per Sajian</span>
            <button
              type="button"
              onClick={() => setActivePart('akg')}
              className={`underline cursor-pointer ${
                activePart === 'akg' ? 'text-emerald-700 font-bold' : 'text-slate-600'
              }`}
            >
              % AKG*
            </button>
          </div>

          <div className="divide-y divide-slate-200 mt-1 text-sm">
            {[
              {
                key: 'energy' as LabelPartKey,
                label: 'Energi Total',
                amount: '110 kkal',
                akg: '5%',
              },
              {
                key: 'fat' as LabelPartKey,
                label: 'Lemak Total / Jenuh',
                amount: '3 g / 1.5 g',
                akg: '4% / 8%',
              },
              {
                key: 'fiberProtein' as LabelPartKey,
                label: 'Protein & Serat Pangan',
                amount: '4 g / 3 g',
                akg: '7% / 10%',
              },
              {
                key: 'sugar' as LabelPartKey,
                label: 'Gula Total',
                amount: '14 g',
                akg: '28%',
              },
              {
                key: 'sodium' as LabelPartKey,
                label: 'Garam (Natrium)',
                amount: '160 mg',
                akg: '8%',
              },
            ].map((row) => (
              <button
                key={row.key}
                type="button"
                onClick={() => setActivePart(row.key)}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-left transition-colors cursor-pointer ${
                  activePart === row.key
                    ? 'bg-emerald-50 text-emerald-950 font-semibold'
                    : 'hover:bg-slate-50 text-slate-800'
                }`}
              >
                <span>{row.label}</span>
                <span className="font-mono tabular-nums text-xs">
                  {row.amount} <span className="text-slate-400 ml-2">{row.akg}</span>
                </span>
              </button>
            ))}
          </div>

          <p className="text-[11px] text-slate-500 mt-3 pt-2 border-t border-slate-200">
            *Persen AKG berdasarkan kebutuhan energi 2150 kkal. Kebutuhan energi Anda mungkin lebih
            tinggi atau lebih rendah.
          </p>
        </div>

        {/* Right: Contextual Explanation Deck */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap gap-1.5 pb-4 border-b border-slate-100">
            {(Object.keys(LABEL_PARTS) as LabelPartKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setActivePart(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activePart === key
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {LABEL_PARTS[key].title.split('&')[0].trim()}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            <p className="text-xs font-semibold text-emerald-700">{selectedDetail.title}</p>
            <h3 className="text-xl font-bold text-slate-900">{selectedDetail.headline}</h3>
            <p className="text-sm text-slate-600 leading-relaxed">{selectedDetail.explanation}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <p className="text-xs font-semibold text-slate-500">Perumpamaan Nyata</p>
              <p className="text-sm font-medium text-slate-900">{selectedDetail.metaphor}</p>
            </div>
            <div className="p-4 rounded-lg bg-emerald-50/70 border border-emerald-200 space-y-1">
              <p className="text-xs font-semibold text-emerald-800">Aturan Praktis</p>
              <p className="text-sm font-medium text-emerald-950">{selectedDetail.rule}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Zone 2: Interactive Food Grading Simulator (per 100g/100ml) */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-start gap-3">
            <SlidersHorizontal className="w-5 h-5 text-emerald-700 mt-1 shrink-0" />
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Simulasi Interaktif Food Grading (per 100 g / 100 ml)
              </h2>
              <p className="text-sm text-slate-500">
                Geser angka nutrisi di bawah untuk melihat bagaimana Gula, Natrium, Lemak Jenuh,
                Serat, dan Protein memengaruhi skor Grade A–E.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => applySimulatorPreset('granola')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 whitespace-nowrap cursor-pointer"
            >
              Contoh: Granola Sehat
            </button>
            <button
              type="button"
              onClick={() => applySimulatorPreset('tea')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 whitespace-nowrap cursor-pointer"
            >
              Contoh: Teh Botol Manis
            </button>
            <button
              type="button"
              onClick={() => applySimulatorPreset('noodle')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 whitespace-nowrap cursor-pointer"
            >
              Contoh: Mi Instan
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Kategori Produk
              </label>
              <div className="flex flex-wrap gap-2">
                {(['Minuman', 'Sereal & Camilan', 'Susu & Yogurt', 'Mi & Makanan Instan'] as ProductCategory[]).map(
                  (cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSimCategory(cat)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap cursor-pointer ${
                        simCategory === cat
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {cat}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
              {[
                {
                  label: 'Energi (per 100g/ml)',
                  value: simCalories,
                  unit: 'kkal',
                  min: 0,
                  max: 600,
                  step: 10,
                  onChange: setSimCalories,
                },
                {
                  label: 'Gula Total',
                  value: simSugar,
                  unit: 'g',
                  min: 0,
                  max: 45,
                  step: 0.5,
                  onChange: setSimSugar,
                },
                {
                  label: 'Natrium (Garam)',
                  value: simSodium,
                  unit: 'mg',
                  min: 0,
                  max: 1500,
                  step: 10,
                  onChange: setSimSodium,
                },
                {
                  label: 'Lemak Jenuh',
                  value: simSatFat,
                  unit: 'g',
                  min: 0,
                  max: 15,
                  step: 0.5,
                  onChange: setSimSatFat,
                },
                {
                  label: 'Serat Pangan (Positif)',
                  value: simFiber,
                  unit: 'g',
                  min: 0,
                  max: 12,
                  step: 0.5,
                  onChange: setSimFiber,
                },
                {
                  label: 'Protein (Positif)',
                  value: simProtein,
                  unit: 'g',
                  min: 0,
                  max: 20,
                  step: 0.5,
                  onChange: setSimProtein,
                },
              ].map((slider) => (
                <div key={slider.label} className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-700">{slider.label}</span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900">
                      {slider.value} {slider.unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={slider.min}
                    max={slider.max}
                    step={slider.step}
                    value={slider.value}
                    onChange={(e) => slider.onChange(Number(e.target.value))}
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-500">Hasil Simulasi Food Grading</p>
              <p className="text-xs text-slate-500">Kategori: {simCategory}</p>
            </div>

            <GradeStamp grade={simResult.grade} size="lg" />

            <div className="space-y-2 pt-2 border-t border-slate-200 text-xs text-slate-700">
              <div className="flex justify-between">
                <span>Skor Keseimbangan Gizi</span>
                <span className="font-mono font-bold tabular-nums">{simResult.score} poin</span>
              </div>
              <div className="flex justify-between">
                <span>Status Pilihan Lebih Sehat</span>
                <span className="font-semibold">
                  {simResult.isHealthierChoice ? 'Ya (Grade A/B)' : 'Tidak (Grade C–E)'}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Takaran Gula per 100g/ml</span>
                <span className="font-mono tabular-nums">{(simSugar / 4).toFixed(1)} sendok teh</span>
              </div>
            </div>

            {/* Grade Scale Visual */}
            <div className="grid grid-cols-5 gap-1.5 pt-2">
              {(['A', 'B', 'C', 'D', 'E'] as const).map((g) => (
                <div
                  key={g}
                  className={`py-2 text-center rounded-md font-mono text-xs font-bold border ${
                    simResult.grade === g
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-400'
                  }`}
                >
                  {g}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Zone 3: 4-Stage Progressive Micro-Lessons */}
      <section className="space-y-5">
        <div className="flex items-center gap-2.5">
          <BookOpen className="w-5 h-5 text-emerald-700" />
          <h2 className="text-xl font-bold text-slate-900">
            4 Prinsip Wajib Sebelum Membeli Makanan Kemasan
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {EDUCATION_LESSONS.map((lesson) => {
            const done = completedLessons.includes(lesson.id);
            return (
              <article
                key={lesson.id}
                className={`bg-white border rounded-xl p-6 flex flex-col justify-between gap-4 transition-colors ${
                  done ? 'border-emerald-300 bg-emerald-50/20' : 'border-slate-200'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-mono font-semibold text-emerald-700">
                        Modul {lesson.number}
                      </p>
                      <h3 className="text-lg font-bold text-slate-900 mt-0.5">{lesson.title}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">{lesson.subtitle}</p>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800">
                    {lesson.keyRule}
                  </div>

                  <ul className="space-y-1.5 text-sm text-slate-600 list-disc pl-4">
                    {lesson.points.map((pt, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {pt}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  <p className="text-xs text-slate-500 line-clamp-2">{lesson.practicalTip}</p>
                  <button
                    type="button"
                    onClick={() => onToggleLesson(lesson.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      done
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {done ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        Selesai Dipelajari
                      </>
                    ) : (
                      <>
                        <Circle className="w-4 h-4" />
                        Tandai Selesai
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
