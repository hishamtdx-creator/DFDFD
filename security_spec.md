# Security Specification — DON'T GET CAUGHT!

## 1. Data Invariants
1. **Owner-Only Private Profile (`/users/{userId}`)**: Only the authenticated, email-verified user whose `request.auth.uid == userId` may read, create, or update their profile. Listing `/users` is forbidden.
2. **PII Isolation (`/leaderboard/{userId}`)**: Public leaderboard documents contain only `uid`, `displayName`, `escapes`, `bestTimeSec`, `highestLevel`, and `updatedAt`. Email or private fields are strictly rejected by `hasOnly(...)`.
3. **Immutable Match History (`/matchHistory/{matchId}`)**: Match records require an existing `/users/{uid}` parent profile, belong solely to `request.auth.uid`, enforce `allow list` against `resource.data.uid == request.auth.uid`, enforce `playersCount` in `1..8`, and cannot be updated or deleted once created.
4. **Unique Username Registry (`/usernames/{usernameLower}`)**: Enforces globally unique survivor usernames (3–20 lowercase alphanumeric/underscore/hyphen characters). Signed-in users may check availability via `get`; listing `/usernames` is forbidden; creating a claim requires verified auth, `incoming().uid == request.auth.uid`, and `!exists(...)`; updates are forbidden; only the owning user may delete their claim when renaming.
5. **Temporal & Identity Integrity**: `createdAt` and `updatedAt` must equal `request.time`; `uid` and `createdAt` are immutable after creation; all document IDs match `^[a-zA-Z0-9_\-]+$` with length <= 128.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Identity Spoofing on Profile Create**: Create `/users/victim_uid` while signed in as `attacker_uid`.
2. **Shadow Field Injection on Profile**: Update `/users/{uid}` with extra field `isAdmin: true`.
3. **Unverified Email Write**: Attempt create on `/users/{uid}` with `email_verified: false`.
4. **ID Poisoning**: Create `/matchHistory/../../admin$bad!id` with invalid characters or >128 chars.
5. **Immutable Timestamp Tampering**: Update `/users/{uid}` modifying `createdAt` or passing client timestamp instead of `request.time`.
6. **Value Poisoning on Display Name**: Update `displayName` to a 500-character string or empty 1-character string.
7. **PII Leak Attempt**: `get` on `/users/other_user_id` or `list` on `/users` or `list` on `/usernames`.
8. **Out-of-Bounds Level/Player Injection**: Write `highestLevel: 99` on `/users/{uid}` or `playersCount: 9` on `/matchHistory/{matchId}`.
9. **Leaderboard PII Injection**: Create `/leaderboard/{uid}` containing `email: "leak@example.com"`.
10. **Orphaned Match Record**: Create `/matchHistory/{matchId}` when `/users/{uid}` does not exist.
11. **Terminal Match Record Mutation**: Attempt `update` or `delete` on an existing `/matchHistory/{matchId}` to change `outcome` from `caught` to `escaped`.
12. **Username Hijacking / Cross-User Scraping**: Attempt `create` on `/usernames/{taken}` owned by another UID, `delete` another user's `/usernames/{name}`, or `list` `/matchHistory` without filtering `uid == request.auth.uid`.
