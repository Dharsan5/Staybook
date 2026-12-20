CREATE TABLE IF NOT EXISTS listings (
 id text PRIMARY KEY,
 host text NOT NULL,
 title text NOT NULL,
 city text NOT NULL,
 room text NOT NULL,
 amenities text NOT NULL,
 photo text NOT NULL,
 capacity integer NOT NULL CHECK(capacity BETWEEN 1 AND 12),
 rate integer NOT NULL CHECK(rate BETWEEN 100 AND 100000000),
 state text NOT NULL CHECK(state IN ('pending','published','paused','rejected')),
 UNIQUE(host,title,room)
);
CREATE INDEX IF NOT EXISTS listing_search ON listings(state,city,rate);
CREATE TABLE IF NOT EXISTS bookings (
 id text PRIMARY KEY,
 listing text NOT NULL REFERENCES listings(id),
 guest text NOT NULL,
 arrival text NOT NULL,
 departure text NOT NULL CHECK(departure>arrival),
 guests integer NOT NULL CHECK(guests BETWEEN 1 AND 12),
 rate integer NOT NULL CHECK(rate>0),
 nights integer NOT NULL CHECK(nights BETWEEN 1 AND 30),
 payable bigint NOT NULL CHECK(payable=CAST(rate AS bigint)*nights),
 status text NOT NULL CHECK(status IN ('held','confirmed','expired','cancelled')),
 expires bigint NOT NULL,
 created bigint NOT NULL,
 request_id text NOT NULL,
 UNIQUE(guest,request_id),
 UNIQUE(id,listing)
);
CREATE INDEX IF NOT EXISTS booking_expiry ON bookings(status,expires);
CREATE INDEX IF NOT EXISTS booking_guest ON bookings(guest,created);
CREATE INDEX IF NOT EXISTS booking_listing ON bookings(listing,created);
CREATE TABLE IF NOT EXISTS occupied (
 listing text NOT NULL,
 night text NOT NULL,
 booking text NOT NULL,
 PRIMARY KEY(listing,night),
 FOREIGN KEY(booking,listing) REFERENCES bookings(id,listing)
);
CREATE INDEX IF NOT EXISTS occupied_booking ON occupied(booking);
CREATE TABLE IF NOT EXISTS favorites (
 guest text NOT NULL,
 listing text NOT NULL REFERENCES listings(id),
 PRIMARY KEY(guest,listing)
);
CREATE TABLE IF NOT EXISTS activity (
 id text PRIMARY KEY,
 actor text NOT NULL,
 action text NOT NULL,
 subject text NOT NULL,
 happened bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS activity_time ON activity(happened);
