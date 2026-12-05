# R2 official — candidate, not released
Production base 4f74e4c97f22c24c2a75804f02a4d159073e991a; no full preview merge.
- Private Standard bucket estude-pro-oficial; fresh bucket-scoped Object Read & Write credentials in official Render only.
- Configure R2_BUCKET, R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_GATEWAY_SECRET. Keep R2_OFFICIAL_ENABLED, R2_UPLOAD_ENABLED, R2_BACKUP_READY, R2_DELETE_ENABLED, R2_SMOKE_TEST false until controlled release.
- SQL draft docs/r2-oficial-candidato.sql is not applied. Validate permissions, legacy rows, trigger, quotas, reservations. Gateway secret hash belongs in DB, raw secret server-only.
- Before enabling writes, implement and test official HD backup and organized library for R2 objects (SHA-256 receipts and restore). Current official agent handles Supabase only. No automatic deletion or legacy migration.
- Proposed budgets: 1 GB per user, 7 GB official, 500k A/5M B monthly attempts. Account-wide Cloudflare usage must be reconciled separately; not a guarantee of zero cost. PDF cap 5 MiB; other formats and larger files remain on Supabase. 
- Need private bucket connection, real synthetic smoke, production auth isolation, app open/download, backup/restore and audit before release. Do not roll back to a client incapable of reading R2 after accepting uploads.
