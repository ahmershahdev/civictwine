import { check, demo, pool, transaction } from './db'
check(demo, 403, 'Demo only.')
try {
  await transaction(async (db) => {
    await db.query('select pg_advisory_xact_lock(745924)')
    if ((await db.query('select 1 from people where fixture')).rowCount) return
    const names = [
      'Sofia Rivera',
      'Maya Bennett',
      'Marcus Reed',
      'Lily Chen',
      'Ben Larson',
      'Diane Carter',
      'Ravi Patel',
      'Imani Davis',
      'Sam Wu',
      'Noah Quinn',
      'Lina Avery',
      'James West',
    ]
    const users: number[] = []
    for (const [index, name] of names.entries()) {
      users.push(
        (
          await db.query(
            "insert into people(name,email,region,visible,avatar,fixture,admin) values($1,$2,'Portland, OR',true,$3,true,$4) returning id",
            [
              name,
              'neighbor' + index + '@example.invalid',
              index < 9 ? '/neighbor' + index + '.webp' : null,
              index === 11,
            ],
          )
        ).rows[0].id,
      )
    }
    const groups: number[] = []
    for (const [i, title] of [
      'Maplewood',
      'Garden Club',
      'Weekend Runners',
      'Book Exchange',
      'Oak Hill',
      'Maplewood Board',
    ].entries()) {
      const g = (
        await db.query(
          "insert into communities(name,region,rules,private,art) values($1,'Portland, OR',$2,$3,$4) returning id",
          [
            title,
            'Be kind, keep it local and ask before sharing someone else’s details.',
            i === 5,
            i === 0 ? '/maplewood.webp' : null,
          ],
        )
      ).rows[0].id
      groups.push(g)
      for (const [j, u] of users.entries()) {
        if ((i === 4 || i === 5) && j !== 2) continue
        await db.query('insert into members(community,person,role) values($1,$2,$3)', [
          g,
          u,
          ['resident', 'organizer', 'manager', 'volunteer', 'moderator'][j] ?? 'resident',
        ])
      }
    }
    const [g] = groups
    await db.query("insert into relationships values($1,$2,'follow')", [users[0], users[1]])
    const entries = [
      ['Does anyone know a good spot for a morning walk with a stroller?', 'Question', 5, 210],
      [
        'Found a small set of keys by the library steps. I left them at the front desk.',
        'Lost & found',
        3,
        155,
      ],
      [
        'I’ve got a few extra tomato seedlings ready to go. If you’d like one for your garden, let me know!',
        'General',
        4,
        85,
      ],
      ['The Saturday farmers’ market is back on Maple Street! 🌻', 'Announcement', 1, 24],
    ] as const
    for (const [text, category, author, minutes] of entries) {
      const market = author === 1
      const body = market
        ? text +
          '\nFresh flowers, local produce, and the best sourdough in town. Stop by between 9 am and 2 pm this weekend.'
        : text
      const p = (
        await db.query(
          "insert into posts(community,author,category,body,created,art) values($1,$2,$3,$4,now()-$5::int*interval '1 minute',$6) returning id",
          [g, users[author], category, body, minutes, market ? '/market.webp' : null],
        )
      ).rows[0].id
      if (market) {
        for (const person of users.slice(2))
          await db.query("insert into reactions values($1,$2,'like')", [p, person])
        for (const [i, reply] of [
          'See you there!',
          'The peaches are amazing.',
          'I’ll bring the kids.',
        ].entries())
          await db.query('insert into replies(post,author,body) values($1,$2,$3)', [
            p,
            users[i + 2],
            reply,
          ])
      }
    }
    for (const [i, [title, place, hour]] of [
      ['Community garden day', 'Maplewood Garden', 10],
      ['Movie in the park', 'Vermont Hills Park', 19],
      ['Neighborhood coffee walk', 'Birch Street Café', 9],
    ].entries()) {
      await db.query(
        `insert into events(community,organizer,title,place,starts,capacity)
 values($1,$2,$3,$4,(date_trunc('day',now() at time zone 'America/Los_Angeles')+make_interval(days=>$5,hours=>$6)) at time zone 'America/Los_Angeles',20)`,
        [g, users[1], title, place, 2 + i * 2, hour],
      )
    }
    await db.query(
      "insert into requests(community,author,title,body) values($1,$2,'Borrow a step ladder','I need a short ladder for an hour to put up curtains.'),($1,$3,'Help moving a bookshelf','Could someone help carry a bookshelf upstairs this Saturday?')",
      [g, users[5], users[6]],
    )
    await db.query(
      "insert into messages(community,sender,recipient,body) values($1,$2,$3,'Want to walk over to the market on Saturday?'),($1,$4,$3,'Thanks for helping out at the garden!')",
      [g, users[3], users[0], users[2]],
    )
    await db.query(
      "insert into notices(person,community,body) values($1,$2,'Welcome to Maplewood. Read the community rules before posting.')",
      [users[0], g],
    )
  })
} finally {
  await pool.end()
}
