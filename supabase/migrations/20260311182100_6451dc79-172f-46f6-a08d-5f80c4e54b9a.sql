
CREATE OR REPLACE FUNCTION public.protect_profile_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- If there's no authenticated user (service role / server-side), allow all changes
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  -- If running inside a SECURITY DEFINER function (e.g. deduct_credit, add_credits), allow
  -- In that context current_user is 'postgres', not the authenticated role
  IF current_user = 'postgres' THEN
    RETURN NEW;
  END IF;

  -- If the current user is an admin, allow all changes
  IF has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;

  -- For non-admin users, prevent changes to sensitive fields
  IF NEW.credits IS DISTINCT FROM OLD.credits THEN
    RAISE EXCEPTION 'You are not allowed to modify credits';
  END IF;

  IF NEW.plan IS DISTINCT FROM OLD.plan THEN
    RAISE EXCEPTION 'You are not allowed to modify plan';
  END IF;

  IF NEW.is_admin IS DISTINCT FROM OLD.is_admin THEN
    RAISE EXCEPTION 'You are not allowed to modify admin status';
  END IF;

  RETURN NEW;
END;
$function$;
