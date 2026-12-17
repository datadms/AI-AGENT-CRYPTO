import React, { useState } from 'react';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';

interface AdminLoginGateProps {
  targetMenuLabel: string;
  needsSetup: boolean;
  onAuthSuccess: (token: string, username: string) => void;
  onBackToFloor: () => void;
}

export const AdminLoginGate: React.FC<AdminLoginGateProps> = ({
  targetMenuLabel,
  needsSetup,
  onAuthSuccess,
  onBackToFloor,
}) => {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (needsSetup && password !== confirmPassword) {
      setErrorMsg('Konfirmasi password tidak cocok.');
      return;
    }

    setIsSubmitting(true);
    try {
      const endpoint = needsSetup ? '/api/auth/setup' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        username?: string;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.token) {
        setErrorMsg(data.error || 'Autentikasi gagal. Periksa kembali kredensial Anda.');
        return;
      }

      setPassword('');
      setConfirmPassword('');
      onAuthSuccess(data.token, data.username || username.trim());
    } catch {
      setErrorMsg('Gagal menghubungi server autentikasi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto my-8 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
      <div className="flex items-start gap-3 pb-4 border-b border-slate-100">
        <div className="w-10 h-10 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
          {needsSetup ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
        </div>
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            {needsSetup ? 'Aktivasi Akses Admin' : 'Login Akses Admin'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {needsSetup
              ? `Atur kredensial admin pertama kali untuk membuka menu ${targetMenuLabel}.`
              : `Menu ${targetMenuLabel} memerlukan autentikasi admin. Hanya Trading Floor yang terbuka untuk publik.`}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="auth-username" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Username
          </label>
          <input
            id="auth-username"
            type="text"
            required
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="admin"
            className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 focus:bg-white"
          />
        </div>

        <div>
          <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Password
          </label>
          <input
            id="auth-password"
            type="password"
            required
            autoComplete={needsSetup ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Masukkan password admin"
            className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 focus:bg-white"
          />
        </div>

        {needsSetup && (
          <div>
            <label
              htmlFor="auth-confirm-password"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Konfirmasi Password
            </label>
            <input
              id="auth-confirm-password"
              type="password"
              required
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Ulangi password admin"
              className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 focus:bg-white"
            />
          </div>
        )}

        {errorMsg && (
          <div className="px-3.5 py-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
            {errorMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors"
        >
          {isSubmitting
            ? 'Memverifikasi...'
            : needsSetup
            ? 'Simpan & Masuk'
            : 'Masuk ke Workspace'}
        </button>
      </form>

      <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
        <button
          type="button"
          onClick={onBackToFloor}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Kembali ke Trading Floor
        </button>
        <span className="text-[11px] text-slate-400">
          {needsSetup ? 'Tersimpan terenkripsi di server' : 'Sesi aman berbasis token'}
        </span>
      </div>
    </div>
  );
};
