import assert            from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test }          from 'node:test'

const require = createRequire(import.meta.url)
const { Store } = require('../cjs/store-representative.js')
const { File } = require('@itrocks/class-file')
const { ReflectClass } = require('@itrocks/reflect')
const { JSON: STORE_JSON, storeFormatOf, storeOf } = require('@itrocks/store')

test('discovers stored properties when the module file is registered after the decorator', () => {
	const filename = require.resolve('./fixtures/city.js')
	const { City } = require(filename)
	Store()(City)
	File(filename)(City)
	assert.equal(new ReflectClass(City).propertyTypes.name.type, String)
})

test('forwards JSON and explicit property storage', () =>
{
	class Model {}
	Store(STORE_JSON)(Model.prototype, 'settings')
	Store('caption')(Model.prototype, 'name')
	assert.equal(storeOf(Model, 'settings'), 'settings')
	assert.equal(storeFormatOf(Model, 'settings'), STORE_JSON)
	Store('custom_one', STORE_JSON)(Model.prototype, 'first')
	Store(STORE_JSON, 'custom_two')(Model.prototype, 'second')
	assert.equal(storeOf(Model, 'first'), 'custom_one')
	assert.equal(storeOf(Model, 'second'), 'custom_two')
	assert.equal(storeFormatOf(Model, 'first'), STORE_JSON)
	assert.equal(storeFormatOf(Model, 'second'), STORE_JSON)
	assert.equal(storeOf(Model, 'name'), 'caption')
	assert.throws(() => Store(STORE_JSON)(Model), /requires a property/)
})

test('keeps class storage and forwards excluded getters to property storage', () =>
{
	class Model
	{

		name = 'Example'

		get preview()
		{
			return this.name
		}

	}
	Store('models')(Model)
	Store(false)(Model.prototype, 'preview', Object.getOwnPropertyDescriptor(Model.prototype, 'preview'))
	assert.equal(storeOf(Model), 'models')
	assert.equal(storeOf(Model, 'preview'), false)
	assert.equal(new Model().preview, 'Example')
})
