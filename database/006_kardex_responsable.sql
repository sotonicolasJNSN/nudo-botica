BEGIN;

ALTER TABLE public.nudo_inventory_movements ADD COLUMN IF NOT EXISTS responsible TEXT;
CREATE INDEX IF NOT EXISTS nudo_inventory_movements_type_date_idx
  ON public.nudo_inventory_movements (movement_type, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS public.nudo_inventory_adjustments (
  reference TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  expected_stock INTEGER NOT NULL,
  stock_after INTEGER NOT NULL,
  responsible TEXT NOT NULL,
  notes TEXT NOT NULL
);
ALTER TABLE public.nudo_inventory_adjustments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.nudo_inventory_adjustments FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.nudo_set_movement_context() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  NEW.responsible := CASE WHEN NEW.movement_type = 'sale' THEN 'checkout'
    ELSE coalesce(nullif(current_setting('nudo.inventory_responsible', true), ''), 'sistema') END;
  IF NEW.movement_type = 'adjustment' THEN
    NEW.reference := coalesce(nullif(current_setting('nudo.adjustment_reference', true), ''), NEW.reference);
    NEW.notes := coalesce(nullif(current_setting('nudo.adjustment_notes', true), ''), NEW.notes);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS nudo_movement_context ON public.nudo_inventory_movements;
CREATE TRIGGER nudo_movement_context BEFORE INSERT ON public.nudo_inventory_movements
  FOR EACH ROW EXECUTE FUNCTION public.nudo_set_movement_context();

CREATE OR REPLACE FUNCTION public.nudo_adjust_stock(
  p_reference TEXT, p_product TEXT, p_expected INTEGER, p_stock INTEGER, p_notes TEXT, p_responsible TEXT
) RETURNS jsonb LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  current_stock INTEGER;
  inserted INTEGER;
  prior public.nudo_inventory_adjustments%ROWTYPE;
BEGIN
  IF p_reference IS NULL OR p_reference !~ '^AJUSTE-[0-9A-F]{8}(-[0-9A-F]{4}){3}-[0-9A-F]{12}$'
    OR p_expected IS NULL OR p_expected NOT BETWEEN 0 AND 1000000000
    OR p_stock IS NULL OR p_stock NOT BETWEEN 0 AND 1000000000 OR p_stock = p_expected
    OR p_notes IS NULL OR length(p_notes) NOT BETWEEN 1 AND 500
    OR p_responsible IS NULL OR length(p_responsible) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'INVALID_ADJUSTMENT';
  END IF;
  INSERT INTO public.nudo_inventory_adjustments VALUES (p_reference, p_product, p_expected, p_stock, p_responsible, p_notes)
    ON CONFLICT (reference) DO NOTHING;
  GET DIAGNOSTICS inserted = ROW_COUNT;
  IF inserted = 0 THEN
    SELECT * INTO prior FROM public.nudo_inventory_adjustments WHERE reference = p_reference;
    IF ROW(prior.product_id, prior.expected_stock, prior.stock_after, prior.responsible, prior.notes)
       IS DISTINCT FROM ROW(p_product, p_expected, p_stock, p_responsible, p_notes) THEN
      RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'ADJUSTMENT_REFERENCE_REUSED';
    END IF;
  ELSE
    SELECT coalesce((data->>'stock')::INTEGER, 0) INTO current_stock FROM public.products WHERE id = p_product FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'PRODUCT_NOT_FOUND'; END IF;
    IF current_stock <> p_expected THEN RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'STALE_ADJUSTMENT_STOCK'; END IF;
    PERFORM set_config('nudo.inventory_responsible', p_responsible, true);
    PERFORM set_config('nudo.adjustment_reference', p_reference, true);
    PERFORM set_config('nudo.adjustment_notes', p_notes, true);
    UPDATE public.products SET data = jsonb_set(data, '{stock}', to_jsonb(p_stock), true) WHERE id = p_product;
    IF NOT EXISTS (SELECT 1 FROM public.nudo_inventory_movements WHERE reference = p_reference AND product_id = p_product AND movement_type = 'adjustment') THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'ADJUSTMENT_NOT_TRACKED';
    END IF;
  END IF;
  RETURN jsonb_build_object('reference', p_reference, 'id', p_product, 'stock', p_stock);
END;
$$;
REVOKE ALL ON FUNCTION public.nudo_adjust_stock(TEXT, TEXT, INTEGER, INTEGER, TEXT, TEXT) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.nudo_require_zero_stock_to_delete() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF coalesce((OLD.data->>'stock')::bigint, 0) > 0 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'PRODUCT_HAS_STOCK';
  END IF;
  RETURN OLD;
END;
$$;
DROP TRIGGER IF EXISTS nudo_require_zero_stock_before_delete ON public.products;
CREATE TRIGGER nudo_require_zero_stock_before_delete BEFORE DELETE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.nudo_require_zero_stock_to_delete();

COMMIT;
