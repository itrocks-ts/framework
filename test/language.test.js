const assert                 = require('node:assert/strict')
const test                   = require('node:test')
const { languageFromHeader } = require('../cjs/language')

test('selects an exact or compatible supported browser language', () => {
	const supported = ['en-US', 'fr-FR']

	assert.equal(languageFromHeader('fr-CA,fr;q=0.9,en;q=0.7', supported, 'en-US'), 'fr-FR')
	assert.equal(languageFromHeader('en-GB;q=0.8,fr-FR;q=0.6', supported, 'fr-FR'), 'en-US')
	assert.equal(languageFromHeader('de-DE,*;q=0.5', supported, 'fr-FR'), 'fr-FR')
	assert.equal(languageFromHeader('de-DE', supported, 'fr-FR'), 'fr-FR')
})

test('loads package catalogs in dependency order before application overrides', async t => {
	const app = require('@itrocks/app-dir')
	const { config } = require('@itrocks/config')
	const { configureLanguages, withRequestLanguage } = require('../cjs/language')
	const { tr } = require('@itrocks/translate')
	const fs = require('node:fs/promises')
	const { tmpdir } = require('node:os')
	const { join } = require('node:path')
	const directory = await fs.mkdtemp(join(tmpdir(), 'itrocks-language-'))
	const originalDirectory = app.appDir
	const originalTranslate = config.translate

	t.after(async () => {
		app.appDir = originalDirectory
		if (originalTranslate === undefined) delete config.translate
		else config.translate = originalTranslate
		assert.ok(directory.startsWith(join(tmpdir(), 'itrocks-language-')))
		await fs.rm(directory, { recursive: true, force: true })
	})

	const files = {
		'node_modules/catalog-base/fr-FR.csv': 'dependency override;base\npackage only;uniquement module\nshared;base\n',
		'node_modules/catalog-base/package.json': JSON.stringify({ name: 'catalog-base', version: '1.0.0' }),
		'node_modules/catalog-feature/fr-FR.csv': 'dependency override;fonction\nmodule override;module\nshared;fonction\n',
		'node_modules/catalog-feature/package.json': JSON.stringify({
			dependencies: { 'catalog-base': '1.0.0' }, name: 'catalog-feature', version: '1.0.0'
		}),
		'node_modules/catalog-missing/package.json': JSON.stringify({ name: 'catalog-missing', version: '1.0.0' }),
		'app/fr-FR.csv': 'module override;application\nshared;application\n',
		'fr-FR.csv': 'shared;racine\n',
		'package.json': JSON.stringify({ name: 'catalog-app', version: '1.0.0' })
	}
	for (const [file, contents] of Object.entries(files)) {
		const path = join(directory, file)
		await fs.mkdir(require('node:path').dirname(path), { recursive: true })
		await fs.writeFile(path, contents)
	}
	// Only the feature is visible at the root; its base catalog is a private pnpm dependency.
	const baseDirectory = join(directory, 'node_modules/.pnpm/catalog-base@1/node_modules/catalog-base')
	await fs.mkdir(require('node:path').dirname(baseDirectory), { recursive: true })
	await fs.rename(join(directory, 'node_modules/catalog-base'), baseDirectory)
	await fs.mkdir(join(directory, 'node_modules/catalog-feature/node_modules'), { recursive: true })
	await fs.symlink(baseDirectory, join(directory, 'node_modules/catalog-feature/node_modules/catalog-base'), 'junction')
	app.appDir = directory
	config.translate = { defaultLanguage: 'en-US', supportedLanguages: ['en-US', 'fr-FR'] }
	configureLanguages()

	const request = language => ({ headers: { 'accept-language': language }, session: {} })
	await withRequestLanguage(request('fr-FR'), () => {
		assert.equal(tr('Dependency override'), 'Fonction')
		assert.equal(tr('Package only'), 'Uniquement module')
		assert.equal(tr('Module override'), 'Application')
		assert.equal(tr('Shared'), 'Racine')
	})
	await withRequestLanguage(request('en-US'), () => assert.equal(tr('Package only'), 'Package only'))
})
