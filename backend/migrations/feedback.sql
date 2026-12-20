CREATE TABLE IF NOT EXISTS reviews (
 booking text PRIMARY KEY REFERENCES bookings(id),
 stars integer CHECK(stars BETWEEN 1 AND 5),
 state text NOT NULL CHECK(state IN ('invited','pending','published','rejected')),
 CHECK((state='invited' AND stars IS NULL) OR (state<>'invited' AND stars IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS review_queue ON reviews(state,booking);
CREATE INDEX IF NOT EXISTS booking_subject ON activity(subject,happened);
