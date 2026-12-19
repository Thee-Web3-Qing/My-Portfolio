-- Apply before enabling the invite-only image generation beta.
CREATE TABLE IF NOT EXISTS public.qutline_art_usage (
 day date PRIMARY KEY,
 attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 4)
);
