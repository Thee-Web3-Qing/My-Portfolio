-- Isolate per-video checkout and processing from legacy skill orders.
CREATE TABLE IF NOT EXISTS public.qutline_edit_orders (
 reference text PRIMARY KEY,
 claim_hash text NOT NULL,
 environment text NOT NULL CHECK (environment IN ('test','live')),
 email text NOT NULL,
 amount_kobo integer NOT NULL CHECK (amount_kobo>0),
 currency text NOT NULL CHECK (currency IN ('NGN','USD')),
 file_sha text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','processing','ready')),
 attempt_id uuid,
 processing_at timestamptz,
 paid_at timestamptz,
 ready_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.qutline_edit_orders ADD COLUMN IF NOT EXISTS sample_id text;
