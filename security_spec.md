# Security Specification — Modern Cloth Store Firestore Rules

## 1. Data Invariants
1. **Default Deny Catch-All**: All unmatched paths under `/databases/{database}/documents` are denied for both reads and writes.
2. **Email Verification Gate**: All authenticated writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Owner & Identity Integrity**:
   - `/users/{userId}` can only be read or written when `request.auth.uid == userId` and `incoming().uid == request.auth.uid`.
   - `/users/{userId}/private/{docId}` isolates PII (`email`, `phone`, `address`, `city`) strictly to the verified owner or verified admin.
   - `/users/{userId}/wishlist/{itemId}` enforces Master Gate verification (`exists(/databases/$(database)/documents/users/$(userId))`) and `incoming().userId == request.auth.uid`.
   - `/users/{userId}/inquiries/{inquiryId}` enforces Master Gate verification, forces initial `status == 'New'`, locks terminal status `'Resolved'` against non-admin updates, and forbids user-side status/ownership spoofing.
4. **Patron Reviews (`/reviews/{reviewId}`)**:
   - Only verified signed-in users can create reviews with `authorId == request.auth.uid`, `rating` integer between 1 and 5, `isPublished == true`, and server timestamps (`request.time`).
   - Authors may edit only `title`, `comment`, `rating`, `customerCity`, `updatedAt` (never `authorId`, `createdAt`, or `isPublished`). Only admins can moderate `isPublished` or delete any review (authors can delete their own).
   - `list` queries enforce `resource.data.isPublished == true || (isSignedIn() && (resource.data.authorId == request.auth.uid || isBootstrappedAdmin()))` with zero `get()`/`exists()` calls inside `allow list`.
5. **Admin Registry (`/admins/{adminId}`)**:
   - Self-promotion is blocked. Only the bootstrapped verified admin (`joydutta398878@gmail.com` with `email_verified == true`) can create/delete admin entries or read `/admins` list.
6. **Storefront CMS Collections (`/storefront/settings`, `/site_categories`, `/site_products`, `/site_branches`, `/site_catalogue`, `/site_media`)**:
   - Public visitors may read `storefront/settings` via `get` (only when `isPublished == true`) and query published catalog/category/branch/lookbook/media documents (`isPublished == true`), with `allow list: if false` on `/storefront/{docId}`.
   - `/site_media/{mediaId}` stores individual compressed raster images (`png`, `jpeg`, `jpg`, `webp`, `gif` only — regex blocks SVG/HTML/script data URLs) up to 560,000 characters, keeping `storefront/settings` compact while serving all browsers cleanly.
   - All creates, updates, and deletes on storefront CMS collections are restricted strictly to verified `isAdmin()` callers with field-level schema, bounded array/string sizes, immutable IDs/creation timestamps, and `request.time` timestamp validation.
7. **Temporal & Volumetric Integrity**:
   - All `createdAt` fields must equal `request.time` on create and stay immutable (`incoming().createdAt == existing().createdAt`) on update.
   - All `updatedAt` fields must equal `request.time` on create and update.
   - All document IDs match `^[a-zA-Z0-9_\\-]+$` and max length 128; all string fields enforce strict `.size()` bounds.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Identity Spoofing on User Profile (`POST /users/victim-uid`)**
   - Payload: `{ "uid": "victim-uid", "displayName": "Attacker", "createdAt": "<request.time>", "updatedAt": "<request.time>" }` signed in as `attacker-uid`.
   - Expected: `PERMISSION_DENIED`.
2. **PII Cross-User Read (`GET /users/victim-uid/private/contact`)**
   - Request: Signed in as `other-user` with verified email.
   - Expected: `PERMISSION_DENIED`.
3. **Shadow Field Injection on Wishlist (`SET /users/uid/wishlist/42`)**
   - Payload: `{ "userId": "uid", "productId": 42, "productName": "Suit", "productSlug": "suit", "category": "suiting", "price": 5000, "createdAt": "<request.time>", "isAdmin": true }`.
   - Expected: `PERMISSION_DENIED` (blocked by `keys().hasOnly(...)`).
4. **Admin Self-Escalation (`SET /admins/attacker-uid`)**
   - Payload: `{ "uid": "attacker-uid", "email": "attacker@example.com", "role": "admin", "createdAt": "<request.time>" }` by non-admin.
   - Expected: `PERMISSION_DENIED`.
5. **Spoofed Unverified Admin Email (`GET /users/victim/private/contact`)**
   - Auth Token: `{ "email": "joydutta398878@gmail.com", "email_verified": false }`.
   - Expected: `PERMISSION_DENIED`.
6. **Orphaned Wishlist Write Without Parent User Doc (`SET /users/ghost-uid/wishlist/1`)**
   - Request: Parent `/users/ghost-uid` does not exist.
   - Expected: `PERMISSION_DENIED` (blocked by Master Gate `exists(...)`).
7. **Status Shortcutting on Inquiry Create (`SET /users/uid/inquiries/inq1`)**
   - Payload: `{ "userId": "uid", "subject": "Bulk", "message": "Hi", "status": "Resolved", "createdAt": "<request.time>", "updatedAt": "<request.time>" }`.
   - Expected: `PERMISSION_DENIED` (`status` must start as `'New'`).
8. **Terminal State Tampering on Resolved Inquiry (`UPDATE /users/uid/inquiries/inq1`)**
   - Existing `status == 'Resolved'`, patron attempts to change `message` or revert `status` to `'New'`.
   - Expected: `PERMISSION_DENIED`.
9. **Client Timestamp Forgery on Review (`SET /reviews/rev1`)**
   - Payload: `{ "authorId": "uid", "customerName": "Test", "customerCity": "Jashore", "productName": "Suit", "rating": 5, "title": "Great", "comment": "Nice", "isPublished": true, "createdAt": "1999-01-01T00:00:00Z", "updatedAt": "1999-01-01T00:00:00Z" }`.
   - Expected: `PERMISSION_DENIED`.
10. **ID Poisoning Attack (`SET /reviews/<1500-char-id>`)**
    - Path ID contains 1500 chars or `/` or `$` characters.
    - Expected: `PERMISSION_DENIED` (blocked by `isValidId`).
11. **Value Poisoning / Out-of-Range Rating (`SET /reviews/rev2`)**
    - Payload: `{ ..., "rating": 999, "comment": "<10000 chars>" }`.
    - Expected: `PERMISSION_DENIED`.
12. **Blanket Unpublished Review List Scraping (`LIST /reviews`)**
    - Non-author queries all reviews including `isPublished == false`.
    - Expected: `PERMISSION_DENIED`.
