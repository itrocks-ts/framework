import { build }    from '@itrocks/build/build.js'
import { RowNames } from '@itrocks/edit-components/row-names.js'

const actionsSelector    = '> header > ul.general.actions'
const componentRows      = 'table.component-table[data-row-token] > tbody'
const linkedObjects      = 'ul[data-type=objects]'
const participantsClass  = 'sync-participants'
const recordEditor       = 'form[data-action="edit"][data-route][data-id]'
const rowKey             = ':scope > .row-selection > input[type="hidden"][name$=".id"]'
const syncClient         = new URL('../sync/dist/client/index.js', import.meta.url).href

const { cursor, defaultPlugins, presence, range, sync } = await import(syncClient)
const plugins = [...defaultPlugins(), cursor(), range()]

if (typeof presence === 'function') {
	build<HTMLUListElement>(`${recordEditor} ${actionsSelector}`, actions => {
		if (actions.nextElementSibling?.classList.contains(participantsClass)) return

		const participants = actions.ownerDocument.createElement('div')
		participants.className = participantsClass
		actions.after(participants)
	})
	plugins.push(presence({ selector: `:scope ${actionsSelector} + div.${participantsClass}` }))
}

sync({
	collections: [{
		selector: componentRows,
		items:    ':scope > tr:not([data-default-row])',
		key:      rowKey,
		create:   createComponentRow
	}, {
		selector: linkedObjects,
		key:      ':scope > input[type=hidden][name]',
		create:   createLinkedObjectRow
	}],
	ignore:     '[data-form-action], [data-default-row] *',
	inputPairs: {
		selector: `input[data-type=object], ${linkedObjects} > li > input:not([type=hidden])`,
		applied: renderLinkedInput
	},
	plugins,
	selector: recordEditor,
	server:   new URL('../sync', import.meta.url),
	session:  sessionOf
})

function createComponentRow(collection: Element): Element | undefined
{
	const table    = collection.closest('table')
	const template = table?.nextElementSibling
	const token    = table?.dataset.rowToken
	if (!token || !(template instanceof HTMLTemplateElement)) return

	let index = 0
	for (const row of collection.children) {
		const key      = row.querySelector<HTMLInputElement>(rowKey)
		const rowIndex = key?.name.match(/\.(\d+)\.id$/)
		if (rowIndex) {
			index = Math.max(index, Number(rowIndex[1]))
		}
	}
	const fragment = document.importNode(template.content, true)
	new RowNames(token).prepare(fragment, index + 1)
	return fragment.firstElementChild ?? undefined
}

function createLinkedObjectRow(collection: Element): Element | undefined
{
	const model = collection.lastElementChild
	if (!model) return
	const row = model.cloneNode(false) as Element
	for (const control of model.querySelectorAll<HTMLInputElement>(':scope > input')) {
		const input = control.cloneNode(false) as HTMLInputElement
		input.removeAttribute('data-last-value')
		input.defaultValue = ''
		input.value        = ''
		if (input.type !== 'hidden') {
			input.classList.add('empty')
			input.placeholder = '+'
		}
		row.append(input)
	}
	return row
}

function renderLinkedInput(input: HTMLInputElement): void
{
	input.classList.toggle('empty', !input.value)
	const item = input.parentElement
	if (!item?.matches(`${linkedObjects} > li`)) return

	if (input.value) {
		input.removeAttribute('placeholder')
	}
	else {
		input.placeholder = '+'
	}
	const widthText = Array.from(item.childNodes).find(node => node.nodeType === Node.TEXT_NODE)
	if (widthText) {
		widthText.textContent = input.value || input.placeholder
	}
}

function sessionOf(form: HTMLFormElement): string
{
	const { id, route } = form.dataset
	if (!id || !route) return ''

	const url = new URL(route, form.baseURI)
	return url.origin + url.pathname
}
