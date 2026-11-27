import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  Search,
  Check,
  Plus,
  X,
  RefreshCw,
  AlertCircle,
  Sparkles,
  SwitchCamera,
} from 'lucide-react';
import {
  AnalyzedLabelResult,
  FoodGrade,
  GRADE_META,
  MealSlot,
  ProductCategory,
  ProductItem,
} from '../types/nutrition';
import { GradeStamp } from './GradeStamp';

interface ScannerCatalogViewProps {
  products: ProductItem[];
  cameraTrigger?: number;
  onLogConsumption: (payload: {
    productId: string;
    productName: string;
    brand: string;
    category: ProductCategory;
    servingWeightG: number;
    nutritionPerServing: ProductItem['nutrition'];
    servingsConsumed: number;
    mealSlot: MealSlot;
  }) => Promise<void>;
  onSaveProduct: (product: Partial<ProductItem>) => Promise<ProductItem>;
  onNavigateTab: (tab: string) => void;
}

const CATEGORIES: ('Semua' | ProductCategory)[] = [
  'Semua',
  'Minuman',
  'Sereal & Camilan',
  'Susu & Yogurt',
  'Mi & Makanan Instan',
  'Bumbu & Saus',
];

const MEAL_SLOTS: MealSlot[] = ['Sarapan', 'Makan Siang', 'Makan Malam', 'Camilan'];

const SAMPLE_GRANOLA_IMG = '/src/assets/images/sample_granola_pouch_1795764444189.jpg';
const SAMPLE_TEA_IMG = '/src/assets/images/sample_sweet_tea_bottle_1795764444728.jpg';

export const ScannerCatalogView: React.FC<ScannerCatalogViewProps> = ({
  products,
  cameraTrigger = 0,
  onLogConsumption,
  onSaveProduct,
  onNavigateTab,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'Semua' | ProductCategory>('Semua');
  const [gradeFilter, setGradeFilter] = useState<'all' | 'healthy'>('all');

  // Camera & AI Scan state
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<AnalyzedLabelResult | null>(null);
  const [productHint, setProductHint] = useState('');

  // Quick log state
  const [selectedProduct, setSelectedProduct] = useState<ProductItem | null>(null);
  const [servingsToLog, setServingsToLog] = useState<number>(1);
  const [mealSlot, setMealSlot] = useState<MealSlot>('Camilan');
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [savingAction, setSavingAction] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const facingModeRef = useRef<'environment' | 'user'>('environment');
  const attemptIdRef = useRef(0);

  const stopCamera = useCallback(() => {
    attemptIdRef.current += 1;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setCameraStarting(false);
  }, []);

  const startCamera = useCallback(async (modeOverride?: 'environment' | 'user') => {
    const targetMode = modeOverride ?? facingModeRef.current;
    const currentAttempt = ++attemptIdRef.current;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    setCameraError(null);
    setAnalyzeError(null);
    setScanResult(null);
    setCapturedPreview(null);
    setCameraStarting(true);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraStarting(false);
      setCameraActive(false);
      setCameraError(
        'Browser ini tidak mendukung akses kamera langsung. Gunakan tombol Unggah Foto atau Uji Foto.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: targetMode },
        audio: false,
      });

      // Discard stream if component unmounted or a newer attempt/stop superseded it
      if (attemptIdRef.current !== currentAttempt) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      setCameraActive(true);
      setCameraStarting(false);
    } catch {
      if (attemptIdRef.current !== currentAttempt) return;
      setCameraStarting(false);
      setCameraActive(false);
      setCameraError(
        'Izin kamera belum aktif atau perangkat tidak memiliki kamera. Ketuk "Buka Kamera" untuk mencoba lagi, atau unggah foto label.'
      );
    }
  }, []);

  // Sync MediaStream onto <video> element once cameraActive mounts it
  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraActive]);

  // Only open camera automatically when explicitly triggered by a scan CTA button
  useEffect(() => {
    if (cameraTrigger > 0) {
      startCamera();
    }
    return () => {
      stopCamera();
    };
  }, [cameraTrigger, startCamera, stopCamera]);

  const handleToggleFacingMode = () => {
    const nextMode = facingMode === 'environment' ? 'user' : 'environment';
    facingModeRef.current = nextMode;
    setFacingMode(nextMode);
    startCamera(nextMode);
  };

  const runGeminiAnalysis = async (base64Data: string, mimeType: string, previewUrl: string) => {
    setCapturedPreview(previewUrl);
    setAnalyzing(true);
    setAnalyzeError(null);
    setScanResult(null);
    setActionMessage(null);

    try {
      const res = await fetch('/api/analyze-label', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64Data,
          mimeType,
          hint: productHint.trim() || undefined,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(
          'Layanan AI Pemindai membutuhkan server backend atau Netlify Functions dengan GEMINI_API_KEY.'
        );
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menganalisis gambar label gizi.');
      }
      setScanResult(data as AnalyzedLabelResult);
    } catch (err: unknown) {
      setAnalyzeError(err instanceof Error ? err.message : 'Terjadi kesalahan analisis.');
    } finally {
      setAnalyzing(false);
    }
  };

  const captureFromVideo = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const base64 = dataUrl.split(',')[1];
    stopCamera();
    if (base64) {
      runGeminiAnalysis(base64, 'image/jpeg', dataUrl);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const [header, base64] = dataUrl.split(',');
      const mimeMatch = header?.match(/data:(.*?);base64/);
      const mimeType = mimeMatch?.[1] || file.type || 'image/jpeg';
      if (base64) {
        stopCamera();
        runGeminiAnalysis(base64, mimeType, dataUrl);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const analyzeSampleAsset = async (assetUrl: string, hintLabel: string) => {
    setProductHint(hintLabel);
    try {
      const resp = await fetch(assetUrl);
      const blob = await resp.blob();
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const base64 = dataUrl.split(',')[1];
        if (base64) {
          stopCamera();
          runGeminiAnalysis(base64, blob.type || 'image/jpeg', assetUrl);
        }
      };
      reader.readAsDataURL(blob);
    } catch {
      setAnalyzeError('Gagal memuat gambar contoh.');
    }
  };

  const handleLogScannedResult = async () => {
    if (!scanResult) return;
    setSavingAction(true);
    try {
      await onLogConsumption({
        productId: `scan-${Date.now()}`,
        productName: scanResult.productName,
        brand: scanResult.brand,
        category: scanResult.category,
        servingWeightG: scanResult.servingWeightG,
        nutritionPerServing: scanResult.nutrition,
        servingsConsumed: servingsToLog,
        mealSlot,
      });
      setActionMessage(
        `${scanResult.productName} (${servingsToLog}x sajian) berhasil dicatat ke Riwayat Konsumsi & disinkronkan ke Dashboard Kesehatan.`
      );
    } catch (err: unknown) {
      setAnalyzeError(err instanceof Error ? err.message : 'Gagal mencatat konsumsi.');
    } finally {
      setSavingAction(false);
    }
  };

  const handleSaveScannedToCatalog = async () => {
    if (!scanResult) return;
    setSavingAction(true);
    try {
      await onSaveProduct({
        name: scanResult.productName,
        brand: scanResult.brand,
        category: scanResult.category,
        servingSize: scanResult.servingSize,
        servingWeightG: scanResult.servingWeightG,
        servingsPerPack: scanResult.servingsPerPack,
        nutrition: scanResult.nutrition,
        summary: scanResult.plainSummary,
        notes: scanResult.healthierAlternativeSuggestion,
        source: 'ai-scan',
      });
      setActionMessage(
        `${scanResult.productName} disimpan ke Database Produk dan siap disinkronkan ke Google Sheets.`
      );
    } catch (err: unknown) {
      setAnalyzeError(err instanceof Error ? err.message : 'Gagal menyimpan produk.');
    } finally {
      setSavingAction(false);
    }
  };

  const handleLogCatalogProduct = async () => {
    if (!selectedProduct) return;
    setSavingAction(true);
    try {
      await onLogConsumption({
        productId: selectedProduct.id,
        productName: selectedProduct.name,
        brand: selectedProduct.brand,
        category: selectedProduct.category,
        servingWeightG: selectedProduct.servingWeightG,
        nutritionPerServing: selectedProduct.nutrition,
        servingsConsumed: servingsToLog,
        mealSlot,
      });
      setActionMessage(
        `${selectedProduct.name} (${servingsToLog}x sajian) ditambahkan ke Riwayat Konsumsi.`
      );
      setSelectedProduct(null);
    } finally {
      setSavingAction(false);
    }
  };

  const filteredProducts = products.filter((p) => {
    const matchesCat = selectedCategory === 'Semua' || p.category === selectedCategory;
    const matchesHealthy =
      gradeFilter === 'all' || p.grade === 'A' || p.grade === 'B';
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.brand.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q);
    return matchesCat && matchesHealthy && matchesQuery;
  });

  return (
    <div className="space-y-8">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileUpload}
        className="hidden"
      />

      {/* Camera-First Immediate Scanner Workspace */}
      <section
        id="scanner-workspace"
        className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">
              Pemindai Label Gizi Kamera
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Tekan Buka Kamera untuk memindai tabel Informasi Nilai Gizi, atau unggah foto kemasan.
            </p>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() =>
                analyzeSampleAsset(
                  SAMPLE_GRANOLA_IMG,
                  'The Daily Oat Artisanal Granola Oat & Almond Blend'
                )
              }
              disabled={analyzing}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              Uji Granola
            </button>
            <button
              type="button"
              onClick={() =>
                analyzeSampleAsset(
                  SAMPLE_TEA_IMG,
                  'Jasmine Honey Iced Tea 500ml kemasan botol manis'
                )
              }
              disabled={analyzing}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              Uji Teh Madu
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Live Camera Viewfinder (First & Immediate on Screen) */}
          <div className="lg:col-span-6 space-y-3">
            <div className="relative min-h-[320px] sm:min-h-[380px] aspect-[4/3] w-full rounded-2xl border border-slate-200 bg-slate-950 overflow-hidden flex items-center justify-center">
              {cameraActive ? (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />

                  {/* Subtle Corner Reticle Guide */}
                  <div className="pointer-events-none absolute inset-6 sm:inset-8">
                    <span className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-white/80 rounded-tl-lg" />
                    <span className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-white/80 rounded-tr-lg" />
                    <span className="absolute bottom-14 left-0 w-6 h-6 border-b-2 border-l-2 border-white/80 rounded-bl-lg" />
                    <span className="absolute bottom-14 right-0 w-6 h-6 border-b-2 border-r-2 border-white/80 rounded-br-lg" />
                  </div>

                  {/* Top Camera Utility Bar */}
                  <div className="absolute top-3 inset-x-3 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={handleToggleFacingMode}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-black/55 backdrop-blur-sm text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <SwitchCamera className="w-4 h-4" />
                      Ganti Kamera
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-black/55 backdrop-blur-sm text-white text-xs font-medium cursor-pointer"
                    >
                      Jeda
                    </button>
                  </div>

                  {/* Bottom Thumb-Zone Camera Controls */}
                  <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-sm text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      Galeri
                    </button>
                    <button
                      type="button"
                      onClick={captureFromVideo}
                      className="min-h-[48px] px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold inline-flex items-center gap-2 shadow-lg active:scale-[0.97] transition-transform whitespace-nowrap cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      Ambil Foto &amp; Analisis
                    </button>
                  </div>
                </>
              ) : capturedPreview ? (
                <>
                  <img
                    src={capturedPreview}
                    alt="Pratinjau kemasan yang dipindai"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  {analyzing ? (
                    <div className="absolute inset-0 bg-slate-950/65 flex flex-col items-center justify-center text-white p-4 text-center">
                      <RefreshCw className="w-7 h-7 animate-spin mb-2" />
                      <p className="text-sm font-semibold">
                        Membaca label gizi &amp; menghitung Grade...
                      </p>
                    </div>
                  ) : (
                    <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/80 via-black/40 to-transparent flex items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => startCamera()}
                        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Camera className="w-4 h-4" />
                        Pindai Produk Lain
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-4 h-4" />
                        Unggah Lain
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="p-6 text-center space-y-3">
                  {cameraStarting ? (
                    <>
                      <RefreshCw className="w-8 h-8 text-emerald-400 animate-spin mx-auto" />
                      <p className="text-sm text-slate-200">Mengaktifkan kamera perangkat...</p>
                    </>
                  ) : (
                    <>
                      <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center mx-auto">
                        <Camera className="w-7 h-7 text-emerald-400" />
                      </div>
                      <p className="text-sm text-slate-200 max-w-xs mx-auto leading-relaxed">
                        {cameraError ||
                          'Kamera belum aktif. Tekan tombol di bawah untuk mulai memindai label gizi.'}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => startCamera()}
                          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap active:scale-[0.98] transition-transform cursor-pointer"
                        >
                          <Camera className="w-4 h-4" />
                          Buka Kamera
                        </button>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <Upload className="w-4 h-4" />
                          Unggah Foto Label
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="product-hint" className="block text-xs font-medium text-slate-600">
                Catatan Opsional (bila label buram atau terpotong)
              </label>
              <input
                id="product-hint"
                type="text"
                value={productHint}
                onChange={(e) => setProductHint(e.target.value)}
                placeholder="Contoh: Susu kotak rendah lemak 250 ml"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>
          </div>

          {/* AI Analysis Output */}
          <div className="lg:col-span-6">
            {analyzeError && (
              <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-sm text-red-900 flex items-start gap-3 mb-4">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
                <div>
                  <p className="font-semibold">Analisis belum berhasil</p>
                  <p className="text-xs mt-1 text-red-800">{analyzeError}</p>
                </div>
              </div>
            )}

            {actionMessage && (
              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-sm text-emerald-900 flex items-start justify-between gap-3 mb-4">
                <div className="flex items-start gap-2.5">
                  <Check className="w-5 h-5 shrink-0 mt-0.5 text-emerald-700" />
                  <span>{actionMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('dashboard')}
                  className="text-xs font-semibold text-emerald-800 underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Lihat Dashboard
                </button>
              </div>
            )}

            {scanResult ? (
              <div className="border border-slate-200 rounded-xl p-6 space-y-5 bg-slate-50/50">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-500">
                      {scanResult.brand} · {scanResult.category} · Sajian {scanResult.servingSize} ({scanResult.servingsPerPack} sajian/kemasan)
                    </p>
                    <h3 className="text-xl font-bold text-slate-900 mt-1">
                      {scanResult.productName}
                    </h3>
                  </div>
                  <GradeStamp grade={scanResult.grade} size="lg" />
                </div>

                {/* Plain Indonesian Summary */}
                <div className="p-4 rounded-lg bg-white border border-slate-200 space-y-2">
                  <p className="text-xs font-semibold text-slate-500">Ringkasan Mudah Dimengerti</p>
                  <p className="text-sm text-slate-800 leading-relaxed">{scanResult.plainSummary}</p>
                </div>

                {/* Nutrition Table Per Serving */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Energi', val: `${scanResult.nutrition.calories}`, unit: 'kkal' },
                    {
                      label: 'Gula',
                      val: `${scanResult.nutrition.sugarG}`,
                      unit: `g (${(scanResult.nutrition.sugarG / 4).toFixed(1)} sdt)`,
                      warn: scanResult.nutrition.sugarG >= 15,
                    },
                    {
                      label: 'Natrium',
                      val: `${scanResult.nutrition.sodiumMg}`,
                      unit: 'mg',
                      warn: scanResult.nutrition.sodiumMg >= 500,
                    },
                    {
                      label: 'Lemak Jenuh',
                      val: `${scanResult.nutrition.saturatedFatG}`,
                      unit: 'g',
                      warn: scanResult.nutrition.saturatedFatG >= 5,
                    },
                    { label: 'Protein', val: `${scanResult.nutrition.proteinG}`, unit: 'g' },
                    { label: 'Serat', val: `${scanResult.nutrition.fiberG}`, unit: 'g' },
                    { label: 'Lemak Total', val: `${scanResult.nutrition.totalFatG}`, unit: 'g' },
                    { label: 'Karbohidrat', val: `${scanResult.nutrition.carbsG}`, unit: 'g' },
                  ].map((m) => (
                    <div
                      key={m.label}
                      className={`p-3 rounded-lg border ${
                        m.warn ? 'border-amber-200 bg-amber-50/70' : 'border-slate-200 bg-white'
                      }`}
                    >
                      <p className="text-xs text-slate-500">{m.label}</p>
                      <p className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                        {m.val} <span className="text-xs font-normal text-slate-500">{m.unit}</span>
                      </p>
                    </div>
                  ))}
                </div>

                {/* Highlights & Alternative */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-600">Poin Penting Label</p>
                    <ul className="space-y-1.5">
                      {scanResult.highlights.map((h, i) => (
                        <li key={i} className="text-xs text-slate-700 flex items-start gap-2">
                          <span
                            className={`font-semibold shrink-0 ${
                              h.type === 'positive' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {h.type === 'positive' ? 'Baik:' : 'Perhatikan:'}
                          </span>
                          <span>{h.text}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-slate-600">Saran Pilihan Lebih Sehat</p>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {scanResult.healthierAlternativeSuggestion}
                    </p>
                  </div>
                </div>

                {/* Log to Consumption History & Save to Catalog */}
                <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">Jumlah Sajian</label>
                      <select
                        value={servingsToLog}
                        onChange={(e) => setServingsToLog(Number(e.target.value))}
                        className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800"
                      >
                        <option value={0.5}>0.5 sajian</option>
                        <option value={1}>1 sajian</option>
                        <option value={1.5}>1.5 sajian</option>
                        <option value={2}>2 sajian</option>
                        {scanResult.servingsPerPack > 1 && (
                          <option value={scanResult.servingsPerPack}>
                            1 kemasan penuh ({scanResult.servingsPerPack} sajian)
                          </option>
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">Waktu Makan</label>
                      <select
                        value={mealSlot}
                        onChange={(e) => setMealSlot(e.target.value as MealSlot)}
                        className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800"
                      >
                        {MEAL_SLOTS.map((slot) => (
                          <option key={slot} value={slot}>
                            {slot}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={savingAction}
                      onClick={handleLogScannedResult}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-4 h-4" />
                      Catat ke Riwayat Konsumsi
                    </button>
                    <button
                      type="button"
                      disabled={savingAction}
                      onClick={handleSaveScannedToCatalog}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      Simpan ke Database
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-full min-h-[260px] border border-dashed border-slate-200 rounded-xl p-8 flex flex-col items-center justify-center text-center space-y-3 bg-slate-50/40">
                <Sparkles className="w-8 h-8 text-emerald-600" />
                <h3 className="text-base font-semibold text-slate-800">
                  Hasil Analisis Nutrisi &amp; Food Grading
                </h3>
                <p className="text-sm text-slate-500 max-w-md">
                  Ambil foto label gizi, unggah gambar kemasan, atau klik salah satu tombol{' '}
                  <strong>Uji Foto</strong> di kanan atas untuk melihat ringkasan nutrisi dan apakah
                  produk merupakan Pilihan Lebih Sehat.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Searchable Packaged Product Catalog */}
      <section className="space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Cari Produk Makanan Kemasan
            </h2>
            <p className="text-sm text-slate-500">
              Menampilkan {filteredProducts.length} dari {products.length} produk tersinkronisasi.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative min-w-[260px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama produk atau merek..."
                className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg shrink-0">
              <button
                type="button"
                onClick={() => setGradeFilter('all')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  gradeFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Semua Grade
              </button>
              <button
                type="button"
                onClick={() => setGradeFilter('healthy')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  gradeFilter === 'healthy'
                    ? 'bg-white text-emerald-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pilihan Lebih Sehat (A–B)
              </button>
            </div>
          </div>
        </div>

        {/* Category Filter Bar */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar snap-x pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 snap-start active:scale-[0.97] cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-800">Produk tidak ditemukan</p>
            <p className="text-xs text-slate-500">
              Coba kata kunci lain, pindai kemasan baru dengan kamera, atau tambahkan di menu Database &amp; Sheet.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredProducts.map((product) => {
              const meta = GRADE_META[product.grade as FoodGrade];
              return (
                <article
                  key={product.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-slate-500 truncate">
                          {product.brand} · {product.category}
                        </p>
                        <h3 className="text-base font-bold text-slate-900 mt-0.5 leading-snug">
                          {product.name}
                        </h3>
                      </div>
                      <div
                        className={`w-9 h-9 rounded-lg ${meta.badgeClass} font-mono font-bold text-base flex items-center justify-center shrink-0`}
                        title={`Grade ${product.grade}: ${meta.label}`}
                      >
                        {product.grade}
                      </div>
                    </div>

                    <p className="text-xs font-medium text-slate-700">
                      <span className={meta.textClass}>{meta.label}</span>
                      <span aria-hidden="true" className="mx-1.5 text-slate-300">
                        ·
                      </span>
                      <span className="text-slate-500">
                        Sajian {product.servingSize} ({product.servingsPerPack}x/kemasan)
                      </span>
                    </p>

                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                      {product.summary}
                    </p>

                    <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-100 text-center">
                      <div>
                        <p className="text-[11px] text-slate-400">Kalori</p>
                        <p className="text-xs font-mono font-semibold tabular-nums text-slate-800">
                          {product.nutrition.calories}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-400">Gula</p>
                        <p className="text-xs font-mono font-semibold tabular-nums text-slate-800">
                          {product.nutrition.sugarG}g
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-400">Natrium</p>
                        <p className="text-xs font-mono font-semibold tabular-nums text-slate-800">
                          {product.nutrition.sodiumMg}mg
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-400">Serat</p>
                        <p className="text-xs font-mono font-semibold tabular-nums text-slate-800">
                          {product.nutrition.fiberG}g
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProduct(product);
                        setServingsToLog(1);
                      }}
                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-emerald-700 text-white text-xs font-semibold transition-all active:scale-[0.98] whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Catat Konsumsi
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Product Detail & Quick Log Bottom Sheet (Mobile) / Modal (Desktop) */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-2xl max-w-lg w-full p-5 sm:p-6 pb-safe space-y-5 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden" />
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500">
                  {selectedProduct.brand} · {selectedProduct.category}
                </p>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">{selectedProduct.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Tutup modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <GradeStamp grade={selectedProduct.grade} size="md" />

            <p className="text-sm text-slate-700 leading-relaxed">{selectedProduct.summary}</p>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Porsi ({selectedProduct.servingSize})
                </label>
                <select
                  value={servingsToLog}
                  onChange={(e) => setServingsToLog(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white"
                >
                  <option value={0.5}>0.5 sajian</option>
                  <option value={1}>1 sajian</option>
                  <option value={1.5}>1.5 sajian</option>
                  <option value={2}>2 sajian</option>
                  {selectedProduct.servingsPerPack > 1 && (
                    <option value={selectedProduct.servingsPerPack}>
                      1 kemasan penuh ({selectedProduct.servingsPerPack} sajian)
                    </option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Waktu Makan</label>
                <select
                  value={mealSlot}
                  onChange={(e) => setMealSlot(e.target.value as MealSlot)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white"
                >
                  {MEAL_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs font-mono tabular-nums text-slate-700">
              <span>
                Total: {Math.round(selectedProduct.nutrition.calories * servingsToLog)} kkal
              </span>
              <span>Gula: {(selectedProduct.nutrition.sugarG * servingsToLog).toFixed(1)}g</span>
              <span>
                Natrium: {Math.round(selectedProduct.nutrition.sodiumMg * servingsToLog)}mg
              </span>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingAction}
                onClick={handleLogCatalogProduct}
                className="w-full sm:w-auto min-h-[48px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-50"
              >
                Simpan ke Riwayat
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
