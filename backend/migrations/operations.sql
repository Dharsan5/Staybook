CREATE TABLE IF NOT EXISTS checkout_checks (
 booking text PRIMARY KEY REFERENCES checkout_orders(booking),
 checked bigint NOT NULL,
 due bigint NOT NULL,
 failures integer NOT NULL CHECK(failures BETWEEN 0 AND 5)
);
CREATE INDEX IF NOT EXISTS checkout_due ON checkout_checks(due);
CREATE INDEX IF NOT EXISTS checkout_age ON checkout_orders(created,booking);
CREATE INDEX IF NOT EXISTS booking_recent ON bookings(created DESC,id DESC);
CREATE INDEX IF NOT EXISTS booking_arrival ON bookings(arrival,departure);
