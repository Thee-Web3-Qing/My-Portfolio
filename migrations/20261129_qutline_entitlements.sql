-- Staging migration. Does not alter purchase tables or their handlers.
CREATE TABLE IF NOT EXISTS public.qutline_revocations (
  order_ref text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  reason text NOT NULL CHECK (reason IN ('refund','chargeback','manual'))
);
CREATE TABLE IF NOT EXISTS public.qutline_otp (
  id uuid PRIMARY KEY,
  identity text NOT NULL,
  digest text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  consumed_at timestamptz
);
CREATE INDEX IF NOT EXISTS qutline_otp_expiry ON public.qutline_otp (expires_at);
CREATE TABLE IF NOT EXISTS public.qutline_sessions (
  digest text PRIMARY KEY,
  buyer_id text NOT NULL,
  email text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS qutline_session_expiry ON public.qutline_sessions (expires_at);
CREATE TABLE IF NOT EXISTS public.qutline_daily_usage (
  day date NOT NULL,
  buyer_id text NOT NULL,
  count integer NOT NULL CHECK (count > 0),
  PRIMARY KEY (day,buyer_id)
);
CREATE TABLE IF NOT EXISTS public.qutline_rate_buckets (
  bucket text NOT NULL,
  window_id bigint NOT NULL,
  count integer NOT NULL CHECK (count > 0),
  PRIMARY KEY (bucket,window_id)
);
CREATE TABLE IF NOT EXISTS public.qutline_reservations (
  jti uuid PRIMARY KEY,
  buyer_id text NOT NULL,
  order_ref text NOT NULL,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz
);
CREATE INDEX IF NOT EXISTS qutline_reservation_expiry ON public.qutline_reservations (expires_at);
