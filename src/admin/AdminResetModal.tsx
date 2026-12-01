import React, { useState } from 'react';
import { RotateCcw, ShieldCheck, CheckCircle2, AlertTriangle, X, RefreshCw } from 'lucide-react';
import { systemResetService, SystemResetResult } from '../services/systemResetService';

interface AdminResetModalProps {
  open: boolean;
  onClose: () => void;
}

export const AdminResetModal: React.FC<AdminResetModalProps> = ({ open, onClose }) => {
  const [clearOperationalData, setClearOperationalData] = useState(true);
  const [clearCatalogData, setClearCatalogData] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<SystemResetResult | null>(null);

  if (!open) return null;

  const handleConfirmReset = async () => {
    setRunning(true);
    setError('');
    try {
      const res = await systemResetService.resetWorkspace({
        clearLocalCaches: true,
        clearOperationalData,
        clearCatalogData,
      });
      setResult(res);
      setTimeout(() => {
        window.location.reload();
      }, 900);
    } catch (err: any) {
      setError(err?.message || 'Reset failed. Firebase connection is still intact.');
      setRunning(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Reset Store Data"
    >
      <div className="bg-white border border-neutral-200 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden text-xs">
        <div className="px-5 py-4 bg-neutral-50 border-b border-neutral-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-neutral-900" />
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-neutral-900">
              Fresh Reset
            </h2>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={onClose}
            aria-label="Close reset dialog"
            className="p-1 text-neutral-400 hover:text-black cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Firebase & Security Guarantee Banner */}
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2.5 text-emerald-950">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-xs">Firebase & Admin Access Stay 100% Connected</p>
              <p className="text-[11px] text-emerald-800 mt-0.5 leading-relaxed">
                Your Firebase project, API credentials, Admin login, approved devices, and Store Settings will never be disconnected or deleted.
              </p>
            </div>
          </div>

          {result ? (
            <div className="p-4 bg-neutral-900 text-white rounded-xl space-y-1.5 text-center">
              <CheckCircle2 className="w-6 h-6 text-emerald-400 mx-auto" />
              <p className="font-bold text-xs uppercase tracking-wider">Reset Complete — Reloading Fresh State</p>
              <p className="text-[11px] text-neutral-300">
                Cleared {result.deletedDocs} records &amp; {result.clearedLocalKeys} local cache entries. Firebase: {result.firebaseConnected ? 'Connected' : 'Ready'}.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <label className="flex items-start gap-3 p-3 rounded-xl border border-neutral-200 hover:border-neutral-400 cursor-pointer transition-colors">
                <input
                  type="checkbox"
                  checked={clearOperationalData}
                  onChange={(e) => setClearOperationalData(e.target.checked)}
                  className="accent-black w-4 h-4 mt-0.5 cursor-pointer"
                />
                <div>
                  <span className="font-bold text-neutral-900 block">
                    Reset Orders, POS Sales, Returns, Expenses, Purchases &amp; Alerts
                  </span>
                  <span className="text-[11px] text-neutral-500">
                    Starts dashboard metrics, reports, and order pipeline fresh from 0 while keeping your products and categories.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3 rounded-xl border border-neutral-200 hover:border-red-300 cursor-pointer transition-colors">
                <input
                  type="checkbox"
                  checked={clearCatalogData}
                  onChange={(e) => setClearCatalogData(e.target.checked)}
                  className="accent-red-600 w-4 h-4 mt-0.5 cursor-pointer"
                />
                <div>
                  <span className="font-bold text-neutral-900 flex items-center gap-1.5">
                    <span>Also Clear Products, Categories, Banners &amp; Customers</span>
                  </span>
                  <span className="text-[11px] text-neutral-500">
                    Optional: wipes catalog items too for a completely blank store while keeping Firebase connected.
                  </span>
                </div>
              </label>

              <p className="text-[11px] text-neutral-500 flex items-center gap-1.5 px-1">
                <RefreshCw className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                <span>Browser caches will always be refreshed and synced live from Firebase.</span>
              </p>

              {error && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center gap-2 text-[11px]">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {!result && (
          <div className="px-5 py-3.5 bg-neutral-50 border-t border-neutral-200 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={running}
              onClick={onClose}
              className="px-4 py-2 border border-neutral-300 bg-white hover:bg-neutral-100 text-neutral-800 rounded-lg font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={running}
              onClick={handleConfirmReset}
              className="px-4 py-2 bg-black hover:bg-neutral-800 text-white rounded-lg font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${running ? 'animate-spin' : ''}`} />
              <span>{running ? 'Resetting...' : 'Reset & Refresh'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
