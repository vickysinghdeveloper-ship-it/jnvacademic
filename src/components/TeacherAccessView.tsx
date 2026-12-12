import React, { useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, Shield, Trash2, UserCheck, UserPlus } from 'lucide-react';
import {
  createTeacherInvite,
  deleteTeacherInvite,
  fetchAllTeachers,
  fetchTeacherInvites,
  updateTeacherAccess,
  updateTeacherInvite,
} from '../services/firestoreService';
import { TeacherInvite, TeacherWithEmail, UserRole } from '../types/marksheet';
import { CLASS_OPTIONS, SECTION_OPTIONS } from '../utils/calculations';

interface TeacherAccessViewProps {
  currentAdminUid: string;
}

export const TeacherAccessView: React.FC<TeacherAccessViewProps> = ({ currentAdminUid }) => {
  const [teachers, setTeachers] = useState<TeacherWithEmail[]>([]);
  const [invites, setInvites] = useState<TeacherInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [savingInviteId, setSavingInviteId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [newTeacherName, setNewTeacherName] = useState('');
  const [newTeacherEmail, setNewTeacherEmail] = useState('');
  const [newTeacherClass, setNewTeacherClass] = useState<string>('VIII');
  const [newTeacherSection, setNewTeacherSection] = useState<string>('ALL');

  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const showNotice = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => setNotice(null), 4500);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [userList, inviteList] = await Promise.all([
        fetchAllTeachers(),
        fetchTeacherInvites(),
      ]);
      setTeachers(userList);
      setInvites(inviteList);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Failed to load faculty directory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreateClassTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = newTeacherEmail.trim().toLowerCase();
    const displayName = newTeacherName.trim();

    if (!email || !email.includes('@')) {
      showNotice('err', 'Please enter a valid Google email address for the class teacher.');
      return;
    }

    setCreating(true);
    try {
      // If user already signed in previously, upgrade & allot directly
      const existingUser = teachers.find(
        (t) => t.email && t.email.trim().toLowerCase() === email
      );

      if (existingUser) {
        await updateTeacherAccess(
          existingUser.uid,
          existingUser.role === 'admin' ? 'admin' : 'teacher',
          newTeacherClass,
          newTeacherSection,
          currentAdminUid,
          displayName || existingUser.displayName
        );
        showNotice(
          'ok',
          `Allotted Class ${newTeacherClass}${newTeacherSection !== 'ALL' ? `-${newTeacherSection}` : ''} to existing account ${email}.`
        );
      } else {
        await createTeacherInvite(
          {
            email,
            displayName: displayName || email.split('@')[0],
            assignedClass: newTeacherClass,
            assignedSection: newTeacherSection,
          },
          currentAdminUid
        );
        showNotice(
          'ok',
          `Created Class Teacher access for ${email} (Class ${newTeacherClass}${newTeacherSection !== 'ALL' ? `-${newTeacherSection}` : ''}).`
        );
      }

      setNewTeacherName('');
      setNewTeacherEmail('');
      await loadAll();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Unable to create class teacher.');
    } finally {
      setCreating(false);
    }
  };

  const handleSaveRow = async (t: TeacherWithEmail) => {
    if (t.role === 'teacher' && !t.assignedClass) {
      showNotice('err', `Please select an allotted class for ${t.displayName}.`);
      return;
    }
    setSavingUid(t.uid);
    try {
      await updateTeacherAccess(
        t.uid,
        t.role,
        t.role === 'admin' && !t.assignedClass ? 'ALL' : t.assignedClass,
        t.assignedSection || 'ALL',
        currentAdminUid
      );
      showNotice(
        'ok',
        `Saved access for ${t.displayName} (${
          t.role === 'admin'
            ? 'Administrator'
            : t.role === 'teacher'
            ? `Class ${t.assignedClass}${t.assignedSection !== 'ALL' ? `-${t.assignedSection}` : ''}`
            : 'Pending'
        }).`
      );
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Failed to update access.');
    } finally {
      setSavingUid(null);
    }
  };

  const handleSaveInvite = async (inv: TeacherInvite) => {
    setSavingInviteId(inv.inviteId);
    try {
      await updateTeacherInvite(inv.inviteId, {
        displayName: inv.displayName,
        assignedClass: inv.assignedClass,
        assignedSection: inv.assignedSection,
      });
      showNotice('ok', `Updated allotment for ${inv.email}`);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Failed to update invitation.');
    } finally {
      setSavingInviteId(null);
    }
  };

  const handleDeleteInvite = async (inv: TeacherInvite) => {
    setSavingInviteId(inv.inviteId);
    try {
      await deleteTeacherInvite(inv.inviteId);
      setInvites((prev) => prev.filter((i) => i.inviteId !== inv.inviteId));
      showNotice('ok', `Removed pending allotment for ${inv.email}`);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Failed to remove allotment.');
    } finally {
      setSavingInviteId(null);
    }
  };

  const updateLocal = (uid: string, patch: Partial<TeacherWithEmail>) => {
    setTeachers((prev) => prev.map((t) => (t.uid === uid ? { ...t, ...patch } : t)));
  };

  const updateLocalInvite = (inviteId: string, patch: Partial<TeacherInvite>) => {
    setInvites((prev) => prev.map((inv) => (inv.inviteId === inviteId ? { ...inv, ...patch } : inv)));
  };

  const pendingInvites = invites.filter((inv) => inv.status === 'invited');

  return (
    <div className="space-y-5">
      {/* Header + Guide */}
      <div className="bg-white border border-slate-200 rounded-lg px-5 py-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Central Administrator — Class Teacher Creation &amp; Access Control
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Create class teacher accounts and allot specific classes. Each class teacher can view,
              create, and edit marksheets only for their allotted class.
            </p>
          </div>
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh List</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs text-slate-600">
          <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5">
            <div className="font-semibold text-slate-900">1. Create Class Teacher</div>
            <div className="mt-0.5">
              Enter the teacher&apos;s Google email and allot their assigned Class &amp; Section
              below.
            </div>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5">
            <div className="font-semibold text-slate-900">2. Teacher Signs In</div>
            <div className="mt-0.5">
              Share this portal URL. When they click &ldquo;Sign in with Google&rdquo; using that
              email, their access activates automatically.
            </div>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5">
            <div className="font-semibold text-slate-900">3. Class-Locked Scope</div>
            <div className="mt-0.5">
              Teachers can only create, view, and update records in their allotted class.
              Administrators retain full school-wide access.
            </div>
          </div>
        </div>
      </div>

      {notice && (
        <div
          className={`px-4 py-2.5 rounded-md border text-xs font-medium flex items-center gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      {/* Create Class Teacher Form */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex items-center gap-2 mb-3">
          <UserPlus className="w-4 h-4 text-slate-800" />
          <h3 className="text-sm font-bold text-slate-900">
            Create New Class Teacher User &amp; Allot Class
          </h3>
        </div>
        <form
          onSubmit={handleCreateClassTeacher}
          className="grid grid-cols-1 md:grid-cols-[1fr_1.3fr_160px_140px_auto] gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Teacher Full Name *
            </label>
            <input
              type="text"
              value={newTeacherName}
              onChange={(e) => setNewTeacherName(e.target.value)}
              placeholder="e.g. Sunita Patel"
              required
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Teacher Google Email *
            </label>
            <input
              type="email"
              value={newTeacherEmail}
              onChange={(e) => setNewTeacherEmail(e.target.value)}
              placeholder="teacher@gmail.com"
              required
              className="w-full px-3 py-2 text-xs font-mono-tabular border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Allotted Class *
            </label>
            <select
              value={newTeacherClass}
              onChange={(e) => setNewTeacherClass(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
            >
              {CLASS_OPTIONS.map((cls) => (
                <option key={cls} value={cls}>
                  Class {cls}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Section Scope
            </label>
            <select
              value={newTeacherSection}
              onChange={(e) => setNewTeacherSection(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
            >
              <option value="ALL">All Sections (A &amp; B)</option>
              {SECTION_OPTIONS.map((sec) => (
                <option key={sec} value={sec}>
                  Section {sec}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={creating}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{creating ? 'Creating...' : 'Create Class Teacher'}</span>
          </button>
        </form>
      </div>

      {/* Pending / Pre-Created Teacher Allotments */}
      {pendingInvites.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                Provisioned Class Teachers (Awaiting First Google Sign-In)
              </h3>
              <p className="text-[11px] text-slate-500">
                These teachers will automatically receive their allotted class upon signing in.
              </p>
            </div>
            <span className="text-xs font-mono-tabular font-semibold text-slate-700">
              {pendingInvites.length} pending
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Teacher Name</th>
                  <th className="py-2.5 px-4">Google Email</th>
                  <th className="py-2.5 px-4">Allotted Class</th>
                  <th className="py-2.5 px-4">Section</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pendingInvites.map((inv) => (
                  <tr key={inv.inviteId} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4">
                      <input
                        type="text"
                        value={inv.displayName}
                        onChange={(e) =>
                          updateLocalInvite(inv.inviteId, { displayName: e.target.value })
                        }
                        className="px-2 py-1 text-xs border border-slate-300 rounded w-44"
                      />
                    </td>
                    <td className="py-2.5 px-4 font-mono-tabular text-slate-700">{inv.email}</td>
                    <td className="py-2.5 px-4">
                      <select
                        value={inv.assignedClass}
                        onChange={(e) =>
                          updateLocalInvite(inv.inviteId, { assignedClass: e.target.value })
                        }
                        className="px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                      >
                        {CLASS_OPTIONS.map((cls) => (
                          <option key={cls} value={cls}>
                            Class {cls}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 px-4">
                      <select
                        value={inv.assignedSection}
                        onChange={(e) =>
                          updateLocalInvite(inv.inviteId, { assignedSection: e.target.value })
                        }
                        className="px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                      >
                        <option value="ALL">All (A &amp; B)</option>
                        {SECTION_OPTIONS.map((sec) => (
                          <option key={sec} value={sec}>
                            Section {sec}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 px-4 text-amber-700 font-medium">Awaiting Sign-In</td>
                    <td className="py-2.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSaveInvite(inv)}
                          disabled={savingInviteId === inv.inviteId}
                          className="px-2.5 py-1 text-xs font-medium text-white bg-slate-900 rounded hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                        >
                          Update
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteInvite(inv)}
                          disabled={savingInviteId === inv.inviteId}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-red-50"
                          title="Delete Allotment"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Active & Signed-In Faculty Accounts */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
            Active &amp; Signed-In Faculty Accounts
          </h3>
          <p className="text-[11px] text-slate-500">
            Change a teacher&apos;s allotted class/section or promote/revoke access at any time.
          </p>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : teachers.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No faculty accounts have signed in yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Faculty Member</th>
                  <th className="py-2.5 px-4">Email</th>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4">Allotted Class</th>
                  <th className="py-2.5 px-4">Section</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {teachers.map((t) => {
                  const isSelf = t.uid === currentAdminUid;
                  return (
                    <tr key={t.uid} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-medium text-slate-900 flex items-center gap-2">
                        {t.role === 'admin' ? (
                          <Shield className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                        ) : (
                          <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                        <span>{t.displayName}</span>
                      </td>
                      <td className="py-2.5 px-4 font-mono-tabular text-slate-600">
                        {t.email || '—'}
                      </td>
                      <td className="py-2.5 px-4">
                        <select
                          value={t.role}
                          disabled={isSelf}
                          onChange={(e) => {
                            const nextRole = e.target.value as UserRole;
                            updateLocal(t.uid, {
                              role: nextRole,
                              assignedClass:
                                nextRole === 'teacher' && (!t.assignedClass || t.assignedClass === 'ALL')
                                  ? 'VIII'
                                  : nextRole === 'admin'
                                  ? 'ALL'
                                  : t.assignedClass,
                            });
                          }}
                          className="px-2 py-1 text-xs border border-slate-300 rounded bg-white disabled:bg-slate-100"
                        >
                          <option value="pending">Pending Approval</option>
                          <option value="teacher">Class Teacher</option>
                          <option value="admin">Administrator</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-4">
                        <select
                          value={t.assignedClass}
                          disabled={t.role === 'admin'}
                          onChange={(e) => updateLocal(t.uid, { assignedClass: e.target.value })}
                          className="px-2 py-1 text-xs border border-slate-300 rounded bg-white disabled:bg-slate-100"
                        >
                          {t.role === 'admin' ? (
                            <option value="ALL">All Classes (Admin)</option>
                          ) : (
                            <>
                              <option value="">Select Class...</option>
                              {CLASS_OPTIONS.map((cls) => (
                                <option key={cls} value={cls}>
                                  Class {cls}
                                </option>
                              ))}
                            </>
                          )}
                        </select>
                      </td>
                      <td className="py-2.5 px-4">
                        <select
                          value={t.assignedSection || 'ALL'}
                          disabled={t.role === 'admin'}
                          onChange={(e) => updateLocal(t.uid, { assignedSection: e.target.value })}
                          className="px-2 py-1 text-xs border border-slate-300 rounded bg-white disabled:bg-slate-100"
                        >
                          <option value="ALL">All (A &amp; B)</option>
                          {SECTION_OPTIONS.map((sec) => (
                            <option key={sec} value={sec}>
                              Section {sec}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleSaveRow(t)}
                          disabled={savingUid === t.uid}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                        >
                          {savingUid === t.uid ? 'Saving...' : 'Save Access'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
