-- Safe to run again: existing tables and data are kept.
CREATE TABLE IF NOT EXISTS profiles (
  owner_id uuid PRIMARY KEY,
  name varchar(80) NOT NULL DEFAULT '',
  phone varchar(20) NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS stores (
  id serial PRIMARY KEY,
  owner_id uuid NOT NULL,
  name varchar(120) NOT NULL,
  logo text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS stores_owner_name_unique ON stores (owner_id, name);
CREATE TABLE IF NOT EXISTS products (
  id serial PRIMARY KEY,
  owner_id uuid NOT NULL,
  name varchar(180) NOT NULL,
  variant varchar(60) NOT NULL DEFAULT '',
  sku varchar(80) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS products_name_variant_unique ON products (owner_id, name, variant);
CREATE UNIQUE INDEX IF NOT EXISTS products_sku_unique ON products (owner_id, sku) WHERE sku <> '';
CREATE TABLE IF NOT EXISTS channels (
  id serial PRIMARY KEY,
  owner_id uuid NOT NULL,
  store_id integer NOT NULL,
  name varchar(40) NOT NULL,
  logo text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS channels_store_name_unique ON channels (store_id, name);
CREATE TABLE IF NOT EXISTS stock_entries (
  id serial PRIMARY KEY,
  product_id integer NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity integer NOT NULL,
  note varchar(200) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sales (
  id serial PRIMARY KEY,
  owner_id uuid NOT NULL,
  store_id integer NOT NULL,
  order_id varchar(80) NOT NULL,
  awb varchar(80) NOT NULL DEFAULT '',
  product_id integer NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  channel_id integer NOT NULL REFERENCES channels(id) ON DELETE RESTRICT,
  quantity integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS sales_order_product_unique ON sales (store_id, order_id, product_id);
CREATE INDEX IF NOT EXISTS sales_created_idx ON sales (created_at);
CREATE TABLE IF NOT EXISTS product_returns (
  id serial PRIMARY KEY,
  owner_id uuid NOT NULL,
  store_id integer NOT NULL,
  rmp_number varchar(80) NOT NULL DEFAULT '',
  order_id varchar(80) NOT NULL,
  product_id integer NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  channel_id integer NOT NULL REFERENCES channels(id) ON DELETE RESTRICT,
  quantity integer NOT NULL,
  kind varchar(16) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE product_returns ADD COLUMN IF NOT EXISTS remark varchar(200) NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS returns_order_product_unique ON product_returns (store_id, order_id, product_id);
CREATE INDEX IF NOT EXISTS returns_created_idx ON product_returns (created_at);

-- History of everything that was done. Triggers below fill it.
CREATE TABLE IF NOT EXISTS activity_log (
  id serial PRIMARY KEY,
  area text NOT NULL,
  action text NOT NULL,
  details text NOT NULL,
  store_id integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS activity_created_idx ON activity_log (created_at);

CREATE OR REPLACE FUNCTION describe_row(tbl text, j jsonb) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT CASE tbl
    WHEN 'products' THEN concat_ws(' · ', j->>'name', nullif(j->>'variant', ''), nullif(j->>'sku', ''))
    WHEN 'stock_entries' THEN concat_ws(', ', (SELECT concat_ws(' · ', name, nullif(variant, ''), nullif(sku, '')) FROM products WHERE id = (j->>'product_id')::int), 'quantity ' || (j->>'quantity'), nullif(j->>'note', ''))
    WHEN 'sales' THEN concat_ws(', ', (SELECT concat_ws(' · ', name, nullif(variant, ''), nullif(sku, '')) FROM products WHERE id = (j->>'product_id')::int), 'quantity ' || (j->>'quantity'), 'order ' || (j->>'order_id'), 'AWB ' || nullif(j->>'awb', ''), (SELECT name FROM channels WHERE id = (j->>'channel_id')::int))
    WHEN 'product_returns' THEN concat_ws(', ', (SELECT concat_ws(' · ', name, nullif(variant, ''), nullif(sku, '')) FROM products WHERE id = (j->>'product_id')::int), 'quantity ' || (j->>'quantity'), 'order ' || (j->>'order_id'), 'AWB ' || nullif(j->>'rmp_number', ''), j->>'kind', nullif(j->>'remark', ''), (SELECT name FROM channels WHERE id = (j->>'channel_id')::int))
    WHEN 'profiles' THEN concat_ws(', ', j->>'name', nullif(j->>'phone', ''))
    ELSE j->>'name'
  END
$$;

-- Records made before the history existed.
INSERT INTO activity_log (area, action, details, store_id, created_at)
SELECT * FROM (
  SELECT 'Product', 'Added', describe_row('products', to_jsonb(t)), NULL::int, created_at FROM products t
  UNION ALL SELECT 'Stock', 'Added', describe_row('stock_entries', to_jsonb(t)), NULL, created_at FROM stock_entries t
  UNION ALL SELECT 'Sale', 'Recorded', describe_row('sales', to_jsonb(t)), store_id, created_at FROM sales t
  UNION ALL SELECT 'Return', 'Recorded', describe_row('product_returns', to_jsonb(t)), store_id, created_at FROM product_returns t
) old WHERE NOT EXISTS (SELECT 1 FROM activity_log);

CREATE OR REPLACE FUNCTION log_activity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  j jsonb;
  info text;
  act text;
BEGIN
  -- Restoring a backup is logged once, not row by row.
  IF current_setting('app.restoring', true) = 'on' THEN RETURN NULL; END IF;
  IF TG_OP = 'DELETE' THEN j := to_jsonb(OLD); ELSE j := to_jsonb(NEW); END IF;
  info := describe_row(TG_TABLE_NAME, j);
  act := CASE TG_OP WHEN 'INSERT' THEN 'Added' WHEN 'UPDATE' THEN 'Edited' ELSE 'Deleted' END;
  IF TG_TABLE_NAME IN ('sales', 'product_returns') AND TG_OP = 'INSERT' THEN act := 'Recorded'; END IF;
  IF TG_TABLE_NAME = 'sales' AND TG_OP = 'DELETE' THEN act := 'Undone'; END IF;
  IF TG_TABLE_NAME = 'stock_entries' AND (j->>'quantity')::int < 0 THEN act := 'Corrected'; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF to_jsonb(OLD) = j THEN RETURN NULL; END IF;
    IF (to_jsonb(OLD) - 'logo') = (j - 'logo') THEN
      info := info || ' (logo changed)';
    ELSIF describe_row(TG_TABLE_NAME, to_jsonb(OLD)) <> info THEN
      info := describe_row(TG_TABLE_NAME, to_jsonb(OLD)) || ' → ' || info;
    END IF;
  END IF;
  INSERT INTO activity_log (area, action, details, store_id) VALUES (
    CASE TG_TABLE_NAME WHEN 'products' THEN 'Product' WHEN 'stock_entries' THEN 'Stock' WHEN 'sales' THEN 'Sale' WHEN 'product_returns' THEN 'Return' WHEN 'channels' THEN 'Channel' WHEN 'stores' THEN 'Store' ELSE 'Profile' END,
    act, info, (j->>'store_id')::int);
  RETURN NULL;
END
$$;

CREATE OR REPLACE TRIGGER log_products AFTER INSERT OR UPDATE OR DELETE ON products FOR EACH ROW EXECUTE FUNCTION log_activity();
CREATE OR REPLACE TRIGGER log_stock AFTER INSERT ON stock_entries FOR EACH ROW EXECUTE FUNCTION log_activity();
CREATE OR REPLACE TRIGGER log_sales AFTER INSERT OR DELETE ON sales FOR EACH ROW EXECUTE FUNCTION log_activity();
CREATE OR REPLACE TRIGGER log_returns AFTER INSERT OR DELETE ON product_returns FOR EACH ROW EXECUTE FUNCTION log_activity();
CREATE OR REPLACE TRIGGER log_channels AFTER INSERT OR UPDATE OR DELETE ON channels FOR EACH ROW EXECUTE FUNCTION log_activity();
CREATE OR REPLACE TRIGGER log_stores AFTER INSERT OR UPDATE ON stores FOR EACH ROW EXECUTE FUNCTION log_activity();
CREATE OR REPLACE TRIGGER log_profiles AFTER INSERT OR UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION log_activity();

-- Backups kept in the database.
CREATE TABLE IF NOT EXISTS backups (
  id serial PRIMARY KEY,
  kind text NOT NULL,
  month text NOT NULL,
  data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS backups_monthly_unique ON backups (month) WHERE kind = 'monthly';

-- On Supabase this blocks its public API from reading these tables. The app itself is not affected.
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE backups ENABLE ROW LEVEL SECURITY;