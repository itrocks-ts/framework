import type { Request }             from '@itrocks/action-request'
import { appDir }                   from '@itrocks/app-dir'
import { config }                   from '@itrocks/config'
import type { FastifyServer }       from '@itrocks/fastify'
import type { requestIsSameOrigin } from '@itrocks/fastify'
import { sessionTransaction }      from '@itrocks/fastify'
import { routeOf }                 from '@itrocks/route'
import type { frontScripts }        from '@itrocks/template'
import { createHmac }               from 'node:crypto'
import { createRequire }            from 'node:module'
import { join }                     from 'node:path'

type FastifySetup   = NonNullable<Parameters<FastifyServer['run']>[0]>
type UpgradeRequest = Parameters<typeof requestIsSameOrigin>[0]

interface User
{
	id:   string
	name: string
}

interface SyncAdapter
{
	sync(options: {
		server:           Parameters<FastifySetup>[0]
		path?:            string
		getUser:          (request: UpgradeRequest) => User | undefined
		authorizeSession: (access: { request: UpgradeRequest, session: string, user: User }) => Promise<boolean>
		replaySecret:     string
	}): void
}

const browserScript = '/@itrocks/framework/form-sync.js'
const browserStyle  = '/@itrocks/framework/form-sync.css'
const sessionKey    = 'itrocksFormSync'
const syncClient    = '/@itrocks/sync/dist/client/index.js'

export async function allowFormSync(request: Request, data: unknown): Promise<void>
{
	if (!config.sync?.enabled || (request.action !== 'edit') || (request.ids.length !== 1)) return
	if (!data || (typeof data !== 'object') || !('id' in data) || (data.id == null)) return

	const record = String(data.id)
	if (record !== request.ids[0]) return

	const { session } = request.request
	const user        = syncUser(session)
	if (!user) return

	const room = request.request.url.origin + request.request.publicUrl(routeOf(data))
	if (roomsOf(session, user.id).includes(room)) return

	await sessionTransaction(session, state => {
		const current = syncUser(state)
		if (current?.id !== user.id) return

		const rooms = roomsOf(state, user.id)
		if (!rooms.includes(room)) {
			state[sessionKey] = {
				user:  user.id,
				rooms: [...rooms, room]
			}
		}
	})
}

export function prepareFormSync(sessionSecret: string, scripts: typeof frontScripts): FastifySetup | undefined
{
	if (!config.sync?.enabled) return
	const load                  = createRequire(join(appDir, 'package.json'))
	const { sync }: SyncAdapter = load('@itrocks/sync/fastify')
	const replaySecret          = createHmac('sha256', sessionSecret).update('itrocks:form-sync').digest('hex')

	config.container ??= {}
	const scriptsBefore = config.container.scripts     ?? []
	const stylesBefore  = config.container.styleSheets ?? []
	config.container.scripts     = [...new Set([...scriptsBefore, browserScript])]
	config.container.styleSheets = [...new Set([...stylesBefore, browserStyle])]
	scripts.push(browserScript, syncClient)

	return server => {
		sync({
			server,
			path: config.sync.path,
			replaySecret,
			getUser(request) {
				if (sameOrigin(request)) {
					return syncUser(request.session)
				}
			},
			async authorizeSession({ request, session, user }) {
				await request.session.reload()
				return (syncUser(request.session)?.id === user.id) && roomsOf(request.session, user.id).includes(session)
			}
		})
	}
}

function roomsOf(session: unknown, user: string): string[]
{
	if (!session || (typeof session !== 'object') || !(sessionKey in session)) return []

	const value = session[sessionKey] as { user?: string, rooms?: string[] } | undefined
	return ((value?.user === user) && Array.isArray(value.rooms))
		? value.rooms
		: []
}

function sameOrigin(request: UpgradeRequest): boolean
{
	try {
		return request.headers.origin === new URL(`${request.protocol}://${request.host}`).origin
	}
	catch {
		return false
	}
}

function syncUser(session: unknown): User | undefined
{
	if (!session || (typeof session !== 'object') || !('user' in session)) return
	if (!session.user || (typeof session.user !== 'object')) return

	const user = session.user as { id?: unknown, login?: unknown, name?: unknown }
	const id   = user.id
	if ((typeof id !== 'number') && (typeof id !== 'string') && (typeof id !== 'bigint')) return

	const name = user.name || user.login || id
	return {
		id:   String(id),
		name: String(name)
	}
}
