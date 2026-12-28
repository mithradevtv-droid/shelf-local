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
CREATE UNIQUE INDEX IF NOT EXISTS returns_order_product_unique ON product_returns (store_id, order_id, product_id);
CREATE INDEX IF NOT EXISTS returns_created_idx ON product_returns (created_at);
