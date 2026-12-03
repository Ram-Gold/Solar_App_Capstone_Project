# 0011. Paid Repair Policy First-Time Customer Portal Gate

Date: 2026-12-01

## Status

Accepted

## Context

Panelist feedback required JD Solar to make its charges policy for customer-damaged solar products explicit before a **Customer** uses the **Customer Portal**. Previously, `WarrantyTermsModal` referenced non-warranty servicing only vaguely ("at cost") without stating repair fees in the title or mandatory checkbox, used non-glossary wording ("customer dashboard"), offered no exit path for a **Customer** who declined, and triggered even when a **Staff Member** or **Administrator** previewed `/portal?token=...`.

## Decision

1. **Canonical Policy & Structured Quote-Based Terms**: Adopt **Paid Repair Policy** across the **Customer Portal**, paper, DFD, and revision matrix. Title the modal `Warranty Terms & Paid Repair Policy` and present a structured charge breakdown without hardcoded peso amounts: customer-caused damage, voided coverage, or expired warranties are excluded from free replacement and incur chargeable bench evaluation, labor, and replacement parts quoted for **Customer** approval at a **Showroom Branch** (Quiapo Showroom or Cavite Distribution Hub) before any repair work proceeds.
2. **Single Combined Acknowledgment & Clean Refusal Exit**: Require one combined checkbox explicitly acknowledging both the 24-month / 1-time warranty terms and the **Paid Repair Policy** for customer-caused damage. Keep the primary action focused and concise (`Access Portal`, disabled until checked) alongside a quiet, unfocused secondary `Decline & Sign Out` button that clears the session and navigates to `/` so users are never trapped in an unclosable dialog.
3. **Frontend-Only Versioned Persistence**: Store acceptance client-side under a versioned `localStorage` key (`jd_warranty_ack_v2_<token>`) rather than adding a database column/RPC on `customers`. Versioning forces returning **Customers** who accepted the older non-fee wording to re-acknowledge once while avoiding unnecessary schema coupling. Paper Table 1 D4 must be aligned so it does not claim server-side storage of terms acceptance.
4. **Staff and Administrator Bypass**: Skip the mandatory first-time consent gate when an authenticated **Staff Member** or **Administrator** opens `/portal?token=...`, while keeping the `Terms & Policy` review button accessible so operational personnel never accept terms on a **Customer**'s behalf.

## Considered Options

- **Persist acceptance in live Supabase (`warranty_terms_accepted_at` column + RPC)**: Provides a cross-device server audit trail, but adds unnecessary database schema and RPC overhead for a frontend disclosure gate.
- **Publish hardcoded peso fee tables inside the modal**: Risks stale pricing and conflicts with JD Solar's consultative in-branch quoting model (where catalog items display price ranges and exact totals are confirmed in person).
- **Two separate checkboxes (warranty vs. repair fees)**: Increases visual callout of repair fees, but adds extra form friction compared to a single explicit checkbox paired with a dedicated **Paid Repair Policy** section and title.

## Consequences

- Every first-time **Customer** (and any returning **Customer** who only accepted the legacy v1 key) must explicitly acknowledge the **Paid Repair Policy** before viewing the **Customer Portal**.
- Clearing browser storage or switching devices prompts the **Customer** to click `Access Portal` again; no database record is written.
- Existing tests asserting legacy modal title, button copy, or v1 `localStorage` key (`AccountCreationWarrantyModal.test.jsx`) must be updated to match the v2 behavior and staff-bypass rule.
