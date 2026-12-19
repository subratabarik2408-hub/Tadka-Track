# TadkaTrack Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/kitchens/{userId}` and its subcollections (`ingredients`, `menuItems`, `salesLogs`, `billPurchases`) must belong to `request.auth.uid == userId` and `data.ownerId == request.auth.uid` with `request.auth.token.email_verified == true`.
2. **Master Gate**: Subcollection single-document writes and reads verify the parent `/kitchens/{userId}` document exists and is owned by `request.auth.uid`.
3. **Human-in-the-Loop Confirmation**: `salesLogs` and `billPurchases` documents must have `confirmedByOwner == true` on creation (no unconfirmed AI drafts can be written directly).
4. **Immutable Audit History**: `salesLogs` and `billPurchases` are append-only/deletable by owner, not silently mutated; `createdAt` and `ownerId` are immutable on updatable collections (`kitchens`, `ingredients`, `menuItems`).
5. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`.
6. **Bounded Payloads**: All IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), all strings have strict `.size()` limits, and all arrays have strict `.size()` bounds.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read/write**: `auth == null` attempting `get` or `create` on `/kitchens/u1/ingredients/i1`.
2. **Unverified email spoof**: `auth.uid == 'u1'` with `email_verified == false` attempting `create` on `/kitchens/u1`.
3. **Cross-tenant UID spoofing**: `auth.uid == 'u2'` attempting to write `/kitchens/u1/ingredients/i1` with `ownerId: 'u2'`.
4. **OwnerId hijack inside owned path**: `auth.uid == 'u1'` attempting to create `/kitchens/u1/ingredients/i1` with `ownerId: 'u2'`.
5. **Shadow field injection**: Creating an `Ingredient` with an extra ghost field `{ ..., isAdmin: true }`.
6. **Unconfirmed AI auto-save**: Creating a `SalesLog` with `confirmedByOwner: false`.
7. **Orphaned subcollection write**: Writing `/kitchens/u1/ingredients/i1` before `/kitchens/u1` exists.
8. **ID Poisoning**: Creating `/kitchens/u1/ingredients/bad$id..with.chars` or a 500-char document ID.
9. **Denial-of-Wallet oversized string**: Creating a `SalesLog` with a 10KB `rawInput` (`> 600` chars).
10. **Client-forged timestamp**: Creating an `Ingredient` with `createdAt` set to a past date instead of `request.time`.
11. **Immutable field tampering**: Updating an `Ingredient` to change `ownerId`, `createdAt`, or `isSampleData`.
12. **Blanket query scraping**: `list` query on `/kitchens/u2/salesLogs` by `auth.uid == 'u1'`.
