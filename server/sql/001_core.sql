CREATE TYPE member_role AS ENUM ('resident','organizer','volunteer','moderator','manager');
CREATE TABLE people(
 id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL, email text UNIQUE, password text,
 region text NOT NULL DEFAULT '', visible boolean NOT NULL DEFAULT false, avatar text, admin boolean NOT NULL DEFAULT false,
 deleted boolean NOT NULL DEFAULT false, fixture boolean NOT NULL DEFAULT false
);
CREATE TABLE sessions(
 hash text PRIMARY KEY, person int NOT NULL REFERENCES people ON DELETE CASCADE, expires timestamptz NOT NULL, push text UNIQUE
);
CREATE INDEX sessions_by_person ON sessions(person);
CREATE TABLE communities(
 id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL, region text NOT NULL, rules text NOT NULL, private boolean NOT NULL, art text,
 UNIQUE(name,region)
);
CREATE TABLE members(
 community int REFERENCES communities, person int REFERENCES people, role member_role NOT NULL DEFAULT 'resident',
 pending boolean NOT NULL DEFAULT false, reason text, until_at timestamptz, appeal text, PRIMARY KEY(community,person)
);
CREATE INDEX memberships_by_person ON members(person,community);
CREATE TABLE invitations(hash text PRIMARY KEY, community int NOT NULL REFERENCES communities, expires timestamptz NOT NULL);
CREATE TABLE relationships(
 actor int REFERENCES people, other int REFERENCES people, kind text CHECK (kind IN ('follow','block')) NOT NULL,
 CHECK(actor <> other), PRIMARY KEY(actor,other)
);
CREATE TABLE posts(
 id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, community int NOT NULL REFERENCES communities, author int NOT NULL REFERENCES people,
 body text NOT NULL, category text NOT NULL, art text, removed boolean NOT NULL DEFAULT false, created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX feed ON posts(community,id DESC) WHERE NOT removed;
CREATE TABLE images(post int PRIMARY KEY REFERENCES posts ON DELETE CASCADE, content bytea NOT NULL);
CREATE TABLE replies(
 id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, post int NOT NULL REFERENCES posts, author int NOT NULL REFERENCES people, body text NOT NULL, created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX thread ON replies(post,id);
CREATE TABLE reactions(post int REFERENCES posts,person int REFERENCES people,kind text CHECK(kind IN ('like','save')),PRIMARY KEY(post,person,kind));
CREATE TABLE messages(
 id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, community int NOT NULL REFERENCES communities, sender int NOT NULL REFERENCES people, recipient int NOT NULL REFERENCES people,
 body text NOT NULL, created timestamptz NOT NULL DEFAULT now(), seen boolean NOT NULL DEFAULT false, CHECK(sender<>recipient)
);
CREATE INDEX inbox ON messages(community,recipient,id DESC);
CREATE INDEX sent ON messages(community,sender,id DESC);
CREATE TABLE events(
 id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, community int NOT NULL REFERENCES communities, organizer int NOT NULL REFERENCES people, title text NOT NULL,
 place text NOT NULL, starts timestamptz NOT NULL, capacity int NOT NULL CHECK(capacity>0), art text
);
CREATE INDEX calendar ON events(community,starts);
CREATE TABLE rsvps(
 event int REFERENCES events, person int REFERENCES people, position bigint GENERATED ALWAYS AS IDENTITY UNIQUE, PRIMARY KEY(event,person)
);
CREATE INDEX rsvp_order ON rsvps(event,position);
CREATE TABLE requests(
 id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,community int NOT NULL REFERENCES communities, author int NOT NULL REFERENCES people,
 title text NOT NULL, body text NOT NULL, assignee int REFERENCES people, done boolean NOT NULL DEFAULT false, feedback text,
 CHECK(author<>assignee), CHECK(NOT done OR assignee IS NOT NULL)
);
CREATE INDEX help ON requests(community,id DESC);
CREATE TABLE offers(request int REFERENCES requests,person int REFERENCES people,PRIMARY KEY(request,person));
CREATE TABLE reports(
 id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, community int NOT NULL REFERENCES communities, reporter int NOT NULL REFERENCES people,
 kind text NOT NULL, subject int NOT NULL, target int NOT NULL REFERENCES people, reason text NOT NULL, resolved boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX open_reports ON reports(community,reporter,kind,subject) WHERE NOT resolved;
CREATE TABLE notices(
 id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, person int NOT NULL REFERENCES people, community int NOT NULL REFERENCES communities, body text NOT NULL,
 seen boolean NOT NULL DEFAULT false, created timestamptz NOT NULL DEFAULT now(), attempts smallint NOT NULL DEFAULT 0, retry timestamptz DEFAULT now()
);
CREATE INDEX notifications ON notices(person,community,id DESC);
CREATE INDEX outbox ON notices(retry) WHERE retry IS NOT NULL;
CREATE TABLE audit(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor int NOT NULL, community int, action text NOT NULL, request text NOT NULL, target int,
 created timestamptz NOT NULL DEFAULT now(), seal text NOT NULL
);
CREATE INDEX community_audit ON audit(community,id DESC);
CREATE TABLE receipts(person int REFERENCES people, operation uuid, fingerprint text NOT NULL, created timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(person,operation));
