# Contributing & Git Governance (PropertySphere)

## Branch Protection & Workflow
- `main` is protected; all changes enter through pull requests with at least one peer review and green CI (`ci.yml`).
- Feature branches follow `feat/<scope>`, bug fixes `fix/<scope>`, migrations `db/<migration-name>`, and releases are tagged `v<major>.<minor>.<patch>`.

## Migration Governance
- Never modify an already-released SQL migration file; create a new sequentially numbered file under `db/migrations/`.
- Test migrations cleanly on an empty database and verify rollback/idempotency before merging.
