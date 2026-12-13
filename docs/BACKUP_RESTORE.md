# Database Backup & Restoration Procedures

## Automated Cloud Backups (Supabase)

- **Daily Scheduled Backups / PITR**: Enable Supabase Daily Backups (or Point-in-Time Recovery on Pro plans) for production PostgreSQL instances.
- **Pre-Migration Logical Dump**: Always run `pg_dump` before applying destructive or schema-altering migrations.

```bash
pg_dump "$SUPABASE_DB_URL" \
  --format=custom \
  --no-owner \
  --no-privileges \
  --file="meridian-backup-$(date +%Y%m%d-%H%M%S).dump"
```

## Restoration Procedure

```bash
# Restore to an isolated staging verification branch first
pg_restore \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  --dbname="$STAGING_SUPABASE_DB_URL" \
  meridian-backup-YYYYMMDD-HHMMSS.dump
```

## User-Initiated Backup & Erasure

- Users can export a portable JSON snapshot of their entire ledger in `/app/settings` -> **Export financial archive (JSON)**.
- Deleting an account in `/app/settings` clears isolated client IndexedDB state and calls remote deletion for authenticated Supabase users.
