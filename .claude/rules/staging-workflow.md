# Staging Workflow & Migration Management

## Two Environments

| Environment | Supabase Project | Railway Environment | Git Branch |
|-------------|-----------------|---------------------|------------|
| **Staging** | `nwddgqwahaumaxbycbxm` (reelify-staging, free project) | `staging` env in both Railway projects | `staging` |
| **Production** | `kvhpipvfazcoihmjfryq` (main project) | `production` env in both Railway projects | `main` |

## Migration Workflow (MANDATORY)

When making ANY database schema change (new table, column, RLS policy, index, enum, trigger, function):

1. **Write the migration as a `.sql` file** in `supabase/migrations/` with format `YYYYMMDD_HHMMSS_description.sql`
2. **Apply to staging first** using the staging Supabase MCP connection or dashboard
3. **Test the feature** against staging to confirm it works
4. **Only apply to production** when the user explicitly confirms (NEVER auto-apply to production)
5. **Update `database-schema.md`** rule file if the change affects the documented schema

## Migration File Convention

```
supabase/migrations/
  20260228_120000_add_currency_to_trips.sql
  20260301_090000_create_favorites_table.sql
```

Each file should be idempotent where possible (use `IF NOT EXISTS`, `IF EXISTS`).

## Feature Completion Checklist

Before marking any feature that involves DB changes as complete, verify:

- [ ] Migration `.sql` file committed to repo
- [ ] Migration applied to staging and tested
- [ ] User confirmed promotion to production
- [ ] Migration applied to production
- [ ] `database-schema.md` updated if schema changed
- [ ] Types regenerated if schema changed (`generate_typescript_types`)

## Git Branching Strategy

```
main (production - auto-deploys to Railway production)
  |
  +-- staging (auto-deploys to Railway staging)
  +-- feature/xyz (development branches, merge to staging to test, then to main)
  +-- fix/xyz (bugfix branches)
```

**Workflow:**
1. Create feature branch from `main`
2. Develop and test locally
3. Merge to `staging` to test in staging environment
4. Create PR to `main` for production release
5. Merge PR to `main` -> auto-deploy to production

## Important Rules

- **NEVER apply untested migrations directly to production**
- **NEVER delete or modify existing migration files** — always create new ones
- **Always ask the user** before applying migrations to production, even if they seem safe
- When the user says "pasalo a prod" or similar, that's the green light to apply to production
