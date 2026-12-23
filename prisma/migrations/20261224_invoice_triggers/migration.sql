BEGIN;

DROP RULE IF EXISTS invoice_no_delete ON "Invoice";
DROP RULE IF EXISTS invoice_item_no_delete ON "InvoiceItem";

CREATE FUNCTION reject_beleg_delete() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Belege dürfen nicht gelöscht werden';
END;
$$;

CREATE TRIGGER invoice_no_delete
BEFORE DELETE ON "Invoice"
FOR EACH ROW EXECUTE FUNCTION reject_beleg_delete();

CREATE TRIGGER invoice_item_no_delete
BEFORE DELETE ON "InvoiceItem"
FOR EACH ROW EXECUTE FUNCTION reject_beleg_delete();

-- Only status may change; compare all other columns null-safely,
-- including the JSON snapshot, identifiers and work order link.
CREATE FUNCTION reject_beleg_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF (to_jsonb(NEW) - 'status') IS DISTINCT FROM (to_jsonb(OLD) - 'status') THEN
        RAISE EXCEPTION 'Belege dürfen nicht geändert werden (außer Zahlungsstatus)';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER invoice_only_status_update
BEFORE UPDATE ON "Invoice"
FOR EACH ROW EXECUTE FUNCTION reject_beleg_update();

COMMIT;
