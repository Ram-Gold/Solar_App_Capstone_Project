-- Archive/reference of migration applied to live Supabase (gkrdwzbxpstpqpvqlwbt)
-- Migration name: fix_customer_auth_status_and_prevent_password_override

-- Backfill customers.user_id where an existing non-admin/non-staff auth.users row with a password matches email
UPDATE public.customers c
SET user_id = u.id
FROM auth.users u
WHERE c.user_id IS NULL
  AND c.email IS NOT NULL
  AND LOWER(u.email) = LOWER(TRIM(c.email))
  AND NULLIF(u.encrypted_password, '') IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM public.admins a WHERE a.id = u.id)
  AND NOT EXISTS (SELECT 1 FROM public.staff s WHERE s.id = u.id);

-- Create or replace get_customer_auth_status so LoginPage accurately detects existing passwords
CREATE OR REPLACE FUNCTION public.get_customer_auth_status(p_token uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_cust RECORD;
  v_has_pwd BOOLEAN;
  v_confirmed BOOLEAN;
BEGIN
  SELECT id, user_id, email, email_confirmed, email_confirmed_at, email_confirmation_status
  INTO v_cust
  FROM public.customers
  WHERE access_token = p_token;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'found', false,
      'has_password', false,
      'email', null,
      'email_confirmed', false,
      'email_confirmation_status', 'unconfirmed'
    );
  END IF;

  v_has_pwd := (v_cust.user_id IS NOT NULL)
    OR (
      v_cust.email IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM auth.users u
        WHERE LOWER(u.email) = LOWER(TRIM(v_cust.email))
          AND NULLIF(u.encrypted_password, '') IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM public.admins a WHERE a.id = u.id)
          AND NOT EXISTS (SELECT 1 FROM public.staff s WHERE s.id = u.id)
      )
    );

  v_confirmed := COALESCE(v_cust.email_confirmed, v_cust.email_confirmed_at IS NOT NULL, false);

  RETURN jsonb_build_object(
    'found', true,
    'has_password', v_has_pwd,
    'email', CASE WHEN v_has_pwd THEN NULL ELSE v_cust.email END,
    'email_confirmed', v_confirmed,
    'email_confirmation_status', COALESCE(
      v_cust.email_confirmation_status,
      CASE WHEN v_confirmed THEN 'confirmed' ELSE 'awaiting_confirmation' END
    )
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.get_customer_auth_status(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_customer_auth_status(uuid) TO anon, authenticated;

-- Harden activate_customer_account so an existing auth.users password can never be overwritten
CREATE OR REPLACE FUNCTION public.activate_customer_account(
  p_access_token uuid,
  p_user_id uuid DEFAULT NULL::uuid,
  p_email text DEFAULT NULL::text,
  p_password text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'extensions'
AS $function$
DECLARE
  v_customer RECORD;
  v_auth_user RECORD;
  v_target_user_id UUID;
  v_clean_email TEXT;
  v_has_existing_pwd BOOLEAN;
BEGIN
  v_clean_email := LOWER(TRIM(COALESCE(p_email, '')));
  IF v_clean_email = '' OR position('@' in v_clean_email) = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'A valid email address is required.');
  END IF;

  IF p_password IS NOT NULL AND length(p_password) < 8 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Password must be at least 8 characters.');
  END IF;

  SELECT id, user_id, email
  INTO v_customer
  FROM public.customers
  WHERE access_token = p_access_token;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Customer record not found.');
  END IF;

  IF v_customer.user_id IS NOT NULL THEN
    IF p_user_id IS NULL OR v_customer.user_id <> p_user_id THEN
      RETURN jsonb_build_object('success', false, 'error', 'Customer account is already activated.');
    END IF;
  END IF;

  IF p_user_id IS NOT NULL THEN
    SELECT id, email, raw_user_meta_data, encrypted_password
    INTO v_auth_user
    FROM auth.users
    WHERE id = p_user_id;
  END IF;

  IF v_auth_user.id IS NULL THEN
    SELECT id, email, raw_user_meta_data, encrypted_password
    INTO v_auth_user
    FROM auth.users
    WHERE LOWER(email) = v_clean_email
    LIMIT 1;
  END IF;

  IF v_auth_user.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication user not found.');
  END IF;

  v_target_user_id := v_auth_user.id;

  IF EXISTS (SELECT 1 FROM public.admins WHERE id = v_target_user_id)
     OR EXISTS (SELECT 1 FROM public.staff WHERE id = v_target_user_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cannot link staff or administrator account to customer.');
  END IF;

  IF COALESCE(v_auth_user.raw_user_meta_data->>'access_token', '') <> '' THEN
    IF v_auth_user.raw_user_meta_data->>'access_token' <> p_access_token::TEXT THEN
      RETURN jsonb_build_object('success', false, 'error', 'Token mismatch for customer activation.');
    END IF;
  ELSE
    IF LOWER(COALESCE(v_customer.email, '')) <> v_clean_email OR LOWER(v_auth_user.email) <> v_clean_email THEN
      RETURN jsonb_build_object('success', false, 'error', 'Email mismatch for customer activation.');
    END IF;
  END IF;

  v_has_existing_pwd := NULLIF(v_auth_user.encrypted_password, '') IS NOT NULL;

  IF p_password IS NOT NULL AND v_has_existing_pwd THEN
    IF NOT (
      p_user_id IS NOT NULL
      AND v_auth_user.id = p_user_id
      AND v_auth_user.encrypted_password = extensions.crypt(p_password, v_auth_user.encrypted_password)
    ) THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', 'This account already has a password configured. Please sign in with your existing password or use Forgot Password.'
      );
    END IF;
  END IF;

  IF p_password IS NOT NULL AND v_customer.user_id IS NULL AND NOT v_has_existing_pwd THEN
    UPDATE auth.users
    SET encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 10)),
        email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
        raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object(
          'role', 'customer',
          'access_token', p_access_token::TEXT
        ),
        updated_at = NOW()
    WHERE id = v_target_user_id;
  ELSE
    UPDATE auth.users
    SET email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
        updated_at = NOW()
    WHERE id = v_target_user_id;
  END IF;

  UPDATE public.customers
  SET user_id = v_target_user_id,
      email = v_clean_email
  WHERE id = v_customer.id;

  RETURN jsonb_build_object(
    'success', true,
    'customer_id', v_customer.id,
    'user_id', v_target_user_id
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.activate_customer_account(uuid, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.activate_customer_account(uuid, uuid, text, text) TO anon, authenticated;
