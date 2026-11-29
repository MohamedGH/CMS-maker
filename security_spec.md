# Security Specification & TDD Invariants

## Data Invariants
1. **Boutiques (`/boutiques/{boutiqueId}`)**: `ownerUid` cannot be changed after creation (`incoming().ownerUid == existing().ownerUid`); only verified signed-in owner or bootstrapped admin (`Ghalleb.Mohamed2@gmail.com` with `email_verified == true`) can update.
2. **Products (`/products/{productId}`)**: Publicly readable (`active` catalog items without PII). Only the verified boutique owner or admin can create, update, or delete products. `price >= 0`, `costPrice >= 0`, `stock >= 0`, `lowStockThreshold >= 0`.
3. **Modules (`/modules/{moduleId}`)**: Publicly readable so the storefront dynamically renders active modules (`online_ordering`, `stock_badges`, `promotions`, `click_collect`, `reviews`, etc.). Only verified owner or admin can toggle or configure modules.
4. **Orders (`/orders/{orderId}`)**: Contains customer PII (`customerName`, `customerEmail`, `customerPhone`, `shippingAddress`). Public `get` and `list` are strictly forbidden; only verified owner/admin may read/list/update. Creation is gated on `modules/online_ordering.data.enabled == true`, forces `status == 'pending'`, and enforces `createdAt == request.time`. Once `status` is `'shipped'` or `'cancelled'`, non-admin updates are blocked (terminal state locking).
5. **Stock Movements (`/stock_movements/{movementId}`) & Sales Records (`/sales_records/{recordId}`)**: Immutable audit/analytics ledgers (`allow update: if false`). Readable and creatable only by verified owner/admin; `list` enforces `resource.data.ownerUid == request.auth.uid || isEmailAdmin()` without `get()`/`exists()` calls.
6. **Reviews (`/reviews/{reviewId}`)**: Publicly readable; creation gated on `modules/reviews.data.enabled == true` and existing target `productId`, with `rating` between 1 and 5 and `createdAt == request.time`.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on Product**: Create `/products/p1` with extra `isAdminOverride: true` -> rejected by `hasOnly(...)`.
2. **Unverified Email Spoofing**: Update `/modules/online_ordering` with `email: 'Ghalleb.Mohamed2@gmail.com'` and `email_verified: false` -> rejected.
3. **PII Leak via Order Get**: Unauthenticated or non-owner `getDoc('/orders/ord_1')` -> rejected.
4. **PII Leak via Order List**: Non-owner `getDocs(collection(db, 'orders'))` -> rejected by `resource.data.storeOwnerUid == request.auth.uid`.
5. **Status Skipping on Order Create**: Create `/orders/ord_2` with `status: 'shipped'` -> rejected (`status == 'pending'` required).
6. **Disabled Module Order Bypass**: Create `/orders/ord_3` when `/modules/online_ordering.enabled == false` -> rejected.
7. **ID Poisoning**: Create `/products/` with 200-char ID or invalid characters (`../hack`) -> rejected by `isValidId()`.
8. **Timestamp Spoofing**: Create `/orders/ord_4` with client-backdated `createdAt` (`!= request.time`) -> rejected.
9. **Owner Hijack on Boutique Update**: Update `/boutiques/main` changing `ownerUid` to attacker UID -> rejected.
10. **Negative Price / Stock Poisoning**: Create `/products/p2` with `price: -50` or `stock: -10` -> rejected.
11. **Ledger Tampering**: Update an existing `/stock_movements/m1` or `/sales_records/s1` -> rejected (`allow update: if false`).
12. **Disabled Reviews Bypass**: Create `/reviews/r1` when `/modules/reviews.enabled == false` or `productId` does not exist -> rejected.
