CREATE TABLE IF NOT EXISTS listing_images (
 listing text NOT NULL REFERENCES listings(id),
 position integer NOT NULL CHECK(position BETWEEN 1 AND 3),
 url text NOT NULL,
 PRIMARY KEY(listing,position),
 UNIQUE(listing,url)
);
CREATE TABLE IF NOT EXISTS listing_versions (
 listing text PRIMARY KEY REFERENCES listings(id),
 revision text NOT NULL
);
