ALTER TABLE people ADD COLUMN username text;
CREATE UNIQUE INDEX people_username ON people(username);

CREATE FUNCTION new_username() RETURNS text LANGUAGE plpgsql VOLATILE AS $$
DECLARE
  colors constant text[] := ARRAY[
    'blue','calm','cool','dawn','deep','fern','gold','jade','lake','lime',
    'mint','mist','moon','oak','pine','plum','red','rose','sage','sea',
    'sky','snow','soft','star','sun','teal','warm','wild','wind','wise'
  ];
  animals constant text[] := ARRAY[
    'ant','bat','bear','bee','bird','cat','crab','crow','deer','dog',
    'dove','duck','elk','finch','fish','fox','frog','hare','hawk','jay',
    'kiwi','koala','lynx','moth','newt','orca','otter','owl','puma','seal',
    'swan','wolf','wren','yak'
  ];
  candidate text;
BEGIN
  FOR attempt IN 1..24 LOOP
    candidate := colors[1 + floor(random()*cardinality(colors))::int]
              || animals[1 + floor(random()*cardinality(animals))::int]
              || (CASE WHEN attempt <= 4 THEN 10 + floor(random()*90)::int
                       ELSE 100 + floor(random()*9900)::int END)::text;
    -- Skip a candidate another registration is reserving until commit.
    IF pg_try_advisory_xact_lock(742, hashtext(candidate))
       AND NOT EXISTS (SELECT 1 FROM people WHERE username=candidate) THEN
      RETURN candidate;
    END IF;
  END LOOP;
  RAISE EXCEPTION 'Could not allocate a username';
END;
$$;

ALTER TABLE people ALTER COLUMN username SET DEFAULT new_username();
UPDATE people SET username = new_username() WHERE NOT deleted;
ALTER TABLE people ADD CONSTRAINT active_username CHECK (
  (deleted AND username IS NULL) OR
  (NOT deleted AND username IS NOT NULL AND username ~ '^[a-z]{5,9}[0-9]{2,4}$')
);
