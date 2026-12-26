# Deployment and recovery

## Before release

Require founder approval separately for merge, infrastructure updates, secrets, migrations and publishing. Treat a connected branch merge as potentially live. Verify GitHub integration and compare source SHA, deployed web artifact, function versions and database journal in Lovable Cloud. Record a known-good rollback artifact. No Lovable AI prompts. Drizzle files are present but the authorized production migration runner is unconfirmed. Do not run schema push, reset or inferred deployment commands.

This change has no schema migration. For future changes, test the entire forward chain on isolated data, exercise existing policies and roles, record count and balance invariants, review locking, capture a recoverable backup and approve a forward repair before production.

## Approved rollout order

1. Verify money_enabled=false through the service control and live_money_enabled RPC. Block rollout on disagreement. Record queue depth, outstanding reservations, ledger totals and sanitized identifiers.
2. Validate dated provider response fixtures, direct gateway signature handling and exact secret mappings. Deploy approved function revisions and the matching frontend in the same locked window. Older clients lack price consent and must fail closed. Avoid mixed-version traffic.
3. Verify whop-checkout, refund-task, whop-webhook and all consumers of shared payout code. Compare build IDs and migration journal. Check session revocation, MFA, client/worker separation, wallet and archive totals, signed nonfinancial intake and disabled money actions. Keep the lock after publication.

## Incident procedure

The authorized incident lead freezes money through the existing service-only production control. Confirm false from a fresh session. Suspend outgoing financial jobs and checkout entry if state is uncertain. Keep signed intake and durable storage online. Preserve holds, reservations, audit records and pending claims. Never drain queued events on unlock.

Finance compares each original provider reference, stored idempotency key, currency, gross, destination and status with its ledger entry. Unknown results stay reserved for manual review. Do not issue replacements. Restore funds only through verified terminal recovery rules.

Roll back web and edge releases together to the verified artifact under lock. Keep any newly configured signed route working or coordinate a verified delivery transition first. Use a reviewed forward migration for database repair. Never restore sandbox balances or overwrite newer records.

For suspected exposure, obtain rotation approval, scope replacement credentials to their functions, update only the secure manager, verify harmless signed delivery per endpoint and revoke superseded credentials after verification. Keep an audit trail without secret values. Require incident review, reconciled totals and separate written authorization before any money operation.
