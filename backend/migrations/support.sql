CREATE TABLE IF NOT EXISTS profiles(
 handle text PRIMARY KEY,
 nickname text NOT NULL
);
CREATE TABLE IF NOT EXISTS support_requests(
 id text PRIMARY KEY,
 handle text NOT NULL,
 topic text NOT NULL CHECK(topic IN ('booking','payment','account','deletion')),
 message text NOT NULL,
 response text,
 state text NOT NULL CHECK(state IN ('open','answered','withdrawn')),
 created bigint NOT NULL,
 updated bigint NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS single_request ON support_requests(handle,topic) WHERE state='open';
CREATE INDEX IF NOT EXISTS support_queue ON support_requests(state,created);
CREATE INDEX IF NOT EXISTS support_history ON support_requests(handle,updated);
