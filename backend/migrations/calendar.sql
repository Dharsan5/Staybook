CREATE TABLE IF NOT EXISTS closed_nights(
 listing text NOT NULL REFERENCES listings(id),
 night text NOT NULL,
 PRIMARY KEY(listing,night)
);
