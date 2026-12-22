# ClassPulse AI — Firestore Security Specification

## 1. Data Invariants
1. No PII (`email`, `phone`, `address`) or raw biometric media is stored in Firestore.
2. Every document in `/users/{userId}` and `/users/{userId}/sessions/{sessionId}` requires an authenticated, email-verified user (`request.auth != null && request.auth.token.email_verified == true`).
3. Strict tenant isolation: a user can only read, list, create, update, or delete documents where `request.auth.uid == userId` and `ownerId == request.auth.uid`.
4. `ownerId` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. Every ID path variable matches `^[a-zA-Z0-9_\-]+$` with length <= 128.
6. Strict allowlist (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update) blocks shadow fields.
7. Arrays (`students`, `timeline`) are capped (`<= 60`, `<= 48`) and type-guarded.

## 2. The "Dirty Dozen" Payloads (All Must Return `PERMISSION_DENIED`)
1. Unauthenticated read of `/users/alice/sessions/sess-1`.
2. Unverified email user writing `/users/alice` (`email_verified: false`).
3. Cross-user read: `bob` reading `/users/alice/sessions/sess-1`.
4. Identity spoofing on create: `alice` creating `/users/alice/sessions/s1` with `ownerId: "bob"`.
5. Shadow field injection on create: adding `isAdmin: true` to `/users/alice`.
6. Shadow field injection on update: adding `role: "superadmin"` to `/users/alice/sessions/s1`.
7. Immortal field tampering: modifying `ownerId` or `createdAt` during an update.
8. Client timestamp spoofing: setting `createdAt` or `updatedAt` to a past client date instead of `request.time`.
9. Path poisoning: document ID containing spaces, slashes, or >128 chars.
10. Oversized string DoS: `notes` length > 1000 or `title` length > 120.
11. Unbounded list DoS: `students` array with 61+ entries or `timeline` with 49+ entries.
12. Invalid value poisoning: `durationMinutes: 9999`, `quizScore: 100`, or non-map `weights`.
