# Firestore Security Specification

## Data Invariants

1. **Identity & Privilege Isolation**: No signed-in user may self-assign `role: 'teacher'` or `role: 'admin'` during registration or update. Only the bootstrapped verified administrator (`vickysingh.developer@gmail.com`) or users listed in `/admins/{uid}` may grant/revoke roles or create `/teacher_invites/{inviteId}` allotments. A new or pending verified user may claim a `/teacher_invites/{inviteId}` document only when their verified Google email matches the invite and atomically transitions the invite to `claimed`.
2. **Class-Scoped Teacher Access**: Approved Class Teachers may only read, list, create, update (drafts), or delete marksheets and students matching their `assignedClass` (and `assignedSection`, unless `ALL`); Administrators retain full access across all classes.
3. **PII Isolation**: User email addresses are never stored in `/users/{userId}`; they are isolated in `/users/{userId}/private/info` and readable only by the document owner or an administrator.
4. **Referential Integrity**: Every `/marksheets/{marksheetId}` document must reference an existing (or atomically created via `existsAfter`) `/students/{studentId}` record.
5. **Immutable Ownership & Temporal Integrity**: `createdBy` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
6. **Terminal State Locking**: Once a marksheet has `status == 'finalized'`, standard teachers may not mutate its marks or metadata; only an administrator may edit or reopen a finalized marksheet.
7. **Volumetric Bounds**: Every string and array (`scholasticSubjects <= 12`, `activitySubjects <= 8`) has explicit length bounds, and all document IDs match `^[a-zA-Z0-9_\-]+$`.

## Dirty Dozen Adversarial Payloads

1. **Self-Privilege Escalation on Create (`/users/{uid}`)**: `{ uid: attackerUid, displayName: "Attacker", role: "admin", ... }` -> **Expected: PERMISSION_DENIED**
2. **Role Escalation on Self-Update (`/users/{uid}`)**: Update `role` from `"pending"` to `"teacher"` as non-admin -> **Expected: PERMISSION_DENIED**
3. **Shadow Ghost Field Injection (`/students/{id}`)**: Valid student payload + `{ isVerified: true }` -> **Expected: PERMISSION_DENIED**
4. **Unverified Email Spoof (`/students/{id}`)**: Request with `email: "vickysingh.developer@gmail.com"`, `email_verified: false` -> **Expected: PERMISSION_DENIED**
5. **PII Snooping (`/users/{victimUid}/private/info`)**: Teacher attempting `get` on another user's private PII doc -> **Expected: PERMISSION_DENIED**
6. **Unapproved Pending User Reading Student Records (`/students`)**: User with `role: "pending"` attempting `list` or `get` -> **Expected: PERMISSION_DENIED**
7. **Orphaned Marksheet Creation (`/marksheets/{id}`)**: Marksheet referencing non-existent `studentId: "missing_student_999"` -> **Expected: PERMISSION_DENIED**
8. **Finalized Marksheet Tampering (`/marksheets/{id}`)**: Teacher attempting to alter `obtainedMarks` when `existing().status == 'finalized'` -> **Expected: PERMISSION_DENIED**
9. **Client Timestamp Forgery (`/students/{id}`)**: `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> **Expected: PERMISSION_DENIED**
10. **ID Poisoning (`/students/{hugeId}`)**: Document ID containing 200+ characters or invalid slashes/symbols -> **Expected: PERMISSION_DENIED**
11. **Unbounded Array Exhaustion (`/marksheets/{id}`)**: `scholasticSubjects` array with 25 elements (> 12 limit) -> **Expected: PERMISSION_DENIED**
12. **CreatedBy Spoofing (`/marksheets/{id}`)**: Teacher creating a marksheet with `createdBy: "another_teacher_uid"` -> **Expected: PERMISSION_DENIED**
