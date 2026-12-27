# Security Specification & Threat Model

## 1. Data Invariants
- Every user profile (`/users/{userId}`), private PII doc (`/users/{userId}/private/{docId}`), career save (`/users/{userId}/careers/{careerId}`), and world chunk (`/users/{userId}/careers/{careerId}/worldChunks/{chunkId}`) belongs strictly to `userId == request.auth.uid`.
- Verified authentication (`request.auth.token.email_verified == true`) is required for all read/write operations on user data, leaderboard writes, and multiplayer `/matchRooms`.
- PII (`email`) is isolated in `/users/{userId}/private/info` and never placed on `/users/{userId}`, `/leaderboard/{userId}`, or `/matchRooms/{roomId}`.
- Timestamps (`createdAt`, `updatedAt`) must equal `request.time`.
- `uid`, `ownerId`, `roomCode`, and `hostUid` are immutable after creation.
- All document IDs are validated against `^[a-zA-Z0-9_\-]+$` with max length 128.
- Online 1v1 Match Rooms (`/matchRooms/{roomId}`) isolate host authoritative state (`/live/hostState`, writable ONLY by `hostUid`) from guest controls (`/live/guestInput`, writable ONLY by `guestUid`), and isolate custom Career Mode rosters (`/rosters/host` and `/rosters/guest`) per owner.
- Terminal lock: once a match room reaches `status == 'finished'`, no further updates are permitted on the room document.

## 2. Adversarial "Dirty Dozen" Scenarios (Verified Denied)
1. Unauthenticated read/write to `/users/{uid}` or `/matchRooms/{roomId}` -> DENIED.
2. Unverified email (`email_verified: false`) writing to `/users/{uid}/careers/{cid}` or creating a `/matchRooms` room -> DENIED.
3. Cross-user read/write (`uidA` accessing `uidB`'s career or private info) -> DENIED.
4. Ghost field injection (`isAdmin: true`, `role: 'admin'`) on `/users/{uid}`, `/leaderboard/{uid}`, or `/matchRooms/{roomId}` -> DENIED by `hasOnly(...)`.
5. Oversized ID poisoning (>128 chars or invalid chars) -> DENIED by `isValidId()`.
6. Spoofed timestamp (`updatedAt: "2020-01-01"`) -> DENIED by `== request.time`.
7. Ownership hijack (`ownerId` or `hostUid` mutated on update) -> DENIED by immutability checks.
8. Unbounded array injection (`specialCards.size() > 120`, `inbox.size() > 100`, or `p.size() > 66` in `hostState`) -> DENIED by size guards.
9. Orphaned world chunk creation without existing parent career doc -> DENIED by `exists(...)`.
10. Leaderboard spoofing (writing entry under someone else's `uid` or negative wins/trophies) -> DENIED.
11. `list` query scraping on `/users` or reading `/matchRooms/{roomId}/live/*` and `/chat/*` by non-participants -> DENIED.
12. Guest overwriting `hostState` / score or Host forging `guestInput` or mutating a `finished` match room -> DENIED.
