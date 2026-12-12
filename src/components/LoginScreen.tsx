import React from 'react';
import { FileSpreadsheet, Lock, LogIn, LogOut, ShieldCheck, BarChart3 } from 'lucide-react';
import { UserProfile } from '../types/marksheet';
import { CbseEmblem, NvsEmblem } from './SchoolEmblems';

interface LoginScreenProps {
  onGoogleSignIn: () => Promise<void>;
  signingIn: boolean;
  authError: string | null;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onGoogleSignIn,
  signingIn,
  authError,
}) => {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between">
      <header className="border-b border-slate-200 bg-white px-6 py-4 flex items-center justify-between gap-8">
        <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          JNV NARMADA LEDGER
        </span>
        <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
          Academic Records &amp; Certificate Portal
        </span>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          <div className="bg-white border border-slate-200 rounded-lg p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-4 mb-6">
                <CbseEmblem className="w-12 h-12" />
                <NvsEmblem className="w-12 h-12" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                Official Report Card Studio &amp; Student Academic Ledger
              </h1>
              <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                Generate print-ready CBSE and Navodaya Vidyalaya Samiti report cards with automated
                Term-1 and Term-2 calculations, store student records across academic sessions, and
                review longitudinal performance analytics.
              </p>

              <div className="mt-6 pt-6 border-t border-slate-200 space-y-4">
                <div className="flex items-start gap-3">
                  <FileSpreadsheet className="w-4 h-4 text-slate-700 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      Exact A4 Report Card &amp; PDF Export
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Automated PWT averages, 80-to-50 exam conversion, 40/60 term weighting, and
                      8-point CBSE grading.
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-4 h-4 text-slate-700 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      Role-Verified Teacher Access
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Authorized faculty manage class entries while administrators control final
                      records and school templates.
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <BarChart3 className="w-4 h-4 text-slate-700 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      Historical Academic Oversight
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Track subject mastery, Term-1 to Term-2 growth, attendance, and session
                      trends.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-8 flex flex-col justify-center">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 mb-2">
              <Lock className="w-3.5 h-3.5" />
              <span>Faculty Authentication</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">Sign in to Teacher Portal</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Use your institutional Google account to access student records, marksheet generation,
              and analytics. New faculty accounts require one-time administrator approval.
            </p>

            {authError && (
              <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-700">
                {authError}
              </div>
            )}

            <button
              type="button"
              onClick={onGoogleSignIn}
              disabled={signingIn}
              className="mt-6 w-full flex items-center justify-center gap-2.5 px-5 py-3 text-sm font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-4 h-4" />
              <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
            </button>

            <p className="mt-4 text-xs text-slate-500 leading-relaxed">
              Protected by verified session rules. Only approved teachers and school
              administrators can view or modify student marksheets.
            </p>
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white px-6 py-3 text-xs text-slate-500 flex items-center justify-between">
        <span>JNV NARMADA LEDGER</span>
        <span>CBSE / NVS Assessment Framework</span>
      </footer>
    </div>
  );
};

interface PendingApprovalProps {
  profile: UserProfile;
  email: string;
  onSignOut: () => Promise<void>;
  onRefresh: () => Promise<void>;
}

export const PendingApprovalScreen: React.FC<PendingApprovalProps> = ({
  profile,
  email,
  onSignOut,
  onRefresh,
}) => {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="border-b border-slate-200 bg-white px-6 py-4 flex items-center justify-between gap-8">
        <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          JNV NARMADA LEDGER
        </span>
        <button
          type="button"
          onClick={onSignOut}
          className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-lg p-8">
          <div className="text-xs font-medium text-amber-700 mb-2">
            Account Verification Pending
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            Waiting for Administrator Approval
          </h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Your Google account has been registered, but student records and marksheet entry are
            restricted to approved school faculty. Ask your school administrator to approve your
            teacher access under Teacher Access Management.
          </p>

          <div className="mt-5 pt-5 border-t border-slate-200 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Faculty Name</span>
              <span className="font-medium text-slate-900">{profile.displayName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Account Email</span>
              <span className="font-mono-tabular text-xs text-slate-800">{email}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Access Status</span>
              <span className="font-medium text-amber-700">Pending Review</span>
            </div>
          </div>

          <div className="mt-6 flex items-center gap-3">
            <button
              type="button"
              onClick={onRefresh}
              className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Check Approval Status
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              Switch Account
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
