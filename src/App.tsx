/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { LogOut, Plus } from 'lucide-react';
import { auth } from './firebase';
import {
  deleteMarksheetRecord,
  fetchMarksheets,
  fetchSchoolSettings,
  fetchStudents,
  saveBulkMarksheetsWithStudents,
  saveMarksheetWithStudent,
  saveSchoolSettings,
  syncUserProfile,
} from './services/firestoreService';
import {
  AcademicWing,
  MarksheetRecord,
  SchoolSettings,
  StudentRecord,
  UserProfile,
} from './types/marksheet';
import {
  DEFAULT_SCHOOL_SETTINGS,
  createBlankMarksheet,
  getClassesForWing,
  getWingForClass,
} from './utils/calculations';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen, PendingApprovalScreen } from './components/LoginScreen';
import { MarksheetEditor } from './components/MarksheetEditor';
import { BulkMarksheetStudio } from './components/BulkMarksheetStudio';
import { StudentRecordsView } from './components/StudentRecordsView';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { TeacherAccessView } from './components/TeacherAccessView';
import { SchoolSettingsView } from './components/SchoolSettingsView';
import { VerificationView } from './components/VerificationView';

type AppView =
  | 'studio'
  | 'bulk'
  | 'records'
  | 'analytics'
  | 'verification'
  | 'settings'
  | 'teachers';

function getInitialVerifyParams(): { certId: string; code: string } {
  if (typeof window === 'undefined') return { certId: '', code: '' };
  const params = new URLSearchParams(window.location.search);
  return {
    certId: (params.get('verify') || '').trim(),
    code: (params.get('code') || '').trim().toUpperCase(),
  };
}

function AppShell() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [initialVerifyParams] = useState(getInitialVerifyParams);
  const [showPublicVerify, setShowPublicVerify] = useState(() => Boolean(getInitialVerifyParams().certId));
  const [activeView, setActiveView] = useState<AppView>(() =>
    getInitialVerifyParams().certId ? 'verification' : 'studio'
  );
  const [selectedWing, setSelectedWing] = useState<'ALL' | AcademicWing>('ALL');
  const [schoolSettings, setSchoolSettings] = useState<SchoolSettings>(DEFAULT_SCHOOL_SETTINGS);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [marksheets, setMarksheets] = useState<MarksheetRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [savingMarksheet, setSavingMarksheet] = useState(false);
  const [currentMarksheet, setCurrentMarksheet] = useState<MarksheetRecord>(() =>
    createBlankMarksheet('local')
  );

  const wingCounts = useMemo(() => {
    const counts = { middle: 0, secondary: 0, senior_secondary: 0 };
    for (const m of marksheets) {
      const w = m.wing ?? getWingForClass(m.className);
      counts[w] += 1;
    }
    return counts;
  }, [marksheets]);

  const loadWorkspaceData = useCallback(async (userProfile: UserProfile) => {
    if (userProfile.role !== 'teacher' && userProfile.role !== 'admin') return;
    setLoadingData(true);
    try {
      const [settings, stuList, msList] = await Promise.all([
        fetchSchoolSettings(),
        fetchStudents(userProfile),
        fetchMarksheets(userProfile),
      ]);
      setSchoolSettings(settings);
      setStudents(stuList);
      setMarksheets(msList);
      const initClass =
        userProfile.role === 'teacher' ? userProfile.assignedClass || 'VIII' : 'VIII';
      const initSection =
        userProfile.role === 'teacher' &&
        userProfile.assignedSection &&
        userProfile.assignedSection !== 'ALL'
          ? userProfile.assignedSection
          : 'A';
      setCurrentMarksheet((prev) =>
        prev.createdBy === 'local'
          ? createBlankMarksheet(userProfile.uid, settings.defaultSession, initClass, initSection)
          : prev
      );
    } finally {
      setLoadingData(false);
    }
  }, []);

  const refreshProfileAndData = useCallback(
    async (user: User) => {
      const synced = await syncUserProfile(user);
      setProfile(synced);
      await loadWorkspaceData(synced);
    },
    [loadWorkspaceData]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setStudents([]);
        setMarksheets([]);
        setAuthReady(true);
        return;
      }
      try {
        await refreshProfileAndData(user);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Failed to load profile.');
      } finally {
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, [refreshProfileAndData]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleSaveMarksheet = async (record: MarksheetRecord) => {
    if (!firebaseUser || !profile) return;
    setSavingMarksheet(true);
    try {
      const { studentId, marksheetId } = await saveMarksheetWithStudent(record, firebaseUser.uid);
      const updatedRecord: MarksheetRecord = { ...record, id: marksheetId, studentId };
      setCurrentMarksheet(updatedRecord);
      const [stuList, msList] = await Promise.all([
        fetchStudents(profile),
        fetchMarksheets(profile),
      ]);
      setStudents(stuList);
      setMarksheets(msList);
    } finally {
      setSavingMarksheet(false);
    }
  };

  const handleSaveBulkMarksheets = async (
    records: MarksheetRecord[]
  ): Promise<MarksheetRecord[]> => {
    if (!firebaseUser || !profile) return [];
    setSavingMarksheet(true);
    try {
      const existingMarksheetIds = new Set(marksheets.map((m) => m.id));
      const existingStudentIds = new Set(students.map((s) => s.id));
      const saved = await saveBulkMarksheetsWithStudents(
        records,
        firebaseUser.uid,
        existingMarksheetIds,
        existingStudentIds
      );
      const [stuList, msList] = await Promise.all([
        fetchStudents(profile),
        fetchMarksheets(profile),
      ]);
      setStudents(stuList);
      setMarksheets(msList);
      return saved;
    } finally {
      setSavingMarksheet(false);
    }
  };

  const handleDeleteMarksheet = async (id: string) => {
    await deleteMarksheetRecord(id);
    setMarksheets((prev) => prev.filter((m) => m.id !== id));
  };

  const handleSaveSettings = async (next: SchoolSettings) => {
    if (!firebaseUser) return;
    await saveSchoolSettings(next, firebaseUser.uid);
    setSchoolSettings(next);
  };

  const handleSelectAdminWing = (wing: 'ALL' | AcademicWing) => {
    setSelectedWing(wing);
    if (
      wing !== 'ALL' &&
      firebaseUser &&
      !currentMarksheet.studentName.trim() &&
      !currentMarksheet.rollNo.trim()
    ) {
      const currentWing = currentMarksheet.wing ?? getWingForClass(currentMarksheet.className);
      if (currentWing !== wing) {
        const defaultCls = getClassesForWing(wing)[0];
        setCurrentMarksheet(
          createBlankMarksheet(
            firebaseUser.uid,
            schoolSettings.defaultSession,
            defaultCls,
            currentMarksheet.section || 'A'
          )
        );
      }
    }
  };

  const handleNewMarksheet = () => {
    if (!firebaseUser || !profile) return;
    const targetClass =
      profile.role === 'teacher'
        ? profile.assignedClass || 'VIII'
        : selectedWing === 'ALL'
        ? 'VIII'
        : getClassesForWing(selectedWing)[0];
    const targetSection =
      profile.role === 'teacher' &&
      profile.assignedSection &&
      profile.assignedSection !== 'ALL'
        ? profile.assignedSection
        : 'A';
    setCurrentMarksheet(
      createBlankMarksheet(firebaseUser.uid, schoolSettings.defaultSession, targetClass, targetSection)
    );
    setActiveView('studio');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm font-medium text-slate-600">Loading academic workspace...</div>
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    if (showPublicVerify) {
      return (
        <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
          <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-6">
            <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              JNV NARMADA LEDGER
            </span>
            <span className="text-xs font-medium text-slate-500 hidden sm:inline whitespace-nowrap">
              Certificate Verification Portal
            </span>
            <button
              type="button"
              onClick={() => setShowPublicVerify(false)}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Faculty Sign In
            </button>
          </header>
          <main className="flex-1 max-w-[1040px] w-full mx-auto px-5 py-6">
            <VerificationView
              marksheets={[]}
              isAuthenticatedTeacher={false}
              initialVerifyId={initialVerifyParams.certId}
              initialVerifyCode={initialVerifyParams.code}
              onRequestSignIn={() => setShowPublicVerify(false)}
            />
          </main>
        </div>
      );
    }

    return (
      <LoginScreen
        onGoogleSignIn={handleGoogleSignIn}
        signingIn={signingIn}
        authError={authError}
      />
    );
  }

  if (profile.role === 'pending') {
    return (
      <PendingApprovalScreen
        profile={profile}
        email={firebaseUser.email || ''}
        onSignOut={handleSignOut}
        onRefresh={() => refreshProfileAndData(firebaseUser)}
      />
    );
  }

  const navItems: { id: AppView; label: string; adminOnly?: boolean }[] = [
    { id: 'studio', label: 'Marksheet Studio' },
    { id: 'bulk', label: 'Bulk Entry' },
    { id: 'records', label: 'Student Records' },
    { id: 'analytics', label: 'Analysis Portal' },
    { id: 'verification', label: 'Verification' },
    { id: 'settings', label: 'School Template', adminOnly: true },
    { id: 'teachers', label: 'Teacher Access', adminOnly: true },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="no-print bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => setActiveView('studio')}
          className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 text-left"
        >
          JNV NARMADA LEDGER
        </button>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav className="flex items-center gap-6 overflow-x-auto">
          {navItems
            .filter((item) => !item.adminOnly || profile.role === 'admin')
            .map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`text-xs font-medium py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeView === item.id
                    ? 'border-slate-900 text-slate-900 font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
        </nav>

        {/* Zone 3: 1 Primary Action + Clean Sign Out */}
        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden xl:inline text-xs text-slate-500 whitespace-nowrap">
            {profile.displayName} ·{' '}
            {profile.role === 'admin'
              ? 'Principal (All Wings)'
              : profile.assignedClass
              ? `Class ${profile.assignedClass}${
                  profile.assignedSection && profile.assignedSection !== 'ALL'
                    ? `-${profile.assignedSection}`
                    : ''
                }`
              : 'Unassigned'}
          </span>
          <button
            type="button"
            onClick={handleNewMarksheet}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Marksheet</span>
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            title="Sign Out"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Central Principal Wing Switcher Bar (Admin Only) */}
      {profile.role === 'admin' && (
        <div className="no-print bg-slate-100 border-b border-slate-200 px-6 py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-600 uppercase tracking-wide mr-1">
              Central Principal · Wing Scope:
            </span>
            {(
              [
                ['ALL', 'All Wings', marksheets.length],
                ['middle', 'Wing 1: VI–VIII', wingCounts.middle],
                ['secondary', 'Wing 2: IX–X', wingCounts.secondary],
                ['senior_secondary', 'Wing 3: XI–XII', wingCounts.senior_secondary],
              ] as const
            ).map(([wingId, label, count]) => (
              <button
                key={wingId}
                type="button"
                onClick={() => handleSelectAdminWing(wingId)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  selectedWing === wingId
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span>{label}</span>
                <span
                  className={`font-mono-tabular text-[10px] px-1.5 py-0.5 rounded ${
                    selectedWing === wingId
                      ? 'bg-slate-700 text-slate-100'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {count}
                </span>
              </button>
            ))}
          </div>
          <div className="text-[11px] text-slate-500 hidden md:block">
            {schoolSettings.schoolNameEn} · {schoolSettings.addressEn}
          </div>
        </div>
      )}

      {/* Main Viewport */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-5 py-5">
        {activeView === 'studio' && (
          <MarksheetEditor
            marksheet={currentMarksheet}
            onChange={setCurrentMarksheet}
            onSave={handleSaveMarksheet}
            students={students}
            schoolSettings={schoolSettings}
            userUid={firebaseUser.uid}
            userRole={profile.role}
            assignedClass={profile.assignedClass}
            assignedSection={profile.assignedSection}
            saving={savingMarksheet}
          />
        )}

        {activeView === 'bulk' && (
          <BulkMarksheetStudio
            marksheets={marksheets}
            students={students}
            schoolSettings={schoolSettings}
            userUid={firebaseUser.uid}
            userRole={profile.role}
            assignedClass={profile.assignedClass}
            assignedSection={profile.assignedSection}
            defaultWing={selectedWing === 'ALL' ? 'middle' : selectedWing}
            onSaveBulk={handleSaveBulkMarksheets}
            onOpenMarksheet={(rec) => {
              setCurrentMarksheet(rec);
              setActiveView('studio');
            }}
          />
        )}

        {activeView === 'records' && (
          <StudentRecordsView
            marksheets={marksheets}
            schoolSettings={schoolSettings}
            userUid={firebaseUser.uid}
            userRole={profile.role}
            assignedClass={profile.assignedClass}
            assignedSection={profile.assignedSection}
            selectedWing={selectedWing}
            onSelectWing={setSelectedWing}
            loading={loadingData}
            onOpenMarksheet={(rec) => {
              setCurrentMarksheet(rec);
              setActiveView('studio');
            }}
            onDeleteMarksheet={handleDeleteMarksheet}
          />
        )}

        {activeView === 'analytics' && (
          <AnalyticsDashboard
            marksheets={marksheets}
            userRole={profile.role}
            assignedClass={profile.assignedClass}
            assignedSection={profile.assignedSection}
            selectedWing={selectedWing}
            onSelectWing={setSelectedWing}
            onCreateNew={handleNewMarksheet}
            onOpenMarksheet={(rec) => {
              setCurrentMarksheet(rec);
              setActiveView('studio');
            }}
          />
        )}

        {activeView === 'verification' && (
          <VerificationView
            marksheets={marksheets}
            isAuthenticatedTeacher={true}
            initialVerifyId={initialVerifyParams.certId}
            initialVerifyCode={initialVerifyParams.code}
            onOpenMarksheet={(rec) => {
              setCurrentMarksheet(rec);
              setActiveView('studio');
            }}
          />
        )}

        {activeView === 'settings' && profile.role === 'admin' && (
          <SchoolSettingsView
            settings={schoolSettings}
            userRole={profile.role}
            onSave={handleSaveSettings}
          />
        )}

        {activeView === 'teachers' && profile.role === 'admin' && (
          <TeacherAccessView currentAdminUid={firebaseUser.uid} />
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
