-- Spartan India CRM — PostgreSQL Production Schema Migration
-- Reference relational DDL mirroring server/seedData.ts and data/spartan_crm.json
-- Execute via psql / Drizzle Kit when deploying to managed PostgreSQL / Cloud SQL.

CREATE TABLE branches (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  region TEXT NOT NULL CHECK (region IN ('West','North','South','East')),
  address TEXT NOT NULL,
  phone TEXT NOT NULL,
  is_plant BOOLEAN DEFAULT FALSE
);

CREATE TABLE roles (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  description TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('org','branch','assigned','dealer','customer'))
);

CREATE TABLE permissions (
  role_key TEXT REFERENCES roles(key) ON DELETE CASCADE,
  module_key TEXT NOT NULL,
  can_view BOOLEAN DEFAULT FALSE,
  can_create BOOLEAN DEFAULT FALSE,
  can_edit BOOLEAN DEFAULT FALSE,
  can_approve BOOLEAN DEFAULT FALSE,
  can_export BOOLEAN DEFAULT FALSE,
  can_delete BOOLEAN DEFAULT FALSE,
  PRIMARY KEY (role_key, module_key)
);

CREATE TABLE employees (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT NOT NULL,
  role_key TEXT REFERENCES roles(key),
  designation TEXT NOT NULL,
  department TEXT NOT NULL,
  branch_id TEXT REFERENCES branches(id),
  monthly_target_inr BIGINT DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Active',
  visits_this_month INTEGER DEFAULT 0
);

CREATE TABLE customers (
  id TEXT PRIMARY KEY,
  company_name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('Company','Individual')),
  gstin TEXT,
  industry_segment TEXT,
  branch_id TEXT REFERENCES branches(id),
  region TEXT NOT NULL,
  billing_address TEXT NOT NULL,
  shipping_address TEXT NOT NULL,
  assigned_agent_id TEXT REFERENCES employees(id),
  total_purchased_inr BIGINT DEFAULT 0,
  outstanding_payment_inr BIGINT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE customer_contacts (
  id TEXT PRIMARY KEY,
  customer_id TEXT REFERENCES customers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  designation TEXT,
  phone TEXT NOT NULL,
  email TEXT,
  is_decision_maker BOOLEAN DEFAULT FALSE
);

CREATE TABLE leads (
  id TEXT PRIMARY KEY,
  company_name TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  city TEXT,
  branch_id TEXT REFERENCES branches(id),
  region TEXT NOT NULL,
  source TEXT NOT NULL,
  priority TEXT NOT NULL,
  temperature TEXT NOT NULL CHECK (temperature IN ('Hot','Warm','Cold')),
  ai_score TEXT NOT NULL,
  ai_score_reason TEXT,
  status TEXT NOT NULL,
  assigned_agent_id TEXT REFERENCES employees(id),
  estimated_value_inr BIGINT DEFAULT 0,
  requirement_summary TEXT,
  converted_customer_id TEXT REFERENCES customers(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_leads_phone ON leads (phone);
CREATE INDEX idx_leads_agent ON leads (assigned_agent_id);
CREATE INDEX idx_leads_branch ON leads (branch_id);

CREATE TABLE products (
  id TEXT PRIMARY KEY,
  model TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  capacity TEXT,
  base_price_inr BIGINT NOT NULL,
  dealer_price_inr BIGINT NOT NULL,
  hsn_code TEXT,
  availability TEXT NOT NULL,
  lead_time_days INTEGER DEFAULT 7,
  image_url TEXT,
  brochure_name TEXT,
  active BOOLEAN DEFAULT TRUE
);

CREATE TABLE quotations (
  id TEXT PRIMARY KEY,
  quote_number TEXT UNIQUE NOT NULL,
  revision INTEGER DEFAULT 1,
  customer_id TEXT REFERENCES customers(id),
  customer_name TEXT NOT NULL,
  lead_id TEXT REFERENCES leads(id),
  branch_id TEXT REFERENCES branches(id),
  assigned_agent_id TEXT REFERENCES employees(id),
  status TEXT NOT NULL,
  subtotal_inr BIGINT NOT NULL,
  discount_inr BIGINT DEFAULT 0,
  freight_inr BIGINT DEFAULT 0,
  installation_inr BIGINT DEFAULT 0,
  gst_pct NUMERIC(5,2) DEFAULT 18.00,
  gst_inr BIGINT NOT NULL,
  grand_total_inr BIGINT NOT NULL,
  valid_until DATE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE quotation_items (
  id SERIAL PRIMARY KEY,
  quotation_id TEXT REFERENCES quotations(id) ON DELETE CASCADE,
  product_id TEXT REFERENCES products(id),
  quantity INTEGER NOT NULL,
  unit_price_inr BIGINT NOT NULL,
  discount_pct NUMERIC(5,2) DEFAULT 0
);

CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  order_number TEXT UNIQUE NOT NULL,
  po_number TEXT NOT NULL,
  quotation_id TEXT REFERENCES quotations(id),
  customer_id TEXT REFERENCES customers(id),
  branch_id TEXT REFERENCES branches(id),
  region TEXT NOT NULL,
  assigned_agent_id TEXT REFERENCES employees(id),
  total_value_inr BIGINT NOT NULL,
  paid_amount_inr BIGINT DEFAULT 0,
  stage TEXT NOT NULL,
  site_location TEXT,
  order_date DATE NOT NULL,
  month_key TEXT NOT NULL
);

CREATE TABLE payments (
  id TEXT PRIMARY KEY,
  order_id TEXT REFERENCES orders(id) ON DELETE CASCADE,
  payment_date DATE NOT NULL,
  amount_inr BIGINT NOT NULL,
  mode TEXT NOT NULL,
  reference TEXT
);

CREATE TABLE machines (
  id TEXT PRIMARY KEY,
  serial_number TEXT UNIQUE NOT NULL,
  product_id TEXT REFERENCES products(id),
  customer_id TEXT REFERENCES customers(id),
  order_id TEXT REFERENCES orders(id),
  site_location TEXT NOT NULL,
  branch_id TEXT REFERENCES branches(id),
  installation_date DATE NOT NULL,
  warranty_start DATE NOT NULL,
  warranty_end DATE NOT NULL,
  amc_status TEXT NOT NULL,
  amc_annual_value_inr BIGINT DEFAULT 0,
  amc_end_date DATE,
  next_maintenance_date DATE,
  health_status TEXT NOT NULL
);

CREATE TABLE service_tickets (
  id TEXT PRIMARY KEY,
  ticket_number TEXT UNIQUE NOT NULL,
  machine_id TEXT REFERENCES machines(id),
  customer_id TEXT REFERENCES customers(id),
  branch_id TEXT REFERENCES branches(id),
  priority TEXT NOT NULL,
  issue_type TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL,
  assigned_technician_id TEXT REFERENCES employees(id),
  sla_due_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE spare_parts (
  id TEXT PRIMARY KEY,
  sku TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  warehouse TEXT NOT NULL,
  branch_id TEXT REFERENCES branches(id),
  stock_qty INTEGER NOT NULL DEFAULT 0,
  min_stock_qty INTEGER NOT NULL DEFAULT 5,
  unit_price_inr BIGINT NOT NULL
);

CREATE TABLE dealers (
  id TEXT PRIMARY KEY,
  company_name TEXT NOT NULL,
  contact_person TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  city TEXT NOT NULL,
  region TEXT NOT NULL,
  territory TEXT NOT NULL,
  verification_status TEXT NOT NULL,
  commission_pct NUMERIC(5,2) DEFAULT 6.00,
  annual_target_inr BIGINT DEFAULT 0,
  achieved_sales_inr BIGINT DEFAULT 0
);

CREATE TABLE calls (
  id TEXT PRIMARY KEY,
  direction TEXT NOT NULL,
  lead_id TEXT REFERENCES leads(id),
  customer_id TEXT REFERENCES customers(id),
  company_name TEXT NOT NULL,
  agent_id TEXT REFERENCES employees(id),
  branch_id TEXT REFERENCES branches(id),
  date_time TIMESTAMPTZ NOT NULL,
  duration_sec INTEGER NOT NULL,
  status TEXT NOT NULL,
  consent_recorded BOOLEAN DEFAULT TRUE,
  language TEXT NOT NULL,
  ai_classification TEXT NOT NULL,
  ai_summary TEXT
);

CREATE TABLE transcript_segments (
  id TEXT PRIMARY KEY,
  call_id TEXT REFERENCES calls(id) ON DELETE CASCADE,
  speaker TEXT NOT NULL,
  speaker_name TEXT NOT NULL,
  start_sec INTEGER NOT NULL,
  end_sec INTEGER NOT NULL,
  language TEXT NOT NULL,
  text TEXT NOT NULL
);

CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY,
  timestamp TIMESTAMPTZ DEFAULT NOW(),
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  module_key TEXT NOT NULL,
  target TEXT NOT NULL,
  details TEXT
);
