import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ADMIN_BOOTSTRAP_EMAIL, db, handleFirestoreError, OperationType } from '../firebase';
import {
  FIELD_LIMITS,
  MarksheetRecord,
  SchoolSettings,
  StudentRecord,
  TeacherInvite,
  TeacherWithEmail,
  UserProfile,
  UserRole,
} from '../types/marksheet';
import {
  computeMarksheetSummary,
  DEFAULT_SCHOOL_SETTINGS,
  getWingForClass,
} from '../utils/calculations';
import {
  CertificateVerificationDoc,
  computeCertificateDigest,
} from '../utils/verification';

function trimBounded(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned.length > 0 ? cleaned : `id_${Date.now()}`;
}

function toMillis(val: unknown): number {
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return 0;
}

async function findClaimableInvite(email: string): Promise<TeacherInvite | null> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;
  const q = query(collection(db, 'teacher_invites'), where('email', '==', normalized), limit(5));
  const snap = await getDocs(q);
  const invites = snap.docs.map((d) => d.data() as TeacherInvite);
  return invites.find((inv) => inv.status === 'invited') ?? null;
}

export async function syncUserProfile(user: User): Promise<UserProfile> {
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;
  const isBootstrapAdmin =
    user.emailVerified && user.email?.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase();

  try {
    const existingSnap = await getDoc(doc(db, 'users', uid));
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as UserProfile;
      const privSnap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
      if (!privSnap.exists() && user.email) {
        await setDoc(doc(db, 'users', uid, 'private', 'info'), {
          uid,
          email: trimBounded(user.email, 254),
          updatedAt: serverTimestamp(),
        });
      }
      if (isBootstrapAdmin && existingData.role !== 'admin') {
        await updateDoc(doc(db, 'users', uid), {
          role: 'admin',
          assignedClass: existingData.assignedClass || 'ALL',
          assignedSection: existingData.assignedSection || 'ALL',
          updatedAt: serverTimestamp(),
        });
        return { ...existingData, role: 'admin' };
      }

      if (existingData.role === 'pending' && user.email && user.emailVerified) {
        const invite = await findClaimableInvite(user.email);
        if (invite) {
          const nextName = trimBounded(invite.displayName || existingData.displayName, 120);
          const batch = writeBatch(db);
          batch.update(doc(db, 'users', uid), {
            role: invite.role,
            assignedClass: invite.assignedClass,
            assignedSection: invite.assignedSection,
            inviteId: invite.inviteId,
            displayName: nextName,
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'teacher_invites', invite.inviteId), {
            status: 'claimed',
            claimedBy: uid,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
          return {
            ...existingData,
            displayName: nextName,
            role: invite.role,
            assignedClass: invite.assignedClass,
            assignedSection: invite.assignedSection,
            inviteId: invite.inviteId,
          };
        }
      }

      return existingData;
    }

    const displayName = trimBounded(
      user.displayName || user.email?.split('@')[0] || 'Teacher',
      120
    );
    if (!isBootstrapAdmin && user.email && user.emailVerified) {
      const invite = await findClaimableInvite(user.email);
      if (invite) {
        const assignedName = trimBounded(invite.displayName || displayName, 120);
        await setDoc(doc(db, 'users', uid), {
          uid,
          displayName: assignedName,
          role: invite.role,
          assignedClass: invite.assignedClass,
          assignedSection: invite.assignedSection,
          inviteId: invite.inviteId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const batch = writeBatch(db);
        batch.set(doc(db, 'users', uid, 'private', 'info'), {
          uid,
          email: trimBounded(user.email, 254),
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'teacher_invites', invite.inviteId), {
          status: 'claimed',
          claimedBy: uid,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        return {
          uid,
          displayName: assignedName,
          role: invite.role,
          assignedClass: invite.assignedClass,
          assignedSection: invite.assignedSection,
          inviteId: invite.inviteId,
        };
      }
    }

    const initialRole: UserRole = isBootstrapAdmin ? 'admin' : 'pending';
    await setDoc(doc(db, 'users', uid), {
      uid,
      displayName,
      role: initialRole,
      assignedClass: isBootstrapAdmin ? 'ALL' : '',
      assignedSection: isBootstrapAdmin ? 'ALL' : '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'users', uid, 'private', 'info'), {
      uid,
      email: trimBounded(user.email || 'unknown@school.edu', 254),
      updatedAt: serverTimestamp(),
    });
    return {
      uid,
      displayName,
      role: initialRole,
      assignedClass: isBootstrapAdmin ? 'ALL' : '',
      assignedSection: isBootstrapAdmin ? 'ALL' : '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${userPath} & ${privatePath}`);
  }
}

export async function fetchAllTeachers(): Promise<TeacherWithEmail[]> {
  try {
    const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    const profiles = snap.docs.map((d) => d.data() as UserProfile);

    const teachers = await Promise.all(
      profiles.map(async (p) => {
        try {
          const privSnap = await getDoc(doc(db, 'users', p.uid, 'private', 'info'));
          const email = privSnap.exists() ? String(privSnap.data().email || '') : '';
          return { ...p, email };
        } catch {
          return { ...p, email: '' };
        }
      })
    );
    return teachers;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function fetchTeacherInvites(): Promise<TeacherInvite[]> {
  try {
    const q = query(collection(db, 'teacher_invites'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as TeacherInvite);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'teacher_invites');
  }
}

export async function createTeacherInvite(
  input: {
    email: string;
    displayName: string;
    assignedClass: string;
    assignedSection: string;
  },
  adminUid: string
): Promise<TeacherInvite> {
  const email = trimBounded(input.email, 254).toLowerCase();
  const displayName = trimBounded(input.displayName, 120) || email.split('@')[0] || 'Class Teacher';
  const assignedClass = trimBounded(input.assignedClass, 24) || 'VIII';
  const assignedSection = trimBounded(input.assignedSection, 8) || 'ALL';
  const inviteId = sanitizeId(`inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);

  try {
    const existingQ = query(
      collection(db, 'teacher_invites'),
      where('email', '==', email),
      limit(1)
    );
    const existingSnap = await getDocs(existingQ);
    if (!existingSnap.empty) {
      const existingInvite = existingSnap.docs[0].data() as TeacherInvite;
      await updateDoc(doc(db, 'teacher_invites', existingInvite.inviteId), {
        displayName,
        assignedClass,
        assignedSection,
        updatedAt: serverTimestamp(),
      });
      return {
        ...existingInvite,
        displayName,
        assignedClass,
        assignedSection,
      };
    }

    const payload: TeacherInvite = {
      inviteId,
      email,
      displayName,
      role: 'teacher',
      assignedClass,
      assignedSection,
      status: 'invited',
      claimedBy: '',
      createdBy: adminUid,
    };

    await setDoc(doc(db, 'teacher_invites', inviteId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `teacher_invites/${inviteId}`);
  }
}

export async function updateTeacherInvite(
  inviteId: string,
  patch: { displayName: string; assignedClass: string; assignedSection: string }
): Promise<void> {
  const cleanId = sanitizeId(inviteId);
  try {
    await updateDoc(doc(db, 'teacher_invites', cleanId), {
      displayName: trimBounded(patch.displayName, 120) || 'Class Teacher',
      assignedClass: trimBounded(patch.assignedClass, 24) || 'VIII',
      assignedSection: trimBounded(patch.assignedSection, 8) || 'ALL',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `teacher_invites/${cleanId}`);
  }
}

export async function deleteTeacherInvite(inviteId: string): Promise<void> {
  const cleanId = sanitizeId(inviteId);
  try {
    await deleteDoc(doc(db, 'teacher_invites', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `teacher_invites/${cleanId}`);
  }
}

export async function updateTeacherAccess(
  targetUid: string,
  role: UserRole,
  assignedClass: string,
  assignedSection: string,
  adminUid: string,
  displayName?: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    const updateData: Record<string, unknown> = {
      role,
      assignedClass: trimBounded(assignedClass, 24),
      assignedSection: trimBounded(assignedSection, 8) || 'ALL',
      updatedAt: serverTimestamp(),
    };
    if (displayName && displayName.trim()) {
      updateData.displayName = trimBounded(displayName, 120);
    }
    batch.update(doc(db, 'users', targetUid), updateData);
    if (role === 'admin') {
      batch.set(doc(db, 'admins', targetUid), {
        uid: targetUid,
        grantedBy: adminUid,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function fetchSchoolSettings(): Promise<SchoolSettings> {
  try {
    const snap = await getDoc(doc(db, 'school_settings', 'default'));
    if (!snap.exists()) {
      return DEFAULT_SCHOOL_SETTINGS;
    }
    return {
      ...DEFAULT_SCHOOL_SETTINGS,
      ...(snap.data() as SchoolSettings),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'school_settings/default');
  }
}

export async function saveSchoolSettings(settings: SchoolSettings, uid: string): Promise<void> {
  const payload = {
    affiliationNo: trimBounded(settings.affiliationNo, 32),
    schoolCode: trimBounded(settings.schoolCode, 32),
    samitiHeader: trimBounded(settings.samitiHeader, 240),
    schoolNameHi: trimBounded(settings.schoolNameHi, 160),
    addressHi: trimBounded(settings.addressHi, 200),
    schoolNameEn: trimBounded(settings.schoolNameEn, 160),
    addressEn: trimBounded(settings.addressEn, 200),
    website: trimBounded(settings.website, 200),
    email: trimBounded(settings.email, 160),
    defaultSession: trimBounded(settings.defaultSession, 16),
    isPmShri: Boolean(settings.isPmShri),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, 'school_settings', 'default');
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'school_settings/default');
  }
}

export async function fetchStudents(
  profile?: UserProfile,
  maxRows = 600
): Promise<StudentRecord[]> {
  try {
    if (profile && profile.role !== 'admin') {
      if (profile.role !== 'teacher' || !profile.assignedClass) {
        return [];
      }
      const constraints = [where('currentClass', '==', profile.assignedClass)];
      if (profile.assignedSection && profile.assignedSection !== 'ALL') {
        constraints.push(where('section', '==', profile.assignedSection));
      }
      const q = query(collection(db, 'students'), ...constraints, limit(maxRows));
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => ({ ...(d.data() as Omit<StudentRecord, 'id'>), id: d.id }))
        .sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
    }

    const q = query(collection(db, 'students'), orderBy('updatedAt', 'desc'), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as Omit<StudentRecord, 'id'>), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'students');
  }
}

export async function fetchMarksheets(
  profile?: UserProfile,
  maxRows = 700
): Promise<MarksheetRecord[]> {
  try {
    if (profile && profile.role !== 'admin') {
      if (profile.role !== 'teacher' || !profile.assignedClass) {
        return [];
      }
      const constraints = [where('className', '==', profile.assignedClass)];
      if (profile.assignedSection && profile.assignedSection !== 'ALL') {
        constraints.push(where('section', '==', profile.assignedSection));
      }
      const q = query(collection(db, 'marksheets'), ...constraints, limit(maxRows));
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => ({ ...(d.data() as Omit<MarksheetRecord, 'id'>), id: d.id }))
        .sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
    }

    const q = query(collection(db, 'marksheets'), orderBy('updatedAt', 'desc'), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as Omit<MarksheetRecord, 'id'>), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'marksheets');
  }
}

function normalizeGender(val: string | undefined): '' | 'Male' | 'Female' {
  const s = (val ?? '').trim().toLowerCase();
  if (s === 'male' || s === 'm' || s === 'boy') return 'Male';
  if (s === 'female' || s === 'f' || s === 'girl') return 'Female';
  return '';
}

function normalizeArea(val: string | undefined): '' | 'RURAL' | 'URBAN' {
  const s = (val ?? '').trim().toUpperCase();
  if (s === 'RURAL' || s === 'URBAN') return s;
  return '';
}

function normalizeCategory(val: string | undefined): '' | 'GEN' | 'OBC' | 'SC' | 'ST' {
  const s = (val ?? '').trim().toUpperCase();
  if (s === 'GENERAL' || s === 'GEN' || s === 'UR') return 'GEN';
  if (s === 'OBC' || s === 'SC' || s === 'ST') return s;
  return '';
}

function normalizeMathsLevel(val: string | undefined): '' | 'STANDARD' | 'BASIC' {
  const s = (val ?? '').trim().toUpperCase();
  if (s === 'STANDARD' || s === 'BASIC') return s;
  return '';
}

function normalizeCoGrade(val: string | undefined): 'A' | 'B' | 'C' {
  const s = (val ?? '').trim().toUpperCase();
  if (s === 'B' || s === 'C') return s;
  return 'A';
}

function buildSanitizedPayloads(marksheet: MarksheetRecord, uid: string) {
  const studentId = sanitizeId(marksheet.studentId || `stu_${Date.now()}`);
  const marksheetId = sanitizeId(marksheet.id || `ms_${Date.now()}`);
  const rawWing = marksheet.wing ?? getWingForClass(marksheet.className);
  const wing =
    rawWing === 'middle' || rawWing === 'secondary' || rawWing === 'senior_secondary'
      ? rawWing
      : 'middle';
  const summary = computeMarksheetSummary({ ...marksheet, wing });

  const rawScholastic = (marksheet.scholasticSubjects || []).slice(
    0,
    FIELD_LIMITS.MAX_SCHOLASTIC_SUBJECTS
  );
  const safeFinite = (val: unknown, fallback = 0): number => {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  };

  const boundedScholastic = (
    rawScholastic.length > 0
      ? rawScholastic
      : [
          {
            name: 'Subject',
            subjectType: 'main' as const,
            maxTheory: 80,
            maxPractical: 0,
            term1: { pwt1: 0, pwt2: 0, multiple: 0, portfolio: 0, enrichment: 0, halfYearly80: 0, practical: 0 },
            term2: { pwt3: 0, pwt4: 0, multiple: 0, portfolio: 0, enrichment: 0, yearly80: 0, practical: 0 },
          },
        ]
  ).map((s) => ({
    name: trimBounded(s.name, 60) || 'Subject',
    subjectType: s.subjectType ?? 'main',
    maxTheory: typeof s.maxTheory === 'number' && Number.isFinite(s.maxTheory) ? s.maxTheory : 80,
    maxPractical:
      typeof s.maxPractical === 'number' && Number.isFinite(s.maxPractical) ? s.maxPractical : 0,
    term1: {
      pwt1: safeFinite(s.term1?.pwt1),
      pwt2: safeFinite(s.term1?.pwt2),
      multiple: safeFinite(s.term1?.multiple),
      portfolio: safeFinite(s.term1?.portfolio),
      enrichment: safeFinite(s.term1?.enrichment),
      halfYearly80: safeFinite(s.term1?.halfYearly80),
      practical: safeFinite(s.term1?.practical),
    },
    term2: {
      pwt3: safeFinite(s.term2?.pwt3),
      pwt4: safeFinite(s.term2?.pwt4),
      multiple: safeFinite(s.term2?.multiple),
      portfolio: safeFinite(s.term2?.portfolio),
      enrichment: safeFinite(s.term2?.enrichment),
      yearly80: safeFinite(s.term2?.yearly80),
      practical: safeFinite(s.term2?.practical),
    },
  }));

  const boundedActivities = (marksheet.activitySubjects || [])
    .slice(0, FIELD_LIMITS.MAX_ACTIVITY_SUBJECTS)
    .map((a) => ({
      name: trimBounded(a.name, 60) || 'Activity',
      term1: {
        activityNotebook: safeFinite(a.term1?.activityNotebook),
        portfolio: safeFinite(a.term1?.portfolio),
        project: safeFinite(a.term1?.project),
        demonstration: safeFinite(a.term1?.demonstration),
        oral: safeFinite(a.term1?.oral),
        halfYearly50: safeFinite(a.term1?.halfYearly50),
      },
      term2: {
        activityNotebook: safeFinite(a.term2?.activityNotebook),
        portfolio: safeFinite(a.term2?.portfolio),
        project: safeFinite(a.term2?.project),
        demonstration: safeFinite(a.term2?.demonstration),
        oral: safeFinite(a.term2?.oral),
        yearly50: safeFinite(a.term2?.yearly50),
      },
    }));

  const studentCommon = {
    rollNo: trimBounded(marksheet.rollNo, 24) || '0',
    apaarId: trimBounded(marksheet.apaarId, 32),
    studentName: trimBounded(marksheet.studentName, FIELD_LIMITS.MAX_NAME_LEN) || 'Unnamed Student',
    motherName: trimBounded(marksheet.motherName, FIELD_LIMITS.MAX_NAME_LEN),
    fatherName: trimBounded(marksheet.fatherName, FIELD_LIMITS.MAX_NAME_LEN),
    dob: trimBounded(marksheet.dob, 24),
    gender: normalizeGender(marksheet.gender),
    area: normalizeArea(marksheet.area),
    category: normalizeCategory(marksheet.category),
    bloodGroup: trimBounded(marksheet.bloodGroup, 16),
    contactNo: trimBounded(marksheet.contactNo, 24),
    address: trimBounded(marksheet.address, FIELD_LIMITS.MAX_ADDRESS_LEN),
    houseName: trimBounded(marksheet.houseName, 40),
    currentClass: trimBounded(marksheet.className, 24) || 'VIII',
    section: trimBounded(marksheet.section, 8) || 'A',
    wing,
    stream: trimBounded(marksheet.stream, 32),
    photoDataUrl: (marksheet.photoDataUrl || '').slice(0, FIELD_LIMITS.MAX_PHOTO_LEN),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };

  const wingExtras = {
    mathsLevel: normalizeMathsLevel(marksheet.wingExtras?.mathsLevel),
    baglessVacation: marksheet.wingExtras?.baglessVacation === 'NO' ? 'NO' : 'YES',
    baglessSchool: marksheet.wingExtras?.baglessSchool === 'NO' ? 'NO' : 'YES',
    sewaT1: trimBounded(marksheet.wingExtras?.sewaT1 || 'A', 8) || 'A',
    sewaT2: trimBounded(marksheet.wingExtras?.sewaT2 || 'A', 8) || 'A',
    artT1: trimBounded(marksheet.wingExtras?.artT1 || 'A', 8) || 'A',
    artT2: trimBounded(marksheet.wingExtras?.artT2 || 'A', 8) || 'A',
    hpeT1: trimBounded(marksheet.wingExtras?.hpeT1 || 'A', 8) || 'A',
    hpeT2: trimBounded(marksheet.wingExtras?.hpeT2 || 'A', 8) || 'A',
    generalStudiesGrade: trimBounded(marksheet.wingExtras?.generalStudiesGrade || 'A1', 8) || 'A1',
  };

  const rawSession = trimBounded(marksheet.academicSession, 16) || '2025-26';
  const academicSession = rawSession.length >= 4 ? rawSession : '2025-26';
  const maxMarks = Math.min(2000, Math.max(0, safeFinite(summary.maxMarks, 0)));
  const obtainedMarks = Math.min(2000, Math.max(0, safeFinite(summary.obtainedMarks, 0)));
  const overallPercentage = Math.min(
    100,
    Math.max(0, safeFinite(summary.overallPercentage, 0))
  );
  const overallGrade = trimBounded(summary.overallGrade, 8) || 'E';
  const status = marksheet.status === 'finalized' ? ('finalized' as const) : ('draft' as const);

  const marksheetCommon = {
    academicSession,
    wing,
    stream: studentCommon.stream,
    className: studentCommon.currentClass,
    section: studentCommon.section,
    rollNo: studentCommon.rollNo,
    apaarId: studentCommon.apaarId,
    studentName: studentCommon.studentName,
    motherName: studentCommon.motherName,
    fatherName: studentCommon.fatherName,
    dob: studentCommon.dob,
    gender: studentCommon.gender,
    area: studentCommon.area,
    category: studentCommon.category,
    bloodGroup: studentCommon.bloodGroup,
    contactNo: studentCommon.contactNo,
    address: studentCommon.address,
    houseName: studentCommon.houseName,
    photoDataUrl: studentCommon.photoDataUrl,
    scholasticSubjects: boundedScholastic,
    activitySubjects: boundedActivities,
    coScholastic: {
      term1Community: normalizeCoGrade(marksheet.coScholastic?.term1Community),
      term1Discipline: normalizeCoGrade(marksheet.coScholastic?.term1Discipline),
      term2Community: normalizeCoGrade(marksheet.coScholastic?.term2Community),
      term2Discipline: normalizeCoGrade(marksheet.coScholastic?.term2Discipline),
    },
    wingExtras,
    outstandingAchievement: trimBounded(
      marksheet.outstandingAchievement,
      FIELD_LIMITS.MAX_ACHIEVEMENT_LEN
    ),
    resultText: trimBounded(
      marksheet.resultText || summary.recommendedResultText,
      FIELD_LIMITS.MAX_RESULT_LEN
    ),
    issueDate: trimBounded(marksheet.issueDate, 24),
    attendance: {
      term1WorkingDays: Math.max(0, safeFinite(marksheet.attendance?.term1WorkingDays, 0)),
      term1Attended: Math.max(0, safeFinite(marksheet.attendance?.term1Attended, 0)),
      term2WorkingDays: Math.max(0, safeFinite(marksheet.attendance?.term2WorkingDays, 0)),
      term2Attended: Math.max(0, safeFinite(marksheet.attendance?.term2Attended, 0)),
    },
    maxMarks,
    obtainedMarks,
    overallPercentage,
    overallGrade,
    teacherSignatureUrl: (marksheet.teacherSignatureUrl || '').slice(0, FIELD_LIMITS.MAX_SIG_LEN),
    principalSignatureUrl: (marksheet.principalSignatureUrl || '').slice(
      0,
      FIELD_LIMITS.MAX_SIG_LEN
    ),
    status,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };

  const digest = computeCertificateDigest(
    { ...marksheet, id: marksheetId, studentId },
    summary
  );
  const verPayload = {
    certId: marksheetId,
    rollNo: studentCommon.rollNo,
    academicSession: marksheetCommon.academicSession,
    className: marksheetCommon.className,
    section: marksheetCommon.section,
    maxMarks,
    obtainedMarks,
    overallGrade,
    digest: trimBounded(digest, 32) || 'NV-000000000000',
    status,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };

  return { studentId, marksheetId, summary, studentCommon, marksheetCommon, verPayload };
}

export async function saveStudentOnly(
  student: Omit<StudentRecord, 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>,
  uid: string
): Promise<string> {
  const id = sanitizeId(student.id || `stu_${Date.now()}`);
  const ref = doc(db, 'students', id);
  const wing = student.wing ?? getWingForClass(student.currentClass);
  try {
    const existing = await getDoc(ref);
    const common = {
      rollNo: trimBounded(student.rollNo, 24) || '0',
      apaarId: trimBounded(student.apaarId, 32),
      studentName: trimBounded(student.studentName, FIELD_LIMITS.MAX_NAME_LEN) || 'Unnamed Student',
      motherName: trimBounded(student.motherName, FIELD_LIMITS.MAX_NAME_LEN),
      fatherName: trimBounded(student.fatherName, FIELD_LIMITS.MAX_NAME_LEN),
      dob: trimBounded(student.dob, 24),
      gender: normalizeGender(student.gender),
      area: normalizeArea(student.area),
      category: normalizeCategory(student.category),
      bloodGroup: trimBounded(student.bloodGroup, 16),
      contactNo: trimBounded(student.contactNo, 24),
      address: trimBounded(student.address, FIELD_LIMITS.MAX_ADDRESS_LEN),
      houseName: trimBounded(student.houseName, 40),
      currentClass: trimBounded(student.currentClass, 24) || 'VIII',
      section: trimBounded(student.section, 8) || 'A',
      wing,
      stream: trimBounded(student.stream, 32),
      photoDataUrl: (student.photoDataUrl || '').slice(0, FIELD_LIMITS.MAX_PHOTO_LEN),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(ref, common);
    } else {
      await setDoc(ref, {
        ...common,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `students/${id}`);
  }
}

function auditMarksheetCreatePayload(
  msCommon: ReturnType<typeof buildSanitizedPayloads>['marksheetCommon'],
  marksheetId: string,
  studentId: string,
  uid: string
) {
  const fullKeys = [
    ...Object.keys(msCommon),
    'studentId',
    'createdBy',
    'createdAt',
  ];
  const requiredKeys = [
    'studentId', 'academicSession', 'className', 'section', 'rollNo',
    'apaarId', 'studentName', 'motherName', 'fatherName', 'dob',
    'houseName', 'photoDataUrl', 'scholasticSubjects', 'activitySubjects',
    'coScholastic', 'outstandingAchievement', 'resultText', 'issueDate',
    'attendance', 'maxMarks', 'obtainedMarks', 'overallPercentage',
    'overallGrade', 'teacherSignatureUrl', 'principalSignatureUrl',
    'status', 'createdBy', 'updatedBy', 'createdAt', 'updatedAt',
  ];
  const allowedKeys = new Set([
    'studentId', 'academicSession', 'wing', 'stream', 'className', 'section', 'rollNo',
    'apaarId', 'studentName', 'motherName', 'fatherName', 'dob', 'gender',
    'area', 'category', 'bloodGroup', 'contactNo', 'address',
    'houseName', 'photoDataUrl', 'scholasticSubjects', 'activitySubjects',
    'coScholastic', 'wingExtras', 'outstandingAchievement', 'resultText', 'issueDate',
    'attendance', 'maxMarks', 'obtainedMarks', 'overallPercentage',
    'overallGrade', 'teacherSignatureUrl', 'principalSignatureUrl',
    'status', 'createdBy', 'updatedBy', 'createdAt', 'updatedAt',
  ]);
  const failedChecks: string[] = [];
  const idRx = /^[a-zA-Z0-9_-]+$/;
  const isIdOk = (v: string) => v.length >= 1 && v.length <= 128 && idRx.test(v);
  if (!isIdOk(marksheetId)) failedChecks.push('marksheetId');
  if (!isIdOk(studentId)) failedChecks.push('studentId');
  if (!isIdOk(uid)) failedChecks.push('uid');
  for (const rk of requiredKeys) {
    if (!fullKeys.includes(rk)) failedChecks.push(`missing:${rk}`);
  }
  for (const fk of fullKeys) {
    if (!allowedKeys.has(fk)) failedChecks.push(`extra:${fk}`);
  }
  if (msCommon.academicSession.length < 4 || msCommon.academicSession.length > 16) failedChecks.push('academicSession');
  if (!['middle', 'secondary', 'senior_secondary'].includes(msCommon.wing)) failedChecks.push('wing');
  if (msCommon.stream.length > 32) failedChecks.push('stream');
  if (msCommon.className.length < 1 || msCommon.className.length > 24) failedChecks.push('className');
  if (msCommon.section.length < 1 || msCommon.section.length > 8) failedChecks.push('section');
  if (msCommon.rollNo.length < 1 || msCommon.rollNo.length > 24) failedChecks.push('rollNo');
  if (msCommon.apaarId.length > 32) failedChecks.push('apaarId');
  if (msCommon.studentName.length < 1 || msCommon.studentName.length > 120) failedChecks.push('studentName');
  if (msCommon.motherName.length > 120) failedChecks.push('motherName');
  if (msCommon.fatherName.length > 120) failedChecks.push('fatherName');
  if (msCommon.dob.length > 24) failedChecks.push('dob');
  if (!['', 'Male', 'Female'].includes(msCommon.gender)) failedChecks.push('gender');
  if (!['', 'RURAL', 'URBAN'].includes(msCommon.area)) failedChecks.push('area');
  if (!['', 'GEN', 'OBC', 'SC', 'ST'].includes(msCommon.category)) failedChecks.push('category');
  if (msCommon.bloodGroup.length > 16) failedChecks.push('bloodGroup');
  if (msCommon.contactNo.length > 24) failedChecks.push('contactNo');
  if (msCommon.address.length > 220) failedChecks.push('address');
  if (msCommon.houseName.length > 40) failedChecks.push('houseName');
  if (msCommon.photoDataUrl.length > 160000) failedChecks.push('photoDataUrl');
  if (
    !Array.isArray(msCommon.scholasticSubjects) ||
    msCommon.scholasticSubjects.length < 1 ||
    msCommon.scholasticSubjects.length > 12 ||
    typeof msCommon.scholasticSubjects[0] !== 'object' ||
    msCommon.scholasticSubjects[0] === null
  ) {
    failedChecks.push('scholasticSubjects');
  }
  if (
    !Array.isArray(msCommon.activitySubjects) ||
    msCommon.activitySubjects.length > 8 ||
    (msCommon.activitySubjects.length > 0 &&
      (typeof msCommon.activitySubjects[0] !== 'object' || msCommon.activitySubjects[0] === null))
  ) {
    failedChecks.push('activitySubjects');
  }
  const coKeys = Object.keys(msCommon.coScholastic).sort().join(',');
  if (coKeys !== 'term1Community,term1Discipline,term2Community,term2Discipline') failedChecks.push('coScholastic');
  const attKeys = Object.keys(msCommon.attendance).sort().join(',');
  if (attKeys !== 'term1Attended,term1WorkingDays,term2Attended,term2WorkingDays') failedChecks.push('attendance');
  const we = msCommon.wingExtras;
  const weAllowed = new Set([
    'mathsLevel', 'baglessVacation', 'baglessSchool',
    'sewaT1', 'sewaT2', 'artT1', 'artT2',
    'hpeT1', 'hpeT2', 'generalStudiesGrade',
  ]);
  for (const k of Object.keys(we)) {
    if (!weAllowed.has(k)) failedChecks.push(`wingExtras_extra:${k}`);
  }
  if (!['', 'STANDARD', 'BASIC'].includes(we.mathsLevel)) failedChecks.push('wingExtras.mathsLevel');
  if (!['YES', 'NO'].includes(we.baglessVacation)) failedChecks.push('wingExtras.baglessVacation');
  if (!['YES', 'NO'].includes(we.baglessSchool)) failedChecks.push('wingExtras.baglessSchool');
  for (const gk of ['sewaT1', 'sewaT2', 'artT1', 'artT2', 'hpeT1', 'hpeT2', 'generalStudiesGrade'] as const) {
    if (typeof we[gk] !== 'string' || we[gk].length > 8) failedChecks.push(`wingExtras.${gk}`);
  }
  if (msCommon.outstandingAchievement.length > 400) failedChecks.push('outstandingAchievement');
  if (msCommon.resultText.length > 120) failedChecks.push('resultText');
  if (msCommon.issueDate.length > 24) failedChecks.push('issueDate');
  if (!Number.isFinite(msCommon.maxMarks) || msCommon.maxMarks < 0 || msCommon.maxMarks > 2000) failedChecks.push('maxMarks');
  if (!Number.isFinite(msCommon.obtainedMarks) || msCommon.obtainedMarks < 0 || msCommon.obtainedMarks > 2000) failedChecks.push('obtainedMarks');
  if (!Number.isFinite(msCommon.overallPercentage) || msCommon.overallPercentage < 0 || msCommon.overallPercentage > 100) failedChecks.push('overallPercentage');
  if (msCommon.overallGrade.length < 1 || msCommon.overallGrade.length > 8) failedChecks.push('overallGrade');
  if (msCommon.teacherSignatureUrl.length > 120000) failedChecks.push('teacherSignatureUrl');
  if (msCommon.principalSignatureUrl.length > 120000) failedChecks.push('principalSignatureUrl');
  if (!['draft', 'finalized'].includes(msCommon.status)) failedChecks.push('status');

  return {
    failedChecks,
    docKeysCount: fullKeys.length,
    wingExtras: msCommon.wingExtras,
    coScholastic: msCommon.coScholastic,
    attendance: msCommon.attendance,
    resultTextLen: msCommon.resultText.length,
    issueDateLen: msCommon.issueDate.length,
    achievementLen: msCommon.outstandingAchievement.length,
    tSigLen: msCommon.teacherSignatureUrl.length,
    pSigLen: msCommon.principalSignatureUrl.length,
    photoLen: msCommon.photoDataUrl.length,
  };
}

export async function saveMarksheetWithStudent(
  marksheet: MarksheetRecord,
  uid: string
): Promise<{ studentId: string; marksheetId: string }> {
  const { studentId, marksheetId, studentCommon, marksheetCommon, verPayload } =
    buildSanitizedPayloads(marksheet, uid);

  const studentRef = doc(db, 'students', studentId);
  const msRef = doc(db, 'marksheets', marksheetId);
  const verRef = doc(db, 'certificate_verifications', marksheetId);

  let studentExists = false;
  try {
    const studentSnap = await getDoc(studentRef);
    studentExists = studentSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `students/${studentId}`);
  }

  try {
    if (studentExists) {
      await updateDoc(studentRef, studentCommon);
    } else {
      await setDoc(studentRef, {
        ...studentCommon,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      studentExists ? OperationType.UPDATE : OperationType.CREATE,
      `students/${studentId}`
    );
  }

  let msExists = false;
  try {
    const msSnap = await getDoc(msRef);
    msExists = msSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `marksheets/${marksheetId}`);
  }

  try {
    if (msExists) {
      await updateDoc(msRef, marksheetCommon);
    } else {
      await setDoc(msRef, {
        ...marksheetCommon,
        studentId,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    console.error('Marksheet write diagnostic:', {
      op: msExists ? 'update' : 'create',
      marksheetId,
      studentId,
      wing: marksheetCommon.wing,
      className: marksheetCommon.className,
      section: marksheetCommon.section,
      academicSession: marksheetCommon.academicSession,
      status: marksheetCommon.status,
      scholasticCount: marksheetCommon.scholasticSubjects.length,
      activityCount: marksheetCommon.activitySubjects.length,
      maxMarks: marksheetCommon.maxMarks,
      obtainedMarks: marksheetCommon.obtainedMarks,
      overallPercentage: marksheetCommon.overallPercentage,
      overallGrade: marksheetCommon.overallGrade,
      audit: auditMarksheetCreatePayload(marksheetCommon, marksheetId, studentId, uid),
    });
    handleFirestoreError(
      error,
      msExists ? OperationType.UPDATE : OperationType.CREATE,
      `marksheets/${marksheetId}`
    );
  }

  let verExists = false;
  try {
    const verSnap = await getDoc(verRef);
    verExists = verSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `certificate_verifications/${marksheetId}`);
  }

  try {
    if (verExists) {
      await updateDoc(verRef, verPayload);
    } else {
      await setDoc(verRef, verPayload);
    }
  } catch (error) {
    handleFirestoreError(
      error,
      verExists ? OperationType.UPDATE : OperationType.CREATE,
      `certificate_verifications/${marksheetId}`
    );
  }

  return { studentId, marksheetId };
}

export async function saveBulkMarksheetsWithStudents(
  records: MarksheetRecord[],
  uid: string,
  _existingMarksheetIds?: Set<string>,
  _existingStudentIds?: Set<string>
): Promise<MarksheetRecord[]> {
  if (records.length === 0) return [];
  const preparedAll = records.map((rec) => ({
    rec,
    payload: buildSanitizedPayloads(rec, uid),
  }));

  // Group into conflict-free parallel waves of up to 4 records.
  // Each record writes student -> marksheet -> certificate_verification sequentially
  // so exists() checks on parent documents are guaranteed satisfied on Firestore Enterprise Edition.
  const WAVE_SIZE = 4;
  const waves: (typeof preparedAll)[] = [];
  let currentWave: typeof preparedAll = [];
  let waveStudents = new Set<string>();
  let waveMarksheets = new Set<string>();

  for (const item of preparedAll) {
    if (
      currentWave.length >= WAVE_SIZE ||
      waveStudents.has(item.payload.studentId) ||
      waveMarksheets.has(item.payload.marksheetId)
    ) {
      waves.push(currentWave);
      currentWave = [];
      waveStudents = new Set<string>();
      waveMarksheets = new Set<string>();
    }
    currentWave.push(item);
    waveStudents.add(item.payload.studentId);
    waveMarksheets.add(item.payload.marksheetId);
  }
  if (currentWave.length > 0) {
    waves.push(currentWave);
  }

  const saved: MarksheetRecord[] = [];

  for (const wave of waves) {
    const waveResults = await Promise.all(
      wave.map(async ({ rec, payload }) => {
        const studentRef = doc(db, 'students', payload.studentId);
        const msRef = doc(db, 'marksheets', payload.marksheetId);
        const verRef = doc(db, 'certificate_verifications', payload.marksheetId);

        let stuExists = false;
        try {
          const stuSnap = await getDoc(studentRef);
          stuExists = stuSnap.exists();
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, `students/${payload.studentId}`);
        }

        try {
          if (stuExists) {
            await updateDoc(studentRef, payload.studentCommon);
          } else {
            await setDoc(studentRef, {
              ...payload.studentCommon,
              createdBy: uid,
              createdAt: serverTimestamp(),
            });
          }
        } catch (error) {
          handleFirestoreError(
            error,
            stuExists ? OperationType.UPDATE : OperationType.CREATE,
            `students/${payload.studentId}`
          );
        }

        let msExists = false;
        try {
          const msSnap = await getDoc(msRef);
          msExists = msSnap.exists();
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, `marksheets/${payload.marksheetId}`);
        }

        try {
          if (msExists) {
            await updateDoc(msRef, payload.marksheetCommon);
          } else {
            await setDoc(msRef, {
              ...payload.marksheetCommon,
              studentId: payload.studentId,
              createdBy: uid,
              createdAt: serverTimestamp(),
            });
          }
        } catch (error) {
          console.error('Bulk marksheet write diagnostic:', {
            op: msExists ? 'update' : 'create',
            marksheetId: payload.marksheetId,
            studentId: payload.studentId,
            wing: payload.marksheetCommon.wing,
            className: payload.marksheetCommon.className,
            section: payload.marksheetCommon.section,
            academicSession: payload.marksheetCommon.academicSession,
            status: payload.marksheetCommon.status,
            scholasticCount: payload.marksheetCommon.scholasticSubjects.length,
            activityCount: payload.marksheetCommon.activitySubjects.length,
            maxMarks: payload.marksheetCommon.maxMarks,
            obtainedMarks: payload.marksheetCommon.obtainedMarks,
            overallPercentage: payload.marksheetCommon.overallPercentage,
            overallGrade: payload.marksheetCommon.overallGrade,
            audit: auditMarksheetCreatePayload(
              payload.marksheetCommon,
              payload.marksheetId,
              payload.studentId,
              uid
            ),
          });
          handleFirestoreError(
            error,
            msExists ? OperationType.UPDATE : OperationType.CREATE,
            `marksheets/${payload.marksheetId}`
          );
        }

        let verExists = false;
        try {
          const verSnap = await getDoc(verRef);
          verExists = verSnap.exists();
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.GET,
            `certificate_verifications/${payload.marksheetId}`
          );
        }

        try {
          if (verExists) {
            await updateDoc(verRef, payload.verPayload);
          } else {
            await setDoc(verRef, payload.verPayload);
          }
        } catch (error) {
          handleFirestoreError(
            error,
            verExists ? OperationType.UPDATE : OperationType.CREATE,
            `certificate_verifications/${payload.marksheetId}`
          );
        }

        return {
          ...rec,
          id: payload.marksheetId,
          studentId: payload.studentId,
          wing: payload.summary.wing,
          maxMarks: payload.marksheetCommon.maxMarks,
          obtainedMarks: payload.marksheetCommon.obtainedMarks,
          overallPercentage: payload.marksheetCommon.overallPercentage,
          overallGrade: payload.marksheetCommon.overallGrade,
        };
      })
    );

    saved.push(...waveResults);
  }

  return saved;
}

export async function fetchCertificateVerification(
  certId: string
): Promise<CertificateVerificationDoc | null> {
  const cleanId = sanitizeId(certId);
  try {
    const snap = await getDoc(doc(db, 'certificate_verifications', cleanId));
    if (!snap.exists()) return null;
    return snap.data() as CertificateVerificationDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `certificate_verifications/${cleanId}`);
  }
}

export async function fetchMarksheetById(
  marksheetId: string
): Promise<MarksheetRecord | null> {
  const cleanId = sanitizeId(marksheetId);
  try {
    const snap = await getDoc(doc(db, 'marksheets', cleanId));
    if (!snap.exists()) return null;
    return { ...(snap.data() as Omit<MarksheetRecord, 'id'>), id: snap.id };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `marksheets/${cleanId}`);
  }
}

export async function deleteMarksheetRecord(marksheetId: string): Promise<void> {
  try {
    const verRef = doc(db, 'certificate_verifications', marksheetId);
    const verSnap = await getDoc(verRef);
    const batch = writeBatch(db);
    batch.delete(doc(db, 'marksheets', marksheetId));
    if (verSnap.exists()) {
      batch.delete(verRef);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `marksheets/${marksheetId}`);
  }
}

export async function deleteStudentRecord(studentId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'students', studentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `students/${studentId}`);
  }
}

export function compressImageToDataUrl(
  file: File,
  maxWidth = 320,
  maxChars = 110000
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        let quality = 0.85;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > maxChars && quality > 0.3) {
          quality -= 0.15;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(dataUrl.slice(0, maxChars));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
