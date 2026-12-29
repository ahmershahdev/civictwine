export type Role = 'resident' | 'volunteer' | 'organizer' | 'moderator' | 'manager'
export type Person = {
  username: string
  id: number
  name: string
  avatar: string | null
  region: string
  role: Role
  following: boolean
}
export type Group = {
  id: number
  name: string
  region: string
  rules: string
  private: boolean
  art: string | null
  count: number
  status: 'member' | 'pending' | 'outside' | 'banned'
  role: Role | null
  reason: string | null
  appeal: string | null
}
export type Me = {
  username: string
  id: number
  name: string
  avatar: string | null
  region: string
  visible: boolean
  admin: boolean
  fixture: boolean
  mfa: boolean
  email: string
}
export type Home = { me: Me; groups: Group[]; blocked: { id: number; name: string }[] }
export type Post = {
  id: number
  author: number
  body: string
  created: string
  category: string
  art: string | null
  image: boolean
  likes: number
  liked: boolean
  saved: boolean
  replies: { id: number; author: number; body: string }[]
}
export type Gathering = {
  id: number
  title: string
  place: string
  starts: string
  organizer: number
  capacity: number
  art: string | null
  total: number
  position: number | null
}
export type Task = {
  id: number
  title: string
  body: string
  author: number
  offers: number[]
  assignee: number | null
  done: boolean
  feedback: string | null
}
export type Message = {
  id: number
  sender: number
  recipient: number
  body: string
  seen: boolean
  created: string
}
export type Held = {
  id: number
  author: number
  reason: string
  created: string
  submission: {
    type: 'post' | 'reply' | 'request'
    body: string
    title?: string
    category?: string
  }
}
export type Board = {
  pending: Held[]
  people: Person[]
  posts: Post[]
  events: Gathering[]
  requests: Task[]
  messages: Message[]
  notices: { id: number; body: string; seen: boolean; created: string }[]
}
export type Review = {
  held: Held[]
  members: {
    username: string
    id: number
    name: string
    role: Role
    pending: boolean
    permanent: boolean
    reason: string | null
    appeal: string | null
  }[]
  reports: {
    id: number
    kind: string
    submitted: boolean
    subject: number
    target: number
    reason: string
    content: string
  }[]
  audit: {
    id: string
    action: string
    actor: number
    target: number | null
    created: string
    verified: boolean
  }[]
  stats: { posts: number; events: number; requests: number }
}
export function canReview(role: Role | null) {
  return role === 'manager' || role === 'moderator'
}
export function canHost(role: Role | null) {
  return canReview(role) || role === 'organizer'
}
export const categories = [
  'General',
  'Announcement',
  'Question',
  'Recommendation',
  'Lost & found',
] as const
export type Draft = {
  user: number
  group: number
  operation: string
  body: string
  category: (typeof categories)[number]
}
export function attendance(e: Gathering) {
  if (e.position) return e.position <= e.capacity ? 'Going' : 'Waitlisted'
  return e.total >= e.capacity ? 'Join waitlist' : 'RSVP'
}
