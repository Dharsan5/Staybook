CREATE TABLE IF NOT EXISTS checkout_orders (
 booking text PRIMARY KEY REFERENCES bookings(id),
 provider_id text UNIQUE,
 amount bigint NOT NULL CHECK(amount>0),
 created bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS captures (
 payment text PRIMARY KEY,
 booking text NOT NULL REFERENCES checkout_orders(booking),
 state text NOT NULL CHECK(state IN ('captured','refund_due','refunded')),
 happened bigint NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS one_capture ON captures(booking) WHERE state='captured';
CREATE INDEX IF NOT EXISTS capture_history ON captures(booking,state);
