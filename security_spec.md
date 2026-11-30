# Security Specification & TDD Invariants

## Data Invariants
1. **Boutiques (`/boutiques/{boutiqueId}`)**: `ownerUid` cannot be changed after creation (`incoming().ownerUid == existing().ownerUid`); only verified signed-in owner or bootstrapped admin (`Ghalleb.Mohamed2@gmail.com` with `email_verified == true`) can update.
2. **Private Products (`/products/{productId}`)**: Contains private commercial data (`costPrice`, exact `stock`, `lowStockThreshold`, `salesCount`, inactive items). Public `get` and `list` are strictly forbidden; only the verified owner (`existing().ownerUid == request.auth.uid`) or verified admin may read, list, create, update, or delete.
3. **Public Products (`/public_products/{productId}`)**: Storefront projection exposing only public fields (`name`, `sku`, `category`, `description`, `price`, `availability`, optional `publicStock`, `imageUrl`, `active`, `featured`). Never contains `costPrice`, `lowStockThreshold`, or `salesCount`. Visitors may only `get` or `list` documents where `active == true`.
4. **CMS Pages (`/pages/{pageId}`)**:
   - Visitors may ONLY read or list pages where `published == true`. Draft pages (`published == false`) are strictly restricted to the verified page/site owner (`existing().ownerUid == request.auth.uid`) or verified admin.
   - Writes (`create`, `update`, `delete`) require verified site-level ownership matching `/boutiques/$(siteId).data.ownerUid == request.auth.uid` (or admin), immutable `ownerUid` & `siteId`, valid `slug` format, and valid block schema (`id`, allowed `type`, allowed keys, size bounds, safe URLs blocking `javascript:`/`data:`/`vbscript:`).
5. **Modules (`/modules/{moduleId}`)**: Publicly readable so the storefront dynamically renders active modules; only verified owner or admin can toggle or configure modules.
6. **Orders (`/orders/{orderId}`)**: Contains customer PII (`customerName`, `customerEmail`, `customerPhone`, `shippingAddress`). Public `get` and `list` are strictly forbidden; only verified owner/admin may read/list/update. Creation is gated on `modules/online_ordering.data.enabled == true`, forces `status == 'pending'`, and enforces `createdAt == request.time`.
7. **Stock Movements (`/stock_movements/{movementId}`) & Sales Records (`/sales_records/{recordId}`)**: Immutable audit/analytics ledgers (`allow update: if false`), readable and creatable only by verified owner/admin.
8. **Reviews (`/reviews/{reviewId}`)**: Publicly readable; creation gated on `modules/reviews.data.enabled == true` and existing target product, `rating` 1..5, `verifiedPurchase == false` on public submit, and `createdAt == request.time`.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on Product**: Create `/products/p1` with extra `isAdminOverride: true` -> rejected by `hasOnly(...)`.
2. **Private Product Cost/Stock Leak**: Unauthenticated or non-owner `getDoc('/products/p1')` or `getDocs(collection(db, 'products'))` -> rejected.
3. **Private Field Injection on Public Product**: Create `/public_products/p1` including `costPrice: 12` -> rejected by `hasOnly(...)`.
4. **Draft Page Leak (Get)**: Unauthenticated or non-owner `getDoc('/pages/draft_page')` where `published == false` -> rejected.
5. **Draft Page Leak (List)**: Unauthenticated or non-owner `getDocs(collection(db, 'pages'))` without `where('published', '==', true)` -> rejected.
6. **Cross-Tenant Page Write**: Signed-in non-owner tries creating/updating `/pages/p_evil` with `siteId: 'main'` -> rejected by site ownership check on `/boutiques/main`.
7. **XSS Block URL Poisoning**: Create `/pages/p_xss` with `blocks: [{ id: 'b1', type: 'hero', buttonUrl: 'javascript:alert(1)' }]` -> rejected by `isSafeUrl`.
8. **Invalid Block Type Injection**: Create `/pages/p_bad` with `blocks: [{ id: 'b1', type: 'script_inject' }]` -> rejected by `isValidBlockType`.
9. **PII Leak via Order Get/List**: Non-owner `getDoc('/orders/ord_1')` or `getDocs(collection(db, 'orders'))` -> rejected.
10. **Status Skipping & Timestamp Spoofing on Order**: Create `/orders/ord_2` with `status: 'shipped'` or backdated `createdAt` -> rejected.
11. **Owner Hijack on Boutique/Page Update**: Update `/boutiques/main` or `/pages/p1` changing `ownerUid` or `siteId` -> rejected.
12. **Ledger Tampering**: Update an existing `/stock_movements/m1` or `/sales_records/s1` -> rejected (`allow update: if false`).
