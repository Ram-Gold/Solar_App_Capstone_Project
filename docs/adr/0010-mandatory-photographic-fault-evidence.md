# 0010. Mandatory Photographic Fault Evidence on Warranty Claims

Date: 2026-12-01

## Status

Accepted

## Context

When Customers filed a **Warranty Claim** in the **Customer Portal**, attaching visual evidence in `FaultDiagnosticModal.jsx` was optional, lacked client-side MIME validation, and advertised video uploads (`video/mp4`, `video/quicktime`) even though the **Staff Workspace** / **Admin Console** triage drawer (`WarrantyClaimsScreen.jsx`) renders `media_urls` strictly inside `<img>` elements. Without photographic **Fault Evidence**, technicians cannot verify physical condition, indicator LED state, or seal integrity prior to bench intake. Meanwhile, live Supabase `public.warranty_claims` contains an existing historical row with empty `media_urls`.

## Decision

1. **Photos-Only Fault Evidence (1 to 4 Photos)**: Standardize the attachment concept as **Fault Evidence** and restrict uploads strictly to photographic formats (`image/jpeg`, `image/png`, `image/webp`) up to **10 MB** per file, requiring at least 1 photo and at most 4 photos per **Warranty Claim**. Remove video MIME types from the file picker and configure matching `allowed_mime_types` and `file_size_limit` on the live `warranty-evidence` Supabase Storage bucket.
2. **Full-Stack Enforcement Preserving Historical Data**: Enforce the 1-to-4 non-empty photo URL requirement across all layers, mirroring [ADR-0006](./0006-one-warranty-claim-per-purchase.md):
   - **Customer Portal UI (`FaultDiagnosticModal.jsx`)**: Require at least 1 valid photo before upload/submission, keeping Submit clickable and surfacing an accessible inline `role="alert"` error and highlighted upload zone when missing or invalid (clearing immediately when resolved), with image thumbnail previews and remove controls.
   - **Client Service (`uploadEvidenceFile`, `submitWarrantyClaim`)**: Validate image MIME type and 10 MB size before upload, and reject claims with fewer than 1 or more than 4 valid non-empty URLs prior to RPC/fallback calls.
   - **Live Supabase (`apply_migration`)**: Update `submit_warranty_claim` RPC and add a `BEFORE INSERT` trigger on `public.warranty_claims` requiring 1 to 4 non-empty URL strings on every new insert (covering both Customer Portal submissions and any future staff-logged walk-in claims) while keeping `media_urls` nullable/unchanged on historical rows.
3. **Customer Evidence Visibility**: Render submitted **Fault Evidence** photo thumbnails on `ClaimTrackerCard` in the **Customer Portal** so Customers can review the photos attached to their filed ticket alongside technician updates.

## Considered Options

- **Keep optional video alongside a mandatory photo**: Requires building video transcoding/playback in `WarrantyClaimsScreen.jsx` and `ClaimTrackerCard.jsx` plus larger storage caps, with little triage value over clear close-up photos.
- **UI-only validation**: Could be bypassed by stale clients or direct API/RPC calls, breaking the invariant at the persistence layer.
- **`NOT NULL` / `CHECK` constraint without preserving legacy rows**: Would fail against the existing historical photo-less claim in live Supabase or force destructive cleanup of historical data.

## Consequences

- Every newly filed **Warranty Claim** arrives at `Diagnostic Intake` with 1 to 4 verified photographic **Fault Evidence** images that render reliably across both **Staff Workspace** / **Admin Console** and **Customer Portal**.
- Any future staff-logged walk-in claim form must also capture at least 1 counter photo to satisfy the database `BEFORE INSERT` trigger.
- Historical claims filed before this decision remain readable without migration errors, while `WarrantyClaimsScreen.jsx` continues to handle empty `media_urls` gracefully for legacy records.
