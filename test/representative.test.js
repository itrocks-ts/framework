require('@itrocks/class-file/automation')

const { Representative }        = require('@itrocks/class-view')
const { representativeValueOf } = require('@itrocks/class-view')
const { storeOutput }           = require('@itrocks/core-transformers')
const { Store }                 = require('@itrocks/store')
const assert                    = require('node:assert/strict')
const { test }                  = require('node:test')
const { bind }                  = require('../cjs/dependencies')
const { Address }               = require('./fixtures/address')
const { City }                  = require('./fixtures/city')

test('nested object labels keep plain text until HTML output', async () =>
{
	bind()
	Representative('name')(City)
	Store()(City)
	Representative('city')(Address)
	Store()(Address)

	const city    = Object.assign(new City(), { name: 'A & B <C>' })
	const address = Object.assign(new Address(), { city })

	assert.equal(await representativeValueOf(address), city.name)
	assert.equal(await storeOutput(address), 'A &amp; B &lt;C&gt;')
})
