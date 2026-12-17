import React from 'react';
import { Lock, LogOut } from 'lucide-react';

export type WorkspaceTab =
  | 'floor'
  | 'desk'
  | 'simulation'
  | 'gateways'
  | 'watchlist'
  | 'portfolio'
  | 'database'
  | 'script';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onTriggerAnalyze: () => void;
  isAnalyzing: boolean;
  isAuthenticated: boolean;
  authUsername: string | null;
  onLogout: () => void;
}

export const NAV_ITEMS: { id: WorkspaceTab; label: string; isPublic?: boolean }[] = [
  { id: 'floor', label: 'Trading Floor', isPublic: true },
  { id: 'desk', label: 'Meja Analisis' },
  { id: 'simulation', label: 'Simulasi Trading' },
  { id: 'gateways', label: 'API Gateways' },
  { id: 'watchlist', label: 'Watchlist Live' },
  { id: 'portfolio', label: 'Portfolio BIS' },
  { id: 'database', label: 'Spreadsheet & GS' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  onTriggerAnalyze,
  isAnalyzing,
  isAuthenticated,
  authUsername,
  onLogout,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand Title (single text element) */}
        <button
          type="button"
          onClick={() => onSelectTab('floor')}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900"
        >
          ALTEN AI
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Navigasi utama"
          className="hidden md:flex items-center gap-4 lg:gap-5 xl:gap-6 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const isActive =
              activeTab === item.id || (item.id === 'database' && activeTab === 'script');
            const isLocked = !item.isPublic && !isAuthenticated;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`inline-flex items-center gap-1.5 py-2 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  isActive
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
                {isLocked && <Lock className="w-3 h-3 text-slate-400" />}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Auth & Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          {isAuthenticated ? (
            <button
              type="button"
              onClick={onLogout}
              title={`Keluar dari sesi ${authUsername || 'admin'}`}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSelectTab('desk')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              <Lock className="w-3.5 h-3.5" />
              Login
            </button>
          )}
          <button
            type="button"
            onClick={onTriggerAnalyze}
            disabled={isAnalyzing}
            title={
              isAuthenticated
                ? 'Jalankan Analisis 12 Pilar AI'
                : 'Terkunci — Login admin diperlukan untuk menjalankan Analisis AI'
            }
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg disabled:opacity-60 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 ${
              isAuthenticated
                ? 'text-white bg-slate-900 hover:bg-slate-800'
                : 'text-slate-200 bg-slate-700 hover:bg-slate-800'
            }`}
          >
            {!isAuthenticated && <Lock className="w-3.5 h-3.5 text-slate-300 shrink-0" />}
            {isAnalyzing ? 'Menganalisis...' : 'Jalankan Analisis AI'}
          </button>
        </div>
      </div>

      {/* Mobile compact navigation */}
      <nav
        aria-label="Navigasi mobile"
        className="md:hidden flex items-center gap-4 px-4 pb-2 overflow-x-auto border-t border-slate-100"
      >
        {NAV_ITEMS.map((item) => {
          const isActive =
            activeTab === item.id || (item.id === 'database' && activeTab === 'script');
          const isLocked = !item.isPublic && !isAuthenticated;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`inline-flex items-center gap-1 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                isActive
                  ? 'border-slate-900 text-slate-900'
                  : 'border-transparent text-slate-500'
              }`}
            >
              {item.label}
              {isLocked && <Lock className="w-3 h-3 text-slate-400" />}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
