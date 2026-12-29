CREATE TABLE held_submissions (
 id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 community int NOT NULL,
 author int NOT NULL,
 submission jsonb NOT NULL CHECK (submission->>'type' IN ('post','reply','request') AND NOT submission ? 'image'),
 reason text NOT NULL,
 created timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (community,author) REFERENCES members(community,person) ON DELETE CASCADE
);
CREATE INDEX review_queue ON held_submissions(community,id);
CREATE INDEX author_queue ON held_submissions(author,created);
CREATE INDEX review_expiry ON held_submissions(created);
