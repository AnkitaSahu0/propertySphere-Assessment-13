-- PropertySphere Relational Schema (PostgreSQL)
-- Enforces ownership, unit uniqueness, anti-duplicate applications,
-- non-overlapping active leases via trigger, and financial ledger integrity.

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL CHECK (
    role IN ('owner', 'broker', 'prospective_tenant', 'active_tenant', 'facility_manager', 'admin')
  ),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens(user_id);

CREATE TABLE IF NOT EXISTS properties (
  id UUID PRIMARY KEY,
  owner_id UUID NOT NULL REFERENCES users(id),
  broker_id UUID REFERENCES users(id),
  facility_manager_id UUID REFERENCES users(id),
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  property_type TEXT NOT NULL CHECK (
    property_type IN ('apartment_complex', 'villa', 'townhouse', 'commercial', 'studio_loft', 'penthouse')
  ),
  address_line TEXT NOT NULL,
  neighborhood TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'India',
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  year_built INTEGER,
  total_floors INTEGER NOT NULL DEFAULT 1,
  amenities JSONB NOT NULL DEFAULT '[]'::jsonb,
  image_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  description TEXT NOT NULL,
  valuation_estimate NUMERIC(14, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_properties_owner ON properties(owner_id);
CREATE INDEX IF NOT EXISTS idx_properties_broker ON properties(broker_id);
CREATE INDEX IF NOT EXISTS idx_properties_city_geo ON properties(city, latitude, longitude);

CREATE TABLE IF NOT EXISTS units (
  id UUID PRIMARY KEY,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  unit_number TEXT NOT NULL,
  floor INTEGER NOT NULL DEFAULT 1,
  bedrooms INTEGER NOT NULL DEFAULT 1 CHECK (bedrooms >= 0),
  bathrooms NUMERIC(3, 1) NOT NULL DEFAULT 1.0 CHECK (bathrooms > 0),
  area_sqft INTEGER NOT NULL CHECK (area_sqft > 0),
  monthly_rent NUMERIC(12, 2) NOT NULL CHECK (monthly_rent > 0),
  security_deposit NUMERIC(12, 2) NOT NULL CHECK (security_deposit >= 0),
  furnishing TEXT NOT NULL CHECK (furnishing IN ('unfurnished', 'semi_furnished', 'fully_furnished')),
  occupancy_status TEXT NOT NULL DEFAULT 'vacant' CHECK (
    occupancy_status IN ('vacant', 'reserved', 'occupied', 'maintenance')
  ),
  features JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(property_id, unit_number)
);

CREATE INDEX IF NOT EXISTS idx_units_property ON units(property_id);
CREATE INDEX IF NOT EXISTS idx_units_status ON units(occupancy_status);

CREATE TABLE IF NOT EXISTS listings (
  id UUID PRIMARY KEY,
  unit_id UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES users(id),
  headline TEXT NOT NULL,
  summary TEXT NOT NULL,
  asking_rent NUMERIC(12, 2) NOT NULL CHECK (asking_rent > 0),
  deposit_amount NUMERIC(12, 2) NOT NULL CHECK (deposit_amount >= 0),
  available_from DATE NOT NULL,
  min_lease_months INTEGER NOT NULL DEFAULT 11 CHECK (min_lease_months >= 1),
  status TEXT NOT NULL DEFAULT 'active' CHECK (
    status IN ('draft', 'active', 'paused', 'leased', 'archived')
  ),
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_listings_status_rent ON listings(status, asking_rent);
CREATE INDEX IF NOT EXISTS idx_listings_unit ON listings(unit_id);

CREATE TABLE IF NOT EXISTS listing_history (
  id UUID PRIMARY KEY,
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  changed_by UUID REFERENCES users(id),
  previous_status TEXT,
  new_status TEXT NOT NULL,
  previous_rent NUMERIC(12, 2),
  new_rent NUMERIC(12, 2),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inquiries (
  id UUID PRIMARY KEY,
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  unit_id UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  prospect_id UUID REFERENCES users(id),
  prospect_name TEXT NOT NULL,
  prospect_email TEXT NOT NULL,
  prospect_phone TEXT,
  message TEXT NOT NULL,
  preferred_move_in DATE,
  status TEXT NOT NULL DEFAULT 'new' CHECK (
    status IN ('new', 'contacted', 'visit_scheduled', 'converted', 'closed')
  ),
  assigned_broker_id UUID REFERENCES users(id),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inquiries_broker_status ON inquiries(assigned_broker_id, status);
CREATE INDEX IF NOT EXISTS idx_inquiries_prospect ON inquiries(prospect_id);

CREATE TABLE IF NOT EXISTS site_visits (
  id UUID PRIMARY KEY,
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  unit_id UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  prospect_id UUID NOT NULL REFERENCES users(id),
  broker_id UUID REFERENCES users(id),
  scheduled_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (
    status IN ('requested', 'confirmed', 'completed', 'cancelled', 'no_show')
  ),
  feedback TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_site_visits_prospect ON site_visits(prospect_id);
CREATE INDEX IF NOT EXISTS idx_site_visits_broker ON site_visits(broker_id);

CREATE TABLE IF NOT EXISTS applications (
  id UUID PRIMARY KEY,
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  unit_id UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  applicant_id UUID NOT NULL REFERENCES users(id),
  monthly_income NUMERIC(12, 2) NOT NULL CHECK (monthly_income >= 0),
  employer_name TEXT NOT NULL,
  occupants_count INTEGER NOT NULL DEFAULT 1 CHECK (occupants_count >= 1),
  desired_start_date DATE NOT NULL,
  desired_term_months INTEGER NOT NULL DEFAULT 12 CHECK (desired_term_months >= 1),
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (
    status IN ('submitted', 'under_review', 'approved', 'rejected', 'withdrawn')
  ),
  reviewed_by UUID REFERENCES users(id),
  decision_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent duplicate active applications from the same applicant for the same unit
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_application
  ON applications(unit_id, applicant_id)
  WHERE status IN ('submitted', 'under_review', 'approved');

CREATE INDEX IF NOT EXISTS idx_applications_property_status ON applications(property_id, status);

CREATE TABLE IF NOT EXISTS leases (
  id UUID PRIMARY KEY,
  unit_id UUID NOT NULL REFERENCES units(id),
  property_id UUID NOT NULL REFERENCES properties(id),
  application_id UUID REFERENCES applications(id),
  tenant_id UUID NOT NULL REFERENCES users(id),
  owner_id UUID NOT NULL REFERENCES users(id),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  monthly_rent NUMERIC(12, 2) NOT NULL CHECK (monthly_rent > 0),
  security_deposit NUMERIC(12, 2) NOT NULL CHECK (security_deposit >= 0),
  rent_due_day INTEGER NOT NULL DEFAULT 5 CHECK (rent_due_day BETWEEN 1 AND 28),
  late_fee_amount NUMERIC(10, 2) NOT NULL DEFAULT 500 CHECK (late_fee_amount >= 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'pending_signature', 'active', 'renewal_pending', 'renewed', 'expired', 'terminated')
  ),
  previous_lease_id UUID REFERENCES leases(id),
  signed_by_tenant_at TIMESTAMPTZ,
  signed_by_owner_at TIMESTAMPTZ,
  activated_at TIMESTAMPTZ,
  terminated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_date > start_date)
);

CREATE INDEX IF NOT EXISTS idx_leases_unit_status ON leases(unit_id, status);
CREATE INDEX IF NOT EXISTS idx_leases_tenant ON leases(tenant_id);
CREATE INDEX IF NOT EXISTS idx_leases_owner ON leases(owner_id);

-- Database-level guard: a unit cannot have overlapping active/renewal_pending leases
CREATE OR REPLACE FUNCTION prevent_overlapping_active_leases()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status IN ('active', 'renewal_pending') THEN
    IF EXISTS (
      SELECT 1 FROM leases
      WHERE unit_id = NEW.unit_id
        AND id <> NEW.id
        AND status IN ('active', 'renewal_pending')
        AND start_date < NEW.end_date
        AND end_date > NEW.start_date
    ) THEN
      RAISE EXCEPTION 'OVERLAPPING_ACTIVE_LEASE: Unit % already has an overlapping active lease', NEW.unit_id
        USING ERRCODE = '23P01';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prevent_overlapping_active_leases ON leases;
CREATE TRIGGER trg_prevent_overlapping_active_leases
  BEFORE INSERT OR UPDATE ON leases
  FOR EACH ROW
  EXECUTE FUNCTION prevent_overlapping_active_leases();

CREATE TABLE IF NOT EXISTS lease_occupants (
  id UUID PRIMARY KEY,
  lease_id UUID NOT NULL REFERENCES leases(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  relationship TEXT NOT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rent_schedules (
  id UUID PRIMARY KEY,
  lease_id UUID NOT NULL REFERENCES leases(id) ON DELETE CASCADE,
  unit_id UUID NOT NULL REFERENCES units(id),
  tenant_id UUID NOT NULL REFERENCES users(id),
  billing_period TEXT NOT NULL,
  due_date DATE NOT NULL,
  amount_due NUMERIC(12, 2) NOT NULL CHECK (amount_due > 0),
  late_fee NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (late_fee >= 0),
  amount_paid NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  status TEXT NOT NULL DEFAULT 'upcoming' CHECK (
    status IN ('upcoming', 'due', 'partially_paid', 'paid', 'overdue', 'waived')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(lease_id, billing_period)
);

CREATE INDEX IF NOT EXISTS idx_rent_schedules_tenant_status ON rent_schedules(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_rent_schedules_due_date ON rent_schedules(due_date, status);

CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY,
  rent_schedule_id UUID REFERENCES rent_schedules(id),
  lease_id UUID NOT NULL REFERENCES leases(id),
  tenant_id UUID NOT NULL REFERENCES users(id),
  idempotency_key TEXT UNIQUE NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  payment_type TEXT NOT NULL CHECK (
    payment_type IN ('rent', 'deposit', 'late_fee', 'maintenance_reimbursement')
  ),
  provider TEXT NOT NULL DEFAULT 'sandbox_pay',
  provider_reference TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'succeeded', 'failed', 'refunded')),
  failure_reason TEXT,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_lease ON payments(lease_id);
CREATE INDEX IF NOT EXISTS idx_payments_tenant ON payments(tenant_id);

CREATE TABLE IF NOT EXISTS deposits (
  id UUID PRIMARY KEY,
  lease_id UUID UNIQUE NOT NULL REFERENCES leases(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES users(id),
  held_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (held_amount >= 0),
  deducted_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (deducted_amount >= 0),
  refunded_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (refunded_amount >= 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'held', 'partially_refunded', 'refunded', 'forfeited')
  ),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS deposit_transactions (
  id UUID PRIMARY KEY,
  deposit_id UUID NOT NULL REFERENCES deposits(id) ON DELETE CASCADE,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('collected', 'deduction', 'refund')),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  reason TEXT NOT NULL,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS maintenance_requests (
  id UUID PRIMARY KEY,
  property_id UUID NOT NULL REFERENCES properties(id),
  unit_id UUID NOT NULL REFERENCES units(id),
  lease_id UUID REFERENCES leases(id),
  reported_by UUID NOT NULL REFERENCES users(id),
  assigned_to UUID REFERENCES users(id),
  category TEXT NOT NULL CHECK (
    category IN ('plumbing', 'electrical', 'hvac', 'structural', 'appliance', 'security', 'other')
  ),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (
    status IN ('open', 'triaged', 'in_progress', 'awaiting_parts', 'resolved', 'closed')
  ),
  estimated_cost NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (estimated_cost >= 0),
  actual_cost NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (actual_cost >= 0),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_maintenance_property_status ON maintenance_requests(property_id, status);
CREATE INDEX IF NOT EXISTS idx_maintenance_assigned ON maintenance_requests(assigned_to);

CREATE TABLE IF NOT EXISTS maintenance_logs (
  id UUID PRIMARY KEY,
  request_id UUID NOT NULL REFERENCES maintenance_requests(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES users(id),
  from_status TEXT,
  to_status TEXT NOT NULL,
  note TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY,
  property_id UUID REFERENCES properties(id) ON DELETE CASCADE,
  unit_id UUID REFERENCES units(id) ON DELETE CASCADE,
  lease_id UUID REFERENCES leases(id) ON DELETE CASCADE,
  application_id UUID REFERENCES applications(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES users(id),
  uploaded_by UUID NOT NULL REFERENCES users(id),
  doc_type TEXT NOT NULL CHECK (
    doc_type IN ('lease_agreement', 'inspection_report', 'id_verification', 'floorplan', 'receipt', 'insurance')
  ),
  title TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes >= 0),
  visibility TEXT NOT NULL DEFAULT 'lease_parties' CHECK (
    visibility IN ('private', 'lease_parties', 'property_staff')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_documents_lease ON documents(lease_id);
CREATE INDEX IF NOT EXISTS idx_documents_owner ON documents(owner_id);

CREATE TABLE IF NOT EXISTS signature_envelopes (
  id UUID PRIMARY KEY,
  lease_id UUID NOT NULL REFERENCES leases(id) ON DELETE CASCADE,
  document_id UUID REFERENCES documents(id) ON DELETE SET NULL,
  provider TEXT NOT NULL DEFAULT 'sandbox_esign',
  external_envelope_id TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL DEFAULT 'sent' CHECK (
    status IN ('created', 'sent', 'viewed', 'signed', 'declined', 'voided')
  ),
  tenant_signed_at TIMESTAMPTZ,
  owner_signed_at TIMESTAMPTZ,
  sandbox_notice TEXT NOT NULL DEFAULT 'SANDBOX NON-BINDING SIGNATURE — TEST ENVIRONMENT ONLY',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel TEXT NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app', 'email', 'sms')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'read', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY,
  actor_id UUID REFERENCES users(id),
  actor_role TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  request_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS background_jobs (
  id UUID PRIMARY KEY,
  job_type TEXT NOT NULL,
  idempotency_key TEXT UNIQUE NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (
    status IN ('queued', 'processing', 'completed', 'failed')
  ),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS webhook_events (
  id UUID PRIMARY KEY,
  provider TEXT NOT NULL,
  event_id TEXT UNIQUE NOT NULL,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
