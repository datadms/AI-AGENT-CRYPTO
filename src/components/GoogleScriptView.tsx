import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, Link2, Terminal } from 'lucide-react';
import { generateGoogleAppsScriptCode } from '../data/pillarsConfig';
import { SheetsConfig } from '../types/trading';

interface GoogleScriptViewProps {
  sheetsConfig: SheetsConfig;
  onSaveConfig: (next: SheetsConfig) => void;
  onTestConnection: (url: string) => Promise<{ ok: boolean; message: string; spreadsheetName?: string }>;
}

export const GoogleScriptView: React.FC<GoogleScriptViewProps> = ({
  sheetsConfig,
  onSaveConfig,
  onTestConnection,
}) => {
  const [urlInput, setUrlInput] = useState(sheetsConfig.webAppUrl);
  const [autoSync, setAutoSync] = useState(sheetsConfig.autoSync);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const scriptCode = useMemo(() => generateGoogleAppsScriptCode(), []);

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(scriptCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownloadCode = () => {
    const blob = new Blob([scriptCode], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Code.gs';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) {
      onSaveConfig({
        ...sheetsConfig,
        webAppUrl: '',
        autoSync,
        connectionStatus: 'unconfigured',
      });
      setTestResult({ ok: true, message: 'URL dihapus. Aplikasi kembali ke mode mirror lokal.' });
      return;
    }

    setTesting(true);
    setTestResult(null);
    try {
      const res = await onTestConnection(trimmed);
      setTestResult({ ok: res.ok, message: res.message });
      if (res.ok) {
        onSaveConfig({
          webAppUrl: trimmed,
          spreadsheetName: res.spreadsheetName || 'Google Sheets',
          autoSync,
          lastSyncedAt: new Date().toISOString(),
          connectionStatus: 'connected',
        });
      } else {
        onSaveConfig({
          ...sheetsConfig,
          webAppUrl: trimmed,
          autoSync,
          connectionStatus: 'error',
          lastError: res.message,
        });
      }
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Connector Card */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Koneksi Database Google Spreadsheet (Apps Script Web App)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Hubungkan aplikasi ini langsung ke Google Sheets Anda menggunakan URL Deployment Web App dari Google Apps Script.
            </p>
          </div>
          <span
            className={`text-xs font-semibold ${
              sheetsConfig.connectionStatus === 'connected'
                ? 'text-emerald-700'
                : sheetsConfig.connectionStatus === 'error'
                ? 'text-red-700'
                : 'text-slate-500'
            }`}
          >
            {sheetsConfig.connectionStatus === 'connected'
              ? `Terhubung: ${sheetsConfig.spreadsheetName}`
              : sheetsConfig.connectionStatus === 'error'
              ? 'Koneksi Gagal'
              : 'Belum Terhubung'}
          </span>
        </div>

        <form onSubmit={handleConnect} className="space-y-4">
          <div>
            <label htmlFor="gas-url" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Google Apps Script Web App URL
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="gas-url"
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                  className="w-full pl-9 pr-3 py-2 text-sm font-mono text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>
              <button
                type="submit"
                disabled={testing}
                className="px-5 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                {testing ? 'Menguji Koneksi...' : 'Test & Hubungkan'}
              </button>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={autoSync}
              onChange={(e) => {
                setAutoSync(e.target.checked);
                onSaveConfig({ ...sheetsConfig, autoSync: e.target.checked });
              }}
              className="rounded border-slate-300 accent-slate-900"
            />
            Otomatis simpan ke Google Spreadsheet setiap kali selesai menjalankan Analisis AI 12-Pilar
          </label>
        </form>

        {testResult && (
          <div
            className={`px-4 py-3 text-xs font-medium rounded-lg border ${
              testResult.ok
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-red-50 text-red-800 border-red-200'
            }`}
          >
            {testResult.message}
          </div>
        )}
      </section>

      {/* Setup Steps */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="text-base font-bold text-slate-900 mb-3">
          Panduan Setup Database Spreadsheet &amp; Google Script (5 Langkah)
        </h3>
        <ol className="grid grid-cols-1 md:grid-cols-5 gap-4 text-xs text-slate-700">
          <li className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="font-mono font-bold text-slate-900 mb-1">01. Buat Sheet</div>
            Buka Google Drive dan buat Spreadsheet baru bernama <strong>BIS Trading Database</strong>.
          </li>
          <li className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="font-mono font-bold text-slate-900 mb-1">02. Apps Script</div>
            Klik menu <strong>Extensions &gt; Apps Script</strong> di Google Sheet Anda.
          </li>
          <li className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="font-mono font-bold text-slate-900 mb-1">03. Tempel Code.gs</div>
            Salin kode di bawah, tempel menggantikan isi file, lalu tekan <strong>Save</strong> dan jalankan <code>setupSheets()</code> sekali.
          </li>
          <li className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="font-mono font-bold text-slate-900 mb-1">04. Deploy Web App</div>
            Klik <strong>Deploy &gt; New deployment</strong>, pilih <strong>Web app</strong>, Execute as: <em>Me</em>, Access: <em>Anyone</em>.
          </li>
          <li className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="font-mono font-bold text-slate-900 mb-1">05. Hubungkan</div>
            Salin URL Web App <code>/exec</code> yang muncul, tempel pada kolom di atas, lalu klik <strong>Test &amp; Hubungkan</strong>.
          </li>
        </ol>
      </section>

      {/* Code.gs Viewer */}
      <section className="bg-slate-900 text-slate-100 rounded-xl overflow-hidden border border-slate-800">
        <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-mono text-slate-300">
            <Terminal className="w-4 h-4 text-slate-400" />
            <span>Code.gs — Google Apps Script (doGet / doPost / setupSheets)</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadCode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 border border-slate-700 rounded-lg hover:bg-slate-700 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Code.gs
            </button>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white rounded-lg hover:bg-slate-100 transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Kode Disalin' : 'Salin Kode Code.gs'}
            </button>
          </div>
        </div>
        <pre className="p-5 overflow-x-auto text-xs font-mono leading-relaxed text-slate-200 max-h-[540px]">
          <code>{scriptCode}</code>
        </pre>
      </section>
    </div>
  );
};
