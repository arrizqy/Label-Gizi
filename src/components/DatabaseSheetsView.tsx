import React, { useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  RefreshCw,
  Upload,
  Download,
  Plus,
  Trash2,
  Check,
  AlertCircle,
  ExternalLink,
  LogOut,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  GRADE_META,
  ProductCategory,
  ProductItem,
  SheetConnectionConfig,
} from '../types/nutrition';
import {
  createTemplateSpreadsheet,
  extractSpreadsheetId,
  getSpreadsheetMetadata,
  parseCsvToProducts,
  productsToCsv,
  pullProductsFromSheet,
  pushProductsToSheet,
  SpreadsheetMetadata,
} from '../services/sheetsService';

interface DatabaseSheetsViewProps {
  products: ProductItem[];
  sheetConfig: SheetConnectionConfig;
  googleUser: User | null;
  googleAccessToken: string | null;
  onGoogleSignIn: () => Promise<void>;
  onGoogleLogout: () => Promise<void>;
  onSyncProducts: (
    products: ProductItem[],
    mode: 'replace' | 'merge',
    sheetConfig?: Partial<SheetConnectionConfig>
  ) => Promise<void>;
  onSaveProduct: (product: Partial<ProductItem>) => Promise<ProductItem>;
  onDeleteProduct: (id: string) => Promise<void>;
  onUpdateSheetConfig: (config: SheetConnectionConfig) => Promise<void>;
}

const CATEGORIES: ProductCategory[] = [
  'Minuman',
  'Sereal & Camilan',
  'Susu & Yogurt',
  'Mi & Makanan Instan',
  'Bumbu & Saus',
];

export const DatabaseSheetsView: React.FC<DatabaseSheetsViewProps> = ({
  products,
  sheetConfig,
  googleUser,
  googleAccessToken,
  onGoogleSignIn,
  onGoogleLogout,
  onSyncProducts,
  onSaveProduct,
  onDeleteProduct,
  onUpdateSheetConfig,
}) => {
  const [sheetUrlInput, setSheetUrlInput] = useState(sheetConfig.spreadsheetId || '');
  const [publicCsvInput, setPublicCsvInput] = useState(sheetConfig.publicCsvUrl || '');
  const [metadata, setMetadata] = useState<SpreadsheetMetadata | null>(null);
  const [selectedTab, setSelectedTab] = useState(sheetConfig.sheetTitle || '');
  const [syncMode, setSyncMode] = useState<'merge' | 'replace'>('merge');

  const [loadingSheets, setLoadingSheets] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Explicit Confirmation Dialog for mutating Google Sheets (mandatory per workspace-integration)
  const [confirmPushOpen, setConfirmPushOpen] = useState(false);

  // Manual product creation form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newProdName, setNewProdName] = useState('');
  const [newProdBrand, setNewProdBrand] = useState('');
  const [newProdCat, setNewProdCat] = useState<ProductCategory>('Sereal & Camilan');
  const [newProdServing, setNewProdServing] = useState('30 g');
  const [newProdWeight, setNewProdWeight] = useState(30);
  const [newProdPerPack, setNewProdPerPack] = useState(1);
  const [newProdCal, setNewProdCal] = useState(120);
  const [newProdSugar, setNewProdSugar] = useState(4);
  const [newProdSodium, setNewProdSodium] = useState(80);
  const [newProdSatFat, setNewProdSatFat] = useState(1);
  const [newProdFiber, setNewProdFiber] = useState(2);
  const [newProdProtein, setNewProdProtein] = useState(3);

  // Auto-sync polling when enabled & connected
  useEffect(() => {
    if (!sheetConfig.autoSyncSeconds || sheetConfig.autoSyncSeconds <= 0) return;

    const timer = setInterval(async () => {
      try {
        if (
          sheetConfig.mode === 'google-oauth' &&
          googleAccessToken &&
          sheetConfig.spreadsheetId &&
          sheetConfig.sheetTitle
        ) {
          const pulled = await pullProductsFromSheet(
            sheetConfig.spreadsheetId,
            sheetConfig.sheetTitle,
            googleAccessToken
          );
          if (pulled.length > 0) {
            await onSyncProducts(pulled, 'merge', {
              ...sheetConfig,
              lastSyncedAt: new Date().toISOString(),
            });
          }
        } else if (sheetConfig.mode === 'public-csv' && sheetConfig.publicCsvUrl) {
          const res = await fetch('/api/sheets/fetch-public-csv', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: sheetConfig.publicCsvUrl }),
          });
          if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
            const { csvText } = await res.json();
            const parsed = parseCsvToProducts(csvText);
            if (parsed.length > 0) {
              await onSyncProducts(parsed, 'merge', {
                ...sheetConfig,
                lastSyncedAt: new Date().toISOString(),
              });
            }
          }
        }
      } catch {
        // Silent background poll retry on next tick
      }
    }, sheetConfig.autoSyncSeconds * 1000);

    return () => clearInterval(timer);
  }, [sheetConfig, googleAccessToken, onSyncProducts]);

  const handleLoadSpreadsheetTabs = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    const id = extractSpreadsheetId(sheetUrlInput);
    if (!id) {
      setErrorMessage('Masukkan URL atau ID Google Spreadsheet yang valid.');
      return;
    }
    if (!googleAccessToken) {
      setErrorMessage('Silakan masuk dengan Google terlebih dahulu untuk mengakses Google Sheets.');
      return;
    }

    setLoadingSheets(true);
    try {
      const meta = await getSpreadsheetMetadata(id, googleAccessToken);
      setMetadata(meta);
      const firstSheet = meta.sheets[0]?.title || '';
      setSelectedTab(firstSheet);
      setStatusMessage(
        `Spreadsheet "${meta.title}" ditemukan (${meta.sheets.length} tab). Pilih tab lalu klik Tarik Data.`
      );
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal memuat metadata spreadsheet.');
    } finally {
      setLoadingSheets(false);
    }
  };

  const handleCreateNewSheet = async () => {
    if (!googleAccessToken) {
      setErrorMessage('Silakan masuk dengan Google terlebih dahulu.');
      return;
    }
    setLoadingSheets(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const created = await createTemplateSpreadsheet(googleAccessToken, products);
      setSheetUrlInput(created.spreadsheetId);
      setMetadata({
        spreadsheetId: created.spreadsheetId,
        title: created.title,
        sheets: [{ sheetId: 0, title: created.sheetTitle }],
      });
      setSelectedTab(created.sheetTitle);
      await onUpdateSheetConfig({
        spreadsheetId: created.spreadsheetId,
        spreadsheetTitle: created.title,
        sheetTitle: created.sheetTitle,
        autoSyncSeconds: sheetConfig.autoSyncSeconds || 30,
        lastSyncedAt: new Date().toISOString(),
        mode: 'google-oauth',
      });
      setStatusMessage(
        `Spreadsheet "${created.title}" berhasil dibuat dan diisi ${products.length} produk!`
      );
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal membuat spreadsheet.');
    } finally {
      setLoadingSheets(false);
    }
  };

  const handlePullFromGoogleSheet = async () => {
    const id = metadata?.spreadsheetId || extractSpreadsheetId(sheetUrlInput) || sheetConfig.spreadsheetId;
    const tab = selectedTab || sheetConfig.sheetTitle;
    if (!id || !tab || !googleAccessToken) {
      setErrorMessage('Pilih spreadsheet dan nama tab terlebih dahulu.');
      return;
    }
    setLoadingSheets(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const pulled = await pullProductsFromSheet(id, tab, googleAccessToken);
      if (pulled.length === 0) {
        throw new Error('Tidak ada baris produk yang terbaca di tab tersebut.');
      }
      await onSyncProducts(pulled, syncMode, {
        spreadsheetId: id,
        spreadsheetTitle: metadata?.title || sheetConfig.spreadsheetTitle || 'Google Spreadsheet',
        sheetTitle: tab,
        autoSyncSeconds: sheetConfig.autoSyncSeconds,
        lastSyncedAt: new Date().toISOString(),
        mode: 'google-oauth',
      });
      setStatusMessage(
        `${pulled.length} produk berhasil ditarik dari tab "${tab}" dan disinkronkan real-time ke Dashboard.`
      );
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menarik data dari Google Sheets.');
    } finally {
      setLoadingSheets(false);
    }
  };

  const executeConfirmedPushToGoogleSheet = async () => {
    setConfirmPushOpen(false);
    const id = metadata?.spreadsheetId || extractSpreadsheetId(sheetUrlInput) || sheetConfig.spreadsheetId;
    const tab = selectedTab || sheetConfig.sheetTitle;
    if (!id || !tab || !googleAccessToken) return;

    setLoadingSheets(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await pushProductsToSheet(id, tab, products, googleAccessToken);
      await onUpdateSheetConfig({
        spreadsheetId: id,
        spreadsheetTitle: metadata?.title || sheetConfig.spreadsheetTitle || 'Google Spreadsheet',
        sheetTitle: tab,
        autoSyncSeconds: sheetConfig.autoSyncSeconds,
        lastSyncedAt: new Date().toISOString(),
        mode: 'google-oauth',
      });
      setStatusMessage(
        `${products.length} produk berhasil diperbarui ke Google Sheets (${tab}).`
      );
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal memperbarui Google Sheets.');
    } finally {
      setLoadingSheets(false);
    }
  };

  const handleSyncPublicCsv = async () => {
    if (!publicCsvInput.trim()) {
      setErrorMessage('Masukkan URL Google Sheets publik terlebih dahulu.');
      return;
    }
    setLoadingSheets(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/sheets/fetch-public-csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: publicCsvInput.trim() }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(
          'Endpoint proxy CSV publik tidak tersedia di host statis ini. Gunakan fitur Impor File CSV atau masuk dengan Google Sheets.'
        );
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal membaca spreadsheet publik.');
      const parsed = parseCsvToProducts(data.csvText);
      if (parsed.length === 0) {
        throw new Error('Tidak ditemukan kolom/baris produk yang valid di CSV.');
      }
      await onSyncProducts(parsed, syncMode, {
        publicCsvUrl: publicCsvInput.trim(),
        spreadsheetTitle: 'Google Sheets Publik (CSV)',
        autoSyncSeconds: sheetConfig.autoSyncSeconds,
        lastSyncedAt: new Date().toISOString(),
        mode: 'public-csv',
      });
      setStatusMessage(
        `${parsed.length} produk berhasil disinkronkan dari Spreadsheet Publik.`
      );
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal sinkronisasi CSV publik.');
    } finally {
      setLoadingSheets(false);
    }
  };

  const handleUploadCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const text = String(reader.result || '');
        const parsed = parseCsvToProducts(text);
        if (parsed.length === 0) {
          setErrorMessage('File CSV kosong atau format kolom tidak sesuai template.');
          return;
        }
        await onSyncProducts(parsed, syncMode);
        setStatusMessage(`${parsed.length} produk dari "${file.name}" berhasil disinkronkan.`);
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : 'Gagal mengimpor file CSV.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadCsvTemplate = () => {
    const csv = productsToCsv(products);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'database_produk_labelcerdas.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleAddManualProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProdName.trim()) return;
    await onSaveProduct({
      name: newProdName.trim(),
      brand: newProdBrand.trim() || 'Umum',
      category: newProdCat,
      servingSize: newProdServing.trim() || '100 g',
      servingWeightG: newProdWeight,
      servingsPerPack: newProdPerPack,
      nutrition: {
        calories: newProdCal,
        sugarG: newProdSugar,
        sodiumMg: newProdSodium,
        saturatedFatG: newProdSatFat,
        totalFatG: newProdSatFat * 2,
        proteinG: newProdProtein,
        fiberG: newProdFiber,
        carbsG: 20,
      },
      source: 'manual',
    });
    setNewProdName('');
    setNewProdBrand('');
    setShowAddForm(false);
    setStatusMessage('Produk baru ditambahkan dan disinkronkan ke seluruh aplikasi.');
  };

  const activeSpreadsheetId =
    metadata?.spreadsheetId || extractSpreadsheetId(sheetUrlInput) || sheetConfig.spreadsheetId;
  const activeTabName = selectedTab || sheetConfig.sheetTitle;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-emerald-700">
            Integrasi Spreadsheet · Google Sheets &amp; CSV Real-Time
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Database Produk &amp; Sinkronisasi Spreadsheet
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Hubungkan database produk kemasan dengan Google Sheets agar tim atau keluarga Anda dapat
            memperbarui daftar produk langsung dari spreadsheet dan menyinkronkannya ke Dashboard.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadCsvTemplate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Unduh CSV Template
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Produk
          </button>
        </div>
      </div>

      {/* Feedback Alerts */}
      {statusMessage && (
        <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-sm text-emerald-900 flex items-center gap-2.5">
          <Check className="w-5 h-5 text-emerald-700 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-sm text-red-900 flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Spreadsheet Integration Cards */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Google Sheets OAuth Connection */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-start gap-3">
              <FileSpreadsheet className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Koneksi Langsung Google Sheets
                </h2>
                <p className="text-xs text-slate-500">
                  Buat template baru atau sambungkan spreadsheet yang sudah Anda miliki untuk baca
                  &amp; perbarui dua arah.
                </p>
              </div>
            </div>

            {googleUser && googleAccessToken ? (
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-medium text-slate-700 truncate max-w-[160px]">
                  {googleUser.email || googleUser.displayName}
                </span>
                <button
                  type="button"
                  onClick={onGoogleLogout}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Keluar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onGoogleSignIn}
                className="gsi-material-button shrink-0"
              >
                <div className="gsi-material-button-state" />
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      style={{ display: 'block' }}
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">Sign in with Google</span>
                </div>
              </button>
            )}
          </div>

          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={sheetUrlInput}
                onChange={(e) => setSheetUrlInput(e.target.value)}
                placeholder="Tempel URL Google Sheets atau Spreadsheet ID..."
                className="flex-1 px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400"
              />
              <button
                type="button"
                disabled={loadingSheets || !googleAccessToken}
                onClick={handleLoadSpreadsheetTabs}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                Muat Daftar Tab
              </button>
              <button
                type="button"
                disabled={loadingSheets || !googleAccessToken}
                onClick={handleCreateNewSheet}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                Buat Sheet Baru
              </button>
            </div>

            {(metadata || sheetConfig.sheetTitle) && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs text-slate-500">Spreadsheet Terpilih</p>
                    <p className="text-sm font-bold text-slate-900">
                      {metadata?.title || sheetConfig.spreadsheetTitle || activeSpreadsheetId}
                    </p>
                  </div>
                  {activeSpreadsheetId && (
                    <a
                      href={`https://docs.google.com/spreadsheets/d/${activeSpreadsheetId}/edit`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      Buka di Google Sheets
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Pilih Tab Sheet</label>
                    <select
                      value={activeTabName}
                      onChange={(e) => setSelectedTab(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium"
                    >
                      {metadata?.sheets?.length ? (
                        metadata.sheets.map((s) => (
                          <option key={s.sheetId} value={s.title}>
                            {s.title}
                          </option>
                        ))
                      ) : (
                        <option value={activeTabName}>{activeTabName}</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Mode Sinkronisasi</label>
                    <select
                      value={syncMode}
                      onChange={(e) => setSyncMode(e.target.value as 'merge' | 'replace')}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium"
                    >
                      <option value="merge">Gabungkan (Merge by ID)</option>
                      <option value="replace">Ganti Semua dari Sheet</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Auto-Sync Real-Time</label>
                    <select
                      value={sheetConfig.autoSyncSeconds}
                      onChange={(e) =>
                        onUpdateSheetConfig({
                          ...sheetConfig,
                          autoSyncSeconds: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium"
                    >
                      <option value={0}>Manual saja</option>
                      <option value={15}>Otomatis tiap 15 detik</option>
                      <option value={30}>Otomatis tiap 30 detik</option>
                      <option value={60}>Otomatis tiap 1 menit</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={loadingSheets || !googleAccessToken || !activeTabName}
                    onClick={handlePullFromGoogleSheet}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingSheets ? 'animate-spin' : ''}`} />
                    Tarik Data dari Sheet
                  </button>
                  <button
                    type="button"
                    disabled={loadingSheets || !googleAccessToken || !activeTabName}
                    onClick={() => setConfirmPushOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Perbarui ke Google Sheet
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Public CSV URL & File Import */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Alternatif Cepat: Link Sheet Publik / File CSV
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Sinkronkan spreadsheet Google Sheets yang dibagikan publik atau unggah file CSV lokal.
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">
              URL Google Sheets Publik (Anyone with link can view)
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={publicCsvInput}
                onChange={(e) => setPublicCsvInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-xs"
              />
              <button
                type="button"
                disabled={loadingSheets}
                onClick={handleSyncPublicCsv}
                className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                Sinkronkan
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-800">Impor dari File CSV Lokal</p>
              <p className="text-[11px] text-slate-500">
                Gunakan kolom template CSV untuk update massal.
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer whitespace-nowrap shrink-0">
              <Upload className="w-3.5 h-3.5" />
              Pilih File CSV
              <input type="file" accept=".csv,text/csv" onChange={handleUploadCsvFile} className="hidden" />
            </label>
          </div>
        </div>
      </section>

      {/* Inline Add Product Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddManualProduct}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Tambah Produk Kemasan Baru</h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs text-slate-600 mb-1">Nama Produk *</label>
              <input
                required
                type="text"
                value={newProdName}
                onChange={(e) => setNewProdName(e.target.value)}
                placeholder="Contoh: Biskuit Oat Madu"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Merek</label>
              <input
                type="text"
                value={newProdBrand}
                onChange={(e) => setNewProdBrand(e.target.value)}
                placeholder="Contoh: SehatFood"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Kategori</label>
              <select
                value={newProdCat}
                onChange={(e) => setNewProdCat(e.target.value as ProductCategory)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Takaran Saji (teks)</label>
              <input
                type="text"
                value={newProdServing}
                onChange={(e) => setNewProdServing(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Bobot Sajian (g/ml)</label>
              <input
                type="number"
                min={1}
                value={newProdWeight}
                onChange={(e) => setNewProdWeight(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Sajian / Kemasan</label>
              <input
                type="number"
                min={1}
                value={newProdPerPack}
                onChange={(e) => setNewProdPerPack(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Kalori (kkal)</label>
              <input
                type="number"
                min={0}
                value={newProdCal}
                onChange={(e) => setNewProdCal(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Gula (g)</label>
              <input
                type="number"
                min={0}
                step="0.1"
                value={newProdSugar}
                onChange={(e) => setNewProdSugar(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Natrium (mg)</label>
              <input
                type="number"
                min={0}
                value={newProdSodium}
                onChange={(e) => setNewProdSodium(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Lemak Jenuh (g)</label>
              <input
                type="number"
                min={0}
                step="0.1"
                value={newProdSatFat}
                onChange={(e) => setNewProdSatFat(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Serat (g)</label>
              <input
                type="number"
                min={0}
                step="0.1"
                value={newProdFiber}
                onChange={(e) => setNewProdFiber(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Protein (g)</label>
              <input
                type="number"
                min={0}
                step="0.1"
                value={newProdProtein}
                onChange={(e) => setNewProdProtein(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
            >
              Simpan &amp; Hitung Grade Otomatis
            </button>
          </div>
        </form>
      )}

      {/* High-Density Product Table */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            Tabel Master Produk Kemasan ({products.length} item)
          </h2>
          <span className="text-xs text-slate-500">
            Grade dihitung otomatis per 100 g / 100 ml
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-3 px-4 font-semibold">Produk</th>
                <th className="py-3 px-3 font-semibold">Kategori</th>
                <th className="py-3 px-3 font-semibold">Sajian</th>
                <th className="py-3 px-3 font-semibold text-right">Kalori</th>
                <th className="py-3 px-3 font-semibold text-right">Gula</th>
                <th className="py-3 px-3 font-semibold text-right">Natrium</th>
                <th className="py-3 px-3 font-semibold text-right">Serat</th>
                <th className="py-3 px-3 font-semibold text-center">Grade</th>
                <th className="py-3 px-4 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900">{p.name}</p>
                    <p className="text-[11px] text-slate-500">{p.brand}</p>
                  </td>
                  <td className="py-3 px-3 text-slate-600 whitespace-nowrap">{p.category}</td>
                  <td className="py-3 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {p.servingSize} ({p.servingsPerPack}x)
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-right text-slate-900">
                    {p.nutrition.calories}
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-right text-slate-900">
                    {p.nutrition.sugarG}g
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-right text-slate-900">
                    {p.nutrition.sodiumMg}mg
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-right text-slate-900">
                    {p.nutrition.fiberG}g
                  </td>
                  <td className="py-3 px-3 text-center">
                    <span
                      className={`inline-block w-7 h-7 leading-7 rounded font-mono font-bold ${GRADE_META[p.grade].badgeClass}`}
                    >
                      {p.grade}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteProduct(p.id)}
                      className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      aria-label={`Hapus ${p.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Mandatory Confirmation Dialog Before Mutating Google Sheets */}
      {confirmPushOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-2xl max-w-md w-full p-6 pb-safe space-y-4 shadow-xl">
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden" />
            <h3 className="text-lg font-bold text-slate-900">
              Konfirmasi Pembaruan Google Sheets
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Anda akan memperbarui isi tab{' '}
              <strong className="text-slate-900">{activeTabName}</strong> pada spreadsheet{' '}
              <strong className="text-slate-900">
                {metadata?.title || sheetConfig.spreadsheetTitle || activeSpreadsheetId}
              </strong>{' '}
              dengan <strong className="font-mono tabular-nums">{products.length} baris produk</strong>{' '}
              saat ini. Data sebelumnya di rentang A1:R500 pada tab tersebut akan digantikan.
            </p>
            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmPushOpen(false)}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={executeConfirmedPushToGoogleSheet}
                className="w-full sm:w-auto min-h-[48px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                Konfirmasi Perbarui Sheet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
