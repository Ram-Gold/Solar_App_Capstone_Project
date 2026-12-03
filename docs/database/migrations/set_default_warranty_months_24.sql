-- Reference archive of migration applied directly to live Supabase (`set_default_warranty_months_24`).
-- Aligns default warranty duration to 24 months (2 years) across catalog and purchases
-- to match JD Solar's official 24-Month Warranty Terms & Paid Repair Policy.

ALTER TABLE public.products
  ALTER COLUMN default_warranty_months SET DEFAULT 24;

ALTER TABLE public.customer_purchases
  ALTER COLUMN warranty_months SET DEFAULT 24;

-- Update existing catalog products carrying the legacy 12-month default
UPDATE public.products
SET default_warranty_months = 24
WHERE default_warranty_months IS NULL OR default_warranty_months = 12;
