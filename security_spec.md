# Security Specification — Tavana Studio

## Data Invariants
1. A `UserAccount` document at `/users/{userId}` can only be read, created, updated, or deleted by the matching authenticated user (`request.auth.uid == userId`). Cross-user `list` queries are denied.
2. A `SavedBeautyProfile` document at `/users/{userId}/profiles/{profileId}` requires the parent `/users/{userId}` owner match (`request.auth.uid == userId`) and `ownerId == request.auth.uid`.
3. `createdAt`, `uid`, and `ownerId` are immutable after creation; timestamps must match `request.time`.
4. Only Google-verified accounts (`email_verified == true`) or SMS-verified phone accounts (`sign_in_provider == 'phone'`) may write data.
5. All string fields enforce explicit `.size()` bounds; `params` map is strictly bounded to avoid oversized documents.

## Representative Rejected Payloads
- Unauthenticated read/write to `/users/{uid}` or `/users/{uid}/profiles/{id}`
- Shadow field injection (`isAdmin: true`, `role: 'admin'`) on `create` or `update`
- Cross-user `get` or `list` on another user's `/users/{otherUid}/profiles`
- Forged `ownerId` / `uid` differing from `request.auth.uid`
- Invalid Iranian phone pattern (e.g. `12345`)
- Oversized `name` (>80 chars) or poisoned document ID (>128 chars or special chars)
- Client-spoofed `createdAt` or `updatedAt` timestamp differing from `request.time`
- Changing immutable `createdAt` or `ownerId` during `update`
