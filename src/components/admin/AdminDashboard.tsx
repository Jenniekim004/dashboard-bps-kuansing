'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  Layers,
  Lock,
  LogOut,
  Music,
  Palette,
  RefreshCw,
  Settings,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import type { DashboardBundle } from '@/types/dashboard';
import { VisualCanvasEditor } from './VisualCanvasEditor';
import { SlidesManager } from './SlidesManager';
import { AudioManager } from './AudioManager';
import { ThemeCustomizer } from './ThemeCustomizer';
import { SettingsAndSupabase } from './SettingsAndSupabase';

interface AdminDashboardProps {
  initialAuthenticated: boolean;
  initialUser?: string;
  initialBundle: DashboardBundle;
}

type AdminTab = 'visual' | 'slides' | 'audio' | 'theme' | 'settings';

export function AdminDashboard({
  initialAuthenticated,
  initialUser,
  initialBundle,
}: AdminDashboardProps) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [adminUser, setAdminUser] = useState(initialUser || 'Admin BPS Kuansing');
  const [bundle, setBundle] = useState<DashboardBundle>(initialBundle);
  const [activeTab, setActiveTab] = useState<AdminTab>('visual');
  const [refreshing, setRefreshing] = useState(false);

  // Login state
  const [loginMode, setLoginMode] = useState<'password' | 'firebase'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  // Toast state
  const [toast, setToast] = useState<{ msg: string; type: 'ok' | 'err' } | null>(null);

  const notify = (msg: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ msg, type });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 3600);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: loginMode, email, password }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Login gagal');
      setAuthenticated(true);
      setAdminUser(json.user || 'Admin BPS Kuansing');
      setPassword('');
      await reloadData();
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Login gagal');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setAuthenticated(false);
  };

  const reloadData = async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/dashboard', { cache: 'no-store' });
      if (res.ok) {
        const next = (await res.json()) as DashboardBundle;
        setBundle(next);
        notify('Data dashboard berhasil dimuat ulang.');
      }
    } finally {
      setRefreshing(false);
    }
  };

  /* ========== LOGIN SCREEN ========== */
  if (!authenticated) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-orange-50 via-amber-50 to-orange-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-orange-200/80 bg-white/95 p-8 shadow-2xl space-y-6">
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-orange-700 text-white shadow-lg">
              <Lock className="h-8 w-8" />
            </div>
            <div className="text-xs font-extrabold uppercase tracking-widest text-orange-600">
              BPS Kabupaten Kuantan Singingi
            </div>
            <h1 className="text-2xl font-black text-slate-900">Panel Admin TV Dashboard</h1>
            <p className="text-xs text-slate-500">
              Kelola slide, unggah video/foto/musik ke Firebase & Cloud Storage, dan ubah warna, ukuran & border layar TV
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setLoginMode('password')}
              className={`rounded-lg py-2 transition cursor-pointer ${
                loginMode === 'password' ? 'bg-white text-orange-700 shadow-sm' : 'text-slate-500'
              }`}
            >
              Password Admin
            </button>
            <button
              type="button"
              onClick={() => setLoginMode('firebase')}
              className={`rounded-lg py-2 transition cursor-pointer ${
                loginMode === 'firebase' ? 'bg-white text-orange-700 shadow-sm' : 'text-slate-500'
              }`}
            >
              Akun Firebase Auth
            </button>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            {loginMode === 'firebase' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Email Admin</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@bpskuansing.go.id"
                  className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none"
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {loginMode === 'firebase' ? 'Password Firebase' : 'Password Admin'}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password admin..."
                  className="w-full rounded-xl border border-slate-300 px-4 py-2.5 pr-11 text-sm focus:border-orange-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  title={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {loginError && (
              <div className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className="w-full rounded-xl bg-gradient-to-r from-orange-600 to-orange-500 py-3 text-sm font-bold text-white shadow-md transition hover:from-orange-700 hover:to-orange-600 disabled:opacity-60 cursor-pointer"
            >
              {loggingIn ? 'Memverifikasi...' : 'Masuk ke Panel Admin'}
            </button>
          </form>

          <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
            <span>Password bawaan: <code>bpskuansing2026</code></span>
            <a href="/" className="font-bold text-orange-600 hover:underline">
              ← Kembali ke TV
            </a>
          </div>
        </div>
      </div>
    );
  }

  /* ========== AUTHENTICATED ADMIN CMS ========== */
  const tabs: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'visual', label: '✨ Studio Visual (Klik Langsung)', icon: Sparkles },
    { id: 'slides', label: 'Slide & Konten', icon: Layers },
    { id: 'audio', label: 'Musik, Azan & Audio', icon: Music },
    { id: 'theme', label: 'Warna, Ukuran & Border', icon: Palette },
    { id: 'settings', label: 'Identitas & Firebase', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      {/* TOAST */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-white shadow-xl ${
            toast.type === 'err' ? 'bg-red-600' : 'bg-slate-900'
          }`}
        >
          {toast.type === 'err' ? (
            <AlertCircle className="h-4 w-4 text-red-200" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* TOP BAR */}
      <header className="sticky top-0 z-30 border-b border-orange-200/80 bg-gradient-to-r from-orange-600 via-orange-500 to-amber-600 text-white shadow-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 overflow-hidden rounded-xl bg-white p-1 shadow">
              <img
                src={bundle.identity.logoUrl || '/assets/images/logo-bps.png'}
                alt="BPS"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-orange-100">
                Admin CMS · Smart TV Dashboard
              </div>
              <h1 className="text-base font-black leading-tight">
                BPS Kabupaten Kuantan Singingi
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                bundle.storageMode === 'firebase'
                  ? 'bg-emerald-950/50 text-emerald-100 border border-emerald-300/50'
                  : bundle.storageMode === 'supabase'
                  ? 'bg-sky-950/40 text-sky-100 border border-sky-300/40'
                  : 'bg-amber-950/40 text-amber-100 border border-amber-300/40'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              {bundle.storageMode === 'firebase'
                ? '🔥 Firebase Connected'
                : bundle.storageMode === 'supabase'
                ? 'Supabase Active (Siap Migrasi Firebase)'
                : 'Mode Lokal'}
            </span>

            <button
              type="button"
              onClick={reloadData}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold hover:bg-white/25 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Segarkan
            </button>

            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-extrabold text-orange-700 shadow-sm hover:bg-orange-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Buka Layar TV
            </a>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-xl bg-black/20 px-3 py-1.5 text-xs font-bold hover:bg-black/35 cursor-pointer"
              title={`Keluar (${adminUser})`}
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </button>
          </div>
        </div>

        {/* NAVIGATION TABS */}
        <div className="bg-white/95 text-slate-700 border-t border-orange-200/60">
          <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-2">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-orange-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-orange-50 hover:text-orange-700'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="mx-auto max-w-7xl px-4 py-6">
        {(bundle.firebaseError || bundle.supabaseError) && (
          <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900 shadow-xs">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <div className="font-bold">Info Koneksi Database:</div>
              {bundle.firebaseError && <div className="mt-0.5 font-normal">{bundle.firebaseError}</div>}
              {bundle.supabaseError && <div className="mt-0.5 font-normal">{bundle.supabaseError}</div>}
            </div>
          </div>
        )}
        {activeTab === 'visual' && (
          <VisualCanvasEditor bundle={bundle} onBundleChange={setBundle} onNotify={notify} />
        )}
        {activeTab === 'slides' && (
          <SlidesManager bundle={bundle} onBundleChange={setBundle} onNotify={notify} />
        )}
        {activeTab === 'audio' && (
          <AudioManager bundle={bundle} onBundleChange={setBundle} onNotify={notify} />
        )}
        {activeTab === 'theme' && (
          <ThemeCustomizer bundle={bundle} onBundleChange={setBundle} onNotify={notify} />
        )}
        {activeTab === 'settings' && (
          <SettingsAndSupabase bundle={bundle} onBundleChange={setBundle} onNotify={notify} />
        )}
      </main>
    </div>
  );
}
