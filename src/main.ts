import { Action }                 from '@itrocks/action'
import { needOf }                 from '@itrocks/action'
import { actionRequestDependsOn } from '@itrocks/action-request'
import { InvalidSelectionError }  from '@itrocks/action-request'
import { Request }                from '@itrocks/action-request'
import { appDir }                 from '@itrocks/app-dir'
import { resolveFilePath }        from '@itrocks/app-dir'
import { isAnyType }              from '@itrocks/class-type'
import { config }                 from '@itrocks/config'
import { FastifyServer }          from '@itrocks/fastify'
import { sessionTransaction }     from '@itrocks/fastify'
import { FileStore }              from '@itrocks/fastify-file-session-store'
import { bindListSelection }      from '@itrocks/list-selection'
import { Headers }                from '@itrocks/request-response'
import { Response }               from '@itrocks/request-response'
import { loadRoutes, routes }     from '@itrocks/route'
import { sessionDependsOn }       from '@itrocks/session'
import { storeOf }                from '@itrocks/store'
import { frontScripts }           from '@itrocks/template'
import { lang }                   from '@itrocks/translate'
import { randomBytes }            from 'node:crypto'
import { join }                   from 'node:path'
import { normalize }              from 'node:path'
import { prepareFormSync }        from './form-sync'
import { withRequestLanguage }    from './language'
import { servers }                from './servers'

type ActionFunction = (request: Request) => Promise<Response>
type ActionObject   = Record<string, ActionFunction>

const ephemeralSessionSecret = randomBytes(32).toString('base64url')

frontScripts.push(
	'/lib/air-datepicker/locale/en.js',
	'/lib/air-datepicker/locale/fr.js'
)

function appendVary(headers: Headers, value: string): void
{
	const name   = Object.keys(headers).find(name => (name.toLowerCase() === 'vary')) ?? 'Vary'
	const values = (headers[name] ?? '').split(',').map(value => value.trim()).filter(Boolean)
	if (!values.some(current => (current.toLowerCase() === value.toLowerCase()))) {
		values.push(value)
	}
	headers[name] = values.join(', ')
}

function defaultHeader(headers: Headers, name: string, value: string): void
{
	if (!Object.keys(headers).some(current => (current.toLowerCase() === name.toLowerCase()))) {
		headers[name] = value
	}
}

async function execute(request: Request): Promise<Response>
{
	// Saved-list reads share the business list's access policy; writes enforce authentication and ownership.
	const accessAction = (request.action === 'custom-list') ? 'list' : request.action
	// Access control
	if (
		(config.access?.free !== '*')
		&& !request.request.session.user
		&& !config.access?.free?.includes(request.route + '/' + request.action)
		&& !config.access?.free?.includes(request.route + '/' + accessAction)
	) {
		request.action = 'login'
		request.route  = '/user'
	}

	// Resolve action class or function module
	const module = routes.resolve(request.route + '/' + request.action)

	// undefined module
	if (!module) {
		console.error('Action ' + request.route + '/' + request.action + ' not found')
		throw 'Action ' + request.route + '/' + request.action + ' not found'
	}

	// ActionClass module
	if (isAnyType(module)) {
		const action = (new module) as ActionObject
		if (request.format in action) {
			const need = needOf(action)
			if ((need.need === 'object') && (request.data.selectionMode !== undefined)) {
				try {
					if (!(await request.resolveSelection()).length)
						return new Response('The selection is empty.', 409)
				}
				catch (error) {
					if (error instanceof InvalidSelectionError) return new Response(error.message, 409)
					throw error
				}
			}
			if (
				need.alternative
				&& (need.alternative !== request.action)
				&& (
					((need.need === 'object') && !request.ids.length)
					|| ((need.need === 'Store') && !storeOf(request.type))
				)
			) {
				request.action = need.alternative
				return execute(request)
			}
			if ((need.need === 'object') && !request.ids.length && !request.request.data.confirm) {
				console.error('Action ' + request.route + '/' + request.action + ' needs at least one object')
				throw 'Action ' + request.route + '/' + request.action + ' needs at least one '
			}
			return toResponse(await action[request.format](request))
		}
	}

	// ActionFunction module
	return toResponse(await module(request))
}

export async function run()
{
	await loadRoutes(routes, config.routes ?? {})
	actionRequestDependsOn({
		getModule:      routes.resolve.bind(routes),
		isDomainObject: object => isAnyType(object) && !(object.prototype instanceof Action)
	})
	bindListSelection({ runList: execute, transaction: sessionTransaction })

	const sessionStore = new FileStore(resolveFilePath(appDir, config.session.path))
	sessionDependsOn({ store: sessionStore })

	const secret = config.session.secret ?? config.secret ?? ephemeralSessionSecret
	const server = new FastifyServer({
		assetPath: appDir,
		cookie:    config.session.cookie,
		execute:   request => withRequestLanguage(request, async () => {
			const response = await execute(new Request(request))
			appendVary(response.headers, 'Accept-Language')
			defaultHeader(response.headers, 'Content-Language', lang())
			return response
		}),
		favicon:          config.container?.favicon ?? normalize(join(__dirname, '../favicon.png')),
		fileSize:         config.server.fileSize,
		frontScripts,
		headers:          config.server.headers,
		host:             config.server.host,
		manifest:         config.container?.manifest,
		port:             config.server.port,
		proxyKeepsPrefix: config.server.proxyKeepsPrefix,
		rolling:          config.session.rolling,
		sameOrigin:       config.server.sameOrigin,
		scriptCalls:      ['loadCss', 'loadScript'],
		secret,
		secure:           config.server.secure ?? 'auto',
		store:            sessionStore
	})
	await server.run(prepareFormSync(secret, frontScripts))
	servers.push(server)
}

function toResponse(mixedResponse: Response | string)
{
	return (typeof mixedResponse === 'string')
		? new Response(mixedResponse)
		: mixedResponse
}
