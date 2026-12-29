import * as SecureStore from 'expo-secure-store'
import * as Crypto from 'expo-crypto'
import type { Draft } from '../../shared/model'
export const base = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:4310'
export function destination(url: string) {
  const parts = /^civictwine:\/\/groups\/([1-9]\d{0,9})\/(feed|events|help|chat)$/.exec(url)
  if (!parts || Number(parts[1]) > 2147483647) return null
  const tabs = { feed: 'Feed', events: 'Events', help: 'Help', chat: 'Chat' } as const
  return { group: Number(parts[1]), tab: tabs[parts[2] as keyof typeof tabs] }
}
export const key = 'civic.session.v1'
export class Rejected extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}
export async function request<T>(
  path: string,
  session?: string,
  body?: object,
  op: string = Crypto.randomUUID(),
): Promise<T> {
  if (
    !base.startsWith('https://') &&
    !(__DEV__ && /^http:\/\/(10\.0\.2\.2|localhost|127\.0\.0\.1):\d+$/.test(base))
  )
    throw Error('Set EXPO_PUBLIC_API_URL to an HTTPS endpoint.')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  try {
    const response = await fetch(base + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      credentials: 'omit',
      headers: {
        'Content-Type': 'application/json',
        'X-Client': 'native',
        'X-Civic': '1',
        'Idempotency-Key': op,
        ...(session ? { Authorization: 'Bearer ' + session } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    const data = await response.json()
    if (!response.ok) throw new Rejected(data.error, response.status)
    return data
  } finally {
    clearTimeout(timer)
  }
}
export const draftKey = (user: number) => 'drafts.v1.' + user
export async function load(user: number): Promise<Draft[]> {
  const data = await SecureStore.getItemAsync(draftKey(user))
  return data ? JSON.parse(data) : []
}
export async function store(user: number, drafts: Draft[]) {
  const json = JSON.stringify(drafts)
  if (drafts.length > 5 || encodeURIComponent(json).replace(/%../g, 'x').length > 1800)
    throw Error('Draft storage is full. Sync or discard a draft first.')
  await SecureStore.setItemAsync(draftKey(user), json)
}
export async function flush(
  user: number,
  session: string,
  drafts: Draft[],
  update: (items: Draft[]) => void,
) {
  let queue = drafts.filter((d) => d.user === user)
  while (queue.length) {
    const first = queue[0]
    await request(
      first.group + '/actions',
      session,
      { type: 'post', body: first.body, category: first.category },
      first.operation,
    )
    queue = queue.slice(1)
    await store(user, queue)
    update(queue)
  }
}
