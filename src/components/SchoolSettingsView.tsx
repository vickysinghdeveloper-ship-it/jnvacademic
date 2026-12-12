import React, { useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import { SchoolSettings, UserRole } from '../types/marksheet';
import { DEFAULT_SCHOOL_SETTINGS } from '../utils/calculations';

interface SchoolSettingsViewProps {
  settings: SchoolSettings;
  userRole: UserRole;
  onSave: (next: SchoolSettings) => Promise<void>;
}

export const SchoolSettingsView: React.FC<SchoolSettingsViewProps> = ({
  settings,
  userRole,
  onSave,
}) => {
  const [form, setForm] = useState<SchoolSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const isReadOnly = userRole !== 'admin';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    setSaving(true);
    try {
      await onSave(form);
      setSavedMsg('School template header saved for all generated marksheets across all 3 wings.');
      window.setTimeout(() => setSavedMsg(null), 4000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl bg-white border border-slate-200 rounded-lg p-6">
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 mb-5">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            JNV Tilakwada (Narmada) — Institution Header &amp; Template Settings
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Configures the official CBSE/NVS letterhead printed across Middle (VI–VIII), Secondary
            (IX–X), and Sr. Secondary (XI–XII) report cards.
            {isReadOnly ? ' View-only for teachers; contact the Principal/Admin to edit.' : ''}
          </p>
        </div>
        {!isReadOnly && (
          <button
            type="button"
            onClick={() => setForm(DEFAULT_SCHOOL_SETTINGS)}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Tilakwada Default</span>
          </button>
        )}
      </div>

      {savedMsg && (
        <div className="mb-4 px-3 py-2 bg-emerald-50 border border-emerald-200 rounded text-xs font-medium text-emerald-800">
          {savedMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <fieldset disabled={isReadOnly} className="space-y-4 disabled:opacity-80">
          <div className="bg-slate-50 border border-slate-200 rounded-md p-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-slate-900">
                School Letterhead Prefix (PM SHRI Toggle)
              </div>
              <div className="text-[11px] text-slate-500">
                Matches NVS Software Mode 1 (With PM SHRI SCHOOL) vs Mode 2 (Standard JNV Header)
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setForm({ ...form, isPmShri: false })}
                className={`px-3 py-1.5 text-xs font-medium rounded border ${
                  !form.isPmShri
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                Standard JNV Header
              </button>
              <button
                type="button"
                onClick={() => setForm({ ...form, isPmShri: true })}
                className={`px-3 py-1.5 text-xs font-medium rounded border ${
                  form.isPmShri
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                PM SHRI SCHOOL Prefix
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                CBSE Affiliation No.
              </label>
              <input
                type="text"
                value={form.affiliationNo}
                onChange={(e) => setForm({ ...form, affiliationNo: e.target.value })}
                className="w-full px-3 py-2 text-xs font-mono-tabular border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">School Code</label>
              <input
                type="text"
                value={form.schoolCode}
                onChange={(e) => setForm({ ...form, schoolCode: e.target.value })}
                className="w-full px-3 py-2 text-xs font-mono-tabular border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Default Academic Session
              </label>
              <input
                type="text"
                value={form.defaultSession}
                onChange={(e) => setForm({ ...form, defaultSession: e.target.value })}
                className="w-full px-3 py-2 text-xs font-mono-tabular border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Ministry / Samiti Banner Line
            </label>
            <input
              type="text"
              value={form.samitiHeader}
              onChange={(e) => setForm({ ...form, samitiHeader: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                School Name (Hindi)
              </label>
              <input
                type="text"
                value={form.schoolNameHi}
                onChange={(e) => setForm({ ...form, schoolNameHi: e.target.value })}
                className="w-full px-3 py-2 text-xs font-devanagari border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Address (Hindi)
              </label>
              <input
                type="text"
                value={form.addressHi}
                onChange={(e) => setForm({ ...form, addressHi: e.target.value })}
                className="w-full px-3 py-2 text-xs font-devanagari border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                School Name (English)
              </label>
              <input
                type="text"
                value={form.schoolNameEn}
                onChange={(e) => setForm({ ...form, schoolNameEn: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Address (English)
              </label>
              <input
                type="text"
                value={form.addressEn}
                onChange={(e) => setForm({ ...form, addressEn: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                School Website
              </label>
              <input
                type="text"
                value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">School Email</label>
              <input
                type="text"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
              />
            </div>
          </div>

          {!isReadOnly && (
            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save School Settings'}</span>
              </button>
            </div>
          )}
        </fieldset>
      </form>
    </div>
  );
};
