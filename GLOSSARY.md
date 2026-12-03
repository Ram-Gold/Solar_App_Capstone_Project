# JD Solar Platform

Consultative industrial solar equipment catalog, direct multi-criteria product matching, customer warranty tracking, and staff/admin operations platform.

## Language

**Product Catalog**:
The public equipment browsing and filtering experience (`/browse`).
_Avoid_: Storefront, shop, cart

**Product Matcher**:
The single-screen direct-entry recommendation form (`/match` and its quick-match modal) where users specify location, light style, mounting, wattage, quantity, and budget to rank matching solar lights with an on-demand **Match Breakdown**.
_Avoid_: Match wizard, Solar Matcher, guided assessment, configurator, quiz

**Match Breakdown**:
The per-factor compatibility summary (location, light style and mounting, wattage, and budget) explaining how a recommended solar product scored against the user's entered criteria.
_Avoid_: Score dump, algorithm details, debug math

**Below-Minimum Budget**:
A matching state where a user's positive per-unit budget falls below the lowest-priced available solar product in the catalog, prompting a gap notice and ranking entry-level alternatives by price proximity.
_Avoid_: Zero budget, no results error, cheap fallback

**Customer Portal**:
The authenticated customer view (`/portal`) for tracking registered purchases, warranties, fault diagnostics, and warranty claims.
_Avoid_: Customer dashboard, client area, user account

**Staff Member**:
An authenticated showroom or operations employee who operates the **Staff Workspace** (`/staff`) to handle daily inquiries, sales registration, product stock, and forward-only warranty claim processing.
_Avoid_: Counter staff, employee, agent

**Administrator**:
A full-privilege operator who uses the **Admin Console** (`/admin`) with unrestricted access to pricing, order management, user/role administration, destructive deletions, and warranty claim overrides.
_Avoid_: Superuser, owner, manager

**Customer**:
An authenticated buyer who accesses the **Customer Portal** (`/portal`) via email/password or an activation token to view registered purchases, track warranty coverage, run fault diagnostics, and submit a **Warranty Claim**.
_Avoid_: Client, buyer, account

**Public Guest**:
An unauthenticated visitor browsing the **Product Catalog** (`/browse`), using the **Product Matcher** (`/match`), or submitting an **Inquiry** within the **Inquiry Rate Limit**.
_Avoid_: Anonymous user, shopper, visitor

**Staff Workspace**:
The operational interface (`/staff`) for staff members to manage inquiries, sales registration, customers, warranties, products, and orders.
_Avoid_: Staff dashboard, backoffice

**Admin Console**:
The full-privilege operational interface (`/admin`) that extends Staff Workspace with user and role management.
_Avoid_: Admin dashboard, control panel

**Inquiry**:
A consultative customer request (`quote_tickets`) spanning two subtypes: **Consultation Inquiry** and **Store Pickup**. Customer-submitted **Showroom Branch** and visit schedule are read-only during operational review.
_Avoid_: Quote cart, checkout, lead

**Consultation Inquiry**:
A customer request (`JDS-INQ-*`) for technical quotation, system sizing, or a scheduled showroom or site consultation without a physical inventory hold.
_Avoid_: Lead, support call

**Store Pickup**:
A customer reservation ticket (`JDS-RES-*` or pickup/purchase purpose) for counter equipment pickup with an optional 48-hour **Stock Hold**. Active Store Pickups are tickets in `Pending` or `Confirmed` status.
_Avoid_: Cart order, layaway

**Stock Hold**:
A temporary 48-hour allocation (`is_reservation = true`) on a **Store Pickup** that deducts directly from sellable branch and total stock (`stock_quiapo` / `stock_cavite` and `stock_quantity`) at reservation time and restores it if cancelled or purged. `reserved_quantity` (`reserved_quiapo` / `reserved_cavite`) tracks the held unit count for audit visibility.
_Avoid_: Backorder, stock lock

**Physical Stock / Available Stock**:
A single unified sellable unit count (`stock_quantity === stock_quiapo + stock_cavite`) across **Admin Console**, **Staff Workspace**, and **Product Catalog**, with no separate hidden reservation subtraction.
_Avoid_: Split stock, phantom availability

**Inquiry Fulfillment**:
Completion progress across non-cancelled Inquiries (`Completed` divided by `Pending + Confirmed + Completed`), tracked alongside active Store Pickups and active Consultation Visits.
_Avoid_: Conversion funnel, lead velocity

**Order**:
A confirmed equipment sale or installation record tracked through fulfillment.
_Avoid_: Purchase, transaction

**Warranty Claim**:
A customer-submitted or staff-logged post-sale defect or service ticket (limited to one lifetime claim per registered product purchase and requiring photographic **Fault Evidence**) tracked through `Diagnostic Intake` (`in_review`), `For Verification / Checking` (`checking`), `Approved for Repair / Replacement` (`approved`), `Ready for Release / Pickup` (`ready_for_release`), `Handover Complete` (`resolved`), and `Declined` (`rejected`).
_Avoid_: Support ticket, RMA, return

**Fault Evidence**:
The required photographic proof (one to four photos) attached when filing a **Warranty Claim** to document a solar luminaire's physical defect, indicator state, or installation condition for technician review.
_Avoid_: Attachment, media proof, video evidence, photo proof

**Paid Repair Policy**:
JD Solar's chargeable after-sales servicing terms for solar units disqualified from free warranty replacement due to customer-caused damage, voided coverage, or expired warranty, covering bench evaluation, labor, and replacement parts quoted for **Customer** approval at a **Showroom Branch** before work proceeds.
_Avoid_: Client-defect charges, at-cost servicing, non-warranty fee, repair surcharge

**Showroom Branch**:
One of JD Solar's two physical locations (`Quiapo Showroom (Manila)` and `Cavite Distribution Hub`) where customers schedule **Store Pickups** and **Consultation Inquiries**, each displaying live Open or Closed status.
_Avoid_: Store, warehouse, outlet

**Operating Hours**:
The active showroom schedule of Monday through Saturday, 8:00 AM to 5:30 PM (`Asia/Manila`), closed Sundays; only valid 30-minute time slots within Operating Hours are offered for scheduling.
_Avoid_: Store hours, 24/7 availability

**Inquiry Rate Limit**:
A protective cap of 3 combined **Inquiries** (**Consultation Inquiries** and **Store Pickups**, including cancelled ones) per rolling 60-minute window per customer session/IP, from which **Staff Workspace** and **Admin Console** operators are exempt.
_Avoid_: Spam filter, request quota
