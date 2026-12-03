-- Reference archive for live Supabase migration: require_warranty_claim_fault_evidence (ADR-0010)
-- Applied via supabase_mcp apply_migration.

UPDATE storage.buckets
SET
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'warranty-evidence';

CREATE OR REPLACE FUNCTION public.enforce_warranty_claim_fault_evidence()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_count integer;
    v_invalid_count integer;
BEGIN
    v_count := COALESCE(cardinality(NEW.media_urls), 0);

    IF v_count < 1 OR v_count > 4 THEN
        RAISE EXCEPTION 'At least one Fault Evidence photo (up to 4) is required to submit a warranty claim.'
            USING ERRCODE = '23514';
    END IF;

    SELECT COUNT(*)
    INTO v_invalid_count
    FROM unnest(NEW.media_urls) AS u
    WHERE u IS NULL OR btrim(u) !~* '^https?://\S+';

    IF v_invalid_count > 0 THEN
        RAISE EXCEPTION 'Each Fault Evidence attachment must be a valid uploaded photo URL.'
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE TRIGGER trg_require_claim_fault_evidence
BEFORE INSERT ON public.warranty_claims
FOR EACH ROW
EXECUTE FUNCTION public.enforce_warranty_claim_fault_evidence();

CREATE OR REPLACE FUNCTION public.submit_warranty_claim(
    p_token uuid,
    p_purchase_id uuid,
    p_category text,
    p_description text,
    p_media_urls text[] DEFAULT '{}'::text[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_customer_id UUID;
    v_purchase_customer_id UUID;
    v_claim_id UUID;
    v_media_count INTEGER;
    v_invalid_media INTEGER;
BEGIN
    SELECT id INTO v_customer_id
    FROM public.customers
    WHERE access_token = p_token;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid customer access token');
    END IF;

    SELECT customer_id INTO v_purchase_customer_id
    FROM public.customer_purchases
    WHERE id = p_purchase_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Purchase record not found');
    END IF;

    IF v_purchase_customer_id <> v_customer_id THEN
        RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: Purchase does not belong to this customer');
    END IF;

    v_media_count := COALESCE(cardinality(p_media_urls), 0);
    IF v_media_count < 1 OR v_media_count > 4 THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'At least one Fault Evidence photo (up to 4) is required to submit a warranty claim.'
        );
    END IF;

    SELECT COUNT(*)
    INTO v_invalid_media
    FROM unnest(p_media_urls) AS u
    WHERE u IS NULL OR btrim(u) !~* '^https?://\S+';

    IF v_invalid_media > 0 THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Each Fault Evidence attachment must be a valid uploaded photo URL.'
        );
    END IF;

    -- Serialize concurrent claim submissions for the same purchased product
    PERFORM pg_advisory_xact_lock(hashtext(p_purchase_id::text));

    -- Enforce one lifetime warranty claim per purchased product (purchase_id)
    IF EXISTS (
        SELECT 1
        FROM public.warranty_claims
        WHERE purchase_id = p_purchase_id
    ) THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'A warranty claim has already been filed for this purchased product.'
        );
    END IF;

    INSERT INTO public.warranty_claims (
        purchase_id,
        issue_category,
        description,
        media_urls,
        status
    ) VALUES (
        p_purchase_id,
        p_category,
        p_description,
        p_media_urls,
        'pending'
    )
    RETURNING id INTO v_claim_id;

    RETURN jsonb_build_object(
        'success', true,
        'claim_id', v_claim_id,
        'message', 'Warranty claim submitted successfully'
    );
END;
$function$;
