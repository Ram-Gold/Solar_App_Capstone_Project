# 0009. Direct-Entry-Only Product Matcher

Date: 2026-12-01

## Status

Accepted (supersedes Decision 1 of [ADR-0008](./0008-hybrid-product-matcher-and-inferred-specs.md))

## Context

In [ADR-0008](./0008-hybrid-product-matcher-and-inferred-specs.md), the **Product Matcher** (`/match`) adopted a Two-Door Hybrid flow with an entry mode chooser ("Help me choose" vs. "I know what I need"), a 5-step guided wizard, and a separate direct-entry form. In practice, the extra entry gate and multi-step wizard add unnecessary friction before users can enter their solar lighting requirements. Meanwhile, rendering expanded radio/card groups with inline descriptions under every input makes the single-screen form feel cramped, whereas stripping out the card header and quick-tap preset pills makes it feel overly bare.

## Decision

1. **Deprecate and Remove Guided Assessment**: Remove `PrototypeGuidedFlow.jsx`, the entry choice screen, mode switcher tabs, and 5-step guided flow from `/match`. Rename `MatchWizardPage.jsx` to `ProductMatcherPage.jsx` and land visitors directly on the single-screen **Product Matcher** form with `Location = Street or subdivision (300W)`, `Quantity = 1`, and `Budget = blank (Any)` so unset budgets never silently skew results.
2. **Dropdowns + Info Tooltips + Preset Pills (Shared Form Architecture)**: Share a single balanced 3-column x 2-row criteria component (`MatcherCriteriaFields.jsx`) across both `DirectSpecForm.jsx` (`/match`, `max-w-5xl` card with `"Tell us what you need"` header) and `MultiCriteriaMatchModal.jsx` (`/browse`):
   - Row 1 renders native `<select>` dropdowns for **Location**, **Light Style**, and **Mounting** (no multi-card radio grids).
   - Row 2 renders direct numeric inputs with quick-tap preset pills for **Wattage**, **Quantity**, and **Budget** (with `Per unit` / `Total` toggle).
   - Replace all per-field inline description paragraphs with accessible info-icon tooltips (`FieldTooltip.jsx`, supporting hover, keyboard focus, click/tap toggle, and Escape/outside-click dismiss) beside all 6 field labels: dropdown tooltips concisely summarize all available options (heights/watts, sun vs. shade, pole vs. wall), and numeric tooltips explain each parameter and blank-means-`Any` behavior.
3. **Strict Input Safety & Validation**:
   - Normalize user-entered values in the numeric controls (`NumericCriterionInput.jsx`) to digits only (`inputMode="numeric"`, `pattern="[0-9]*"`) while preserving out-of-range numeric entries so whole-number, catalog-grounded range validation surfaces clear inline `role="alert"` errors instead of silently clamping: **Wattage** (`25W`–`1,000W` or blank/`Any`), **Quantity** (`1`–`500` units), and **Budget** (`₱500`–`₱50,000` per unit, `₱500`–`₱5,000,000` in Total mode, or blank/`Any`).
   - Cap raw input length, block submission while any field is out of range or missing (for required Quantity), and validate both numeric fields and dropdown values (`location`, `formFactor`, `mounting`, `budgetMode`) against strict parsers/allowlists before scoring or generating assistant summaries.
4. **Direct Inquiry Handoff with Prefilled Quantity**: Clicking **Inquire this** on any matched product card (Top Pick, Other Good Options, or Price upon Inquiry) in `/match` or the `/browse` quick-match modal opens `QuoteModal` directly in **Consultation Inquiry** mode (`mode="inquire"`) with `initialQuantity` prefilled from the matcher (auto-selecting the `Bulk Procurement / LGU Illumination Project Quote` topic when `quantity >= 5`). Opening as a **Consultation Inquiry** rather than a **Store Pickup** stock hold ensures bulk quantities (10–500 units) are never blocked by single-branch shelf stock (8–20 units), while product titles/images still link to `/product/:id` for full specs and **Store Pickup**. Inside `QuoteModal`, the quantity stepper uses an editable numeric input bounded to `1`–`500` units.
5. **Retain Scoring & Inference Core**: Keep ADR-0008 Decisions 2 and 3 unchanged — zero-migration client-side spec inference (`formFactor`, `mounting`), on-demand **Match Breakdown** popovers, **Below-Minimum Budget** handling for valid positive budgets below the lowest catalog unit price, and **Price upon Inquiry** segregation.

## Considered Options

- **Keep Two-Door Hybrid (ADR-0008)**: Forces every visitor through an extra mode-selection screen and duplicates UI state across two flows.
- **Expanded Radio/Card Option Groups**: Exposes every option inline, but renders 10 option cards plus descriptions on one screen, making the form cramped.
- **Ultra-Minimal 2-Column Form Without Preset Pills or Card Header**: Removes too much helpful scaffolding and quick-tap ergonomics.

## Consequences

- Every visitor to `/match` enters requirements on a clean, balanced, professional 3-column x 2-row form with zero inline description clutter and on-demand guidance via tooltips.
- `/match` and the `/browse` quick-match modal share identical dropdowns, tooltips, preset pills, and strict validation rules.
- Invalid, negative, malformed, or out-of-range inputs are surfaced clearly inline and never silently coerced or passed into scoring or assistant handoff summaries.
