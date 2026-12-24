# Phase 1 Database Foundation

The initial Prisma schema contains the core SEVORA entities:

- unified users and role assignments
- kitchen, rider, dish and address records
- orders, order items and variants
- group and custom-meal models
- deliveries and rider locations
- payments, refunds and immutable ledger entries
- settlements, notifications, audit logs and configurable settings

Money fields use integer paise fields. Monetary calculations must not use floats.
