import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { test } from 'node:test'

const require = createRequire(import.meta.url)
const { appDir } = require('@itrocks/app-dir')
const { File } = require('@itrocks/class-file')
const { routeOf, routes } = require('@itrocks/route')
const { bind } = require('../cjs/dependencies.js')

test('related classes use configured routes before their first HTTP request', () => {
	class RelatedRole {}
	File(join(appDir, 'app', 'related-role.js'))(RelatedRole)
	routes.add('/related-role', '/app/related-role')
	bind()
	assert.equal(routeOf(RelatedRole), '/related-role')
})
