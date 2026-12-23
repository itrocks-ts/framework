import type { Type }       from '@itrocks/class-type'
import { CollectionType }  from '@itrocks/property-type'
import { jsonExpression }  from '@itrocks/schema-to-mysql'
import { jsonExtract }     from '@itrocks/schema-to-mysql'
import { LogicalFunction } from '@itrocks/sql-functions'
import { SqlFunction }     from '@itrocks/sql-functions'
import { JSON }            from '@itrocks/store'
import { storeFormatOf }   from '@itrocks/store'
import { storeOf }         from '@itrocks/store'
import { ReflectProperty } from './reflect-property'

const paths = new WeakMap<ReflectProperty<any>, { column: ReflectProperty<any>, path: string[] }>()

export function isJson(property: ReflectProperty<any>): boolean
{
	return storeFormatOf(property.class.type, property.name) === JSON
}

export function jsonColumnOf(parent: ReflectProperty<any>, name: string): ReflectProperty<any> | undefined
{
	const context = paths.get(parent)
	if (!context && !isJson(parent)) return
	const type = (parent.type instanceof CollectionType)
		? parent.type.elementType.lead
		: parent.type.lead
	if (typeof type !== 'function') return
	const property = new ReflectProperty(type as Type<any>, name)
	if (!property.type || (storeFormatOf(type as Type, name as never) === false)) return
	const storage = storeOf(type as Type, name as never)
	const key     = ((typeof storage === 'string') && storage) || name
	const path    = [...(context?.path ?? [])]
	if (parent.type instanceof CollectionType) {
		path.push('*')
	}
	path.push(key)
	paths.set(property, { column: context?.column ?? parent, path })
	return property
}

export function jsonColumnSql(property: ReflectProperty<any>, alias: string, extract = false): string | undefined
{
	const context = paths.get(property)
	if (!context) return
	const storage = storeOf(context.column.class.type, context.column.name)
	const name    = storage as string
	const quote   = String.fromCharCode(96)
	const column  = quote + alias.replaceAll(quote, quote + quote) + quote + '.'
		+ quote + name.replaceAll(quote, quote + quote) + quote
	const type   = property.type.lead
	const scalar =
		(type === String) ? 'string' :
		(type === Date)   ? 'datetime' :
		(type === Number) ? 'decimal' :
		'integer'
	return extract
		? jsonExtract(column, context.path)
		: jsonExpression(column, context.path, scalar)
}

export function jsonMultiplicityOf(property: ReflectProperty<any>)
{
	if (paths.get(property)?.path.includes('*')) {
		return 'many' as const
	}
	return (isJson(property) || paths.has(property))
		? 'one' as const
		: undefined
}

export function jsonPathOf(property: ReflectProperty<any>)
{
	return paths.get(property)
}

export function jsonPredicateSql(
	property: ReflectProperty<any>, alias: string, value: unknown, values: unknown[]
): string | undefined
{
	const context = paths.get(property)
	if (!context?.path.includes('*')) return
	const array  = jsonColumnSql(property, alias, true)!
	const render = (operand: unknown): string =>
	{
		if (operand instanceof LogicalFunction) {
			return '(' + operand.operands.map(render).join(' ' + operand.operator + ' ') + ')'
		}
		if (Array.isArray(operand)) {
			return operand.length
				? ('(' + operand.map(render).join(' OR ') + ')')
				: '1 = 0'
		}
		if (operand instanceof SqlFunction) {
			throw new TypeError('JSON array criteria support equality and membership')
		}
		values.push(operand)
		return '? MEMBER OF (' + array + ')'
	}
	return render(value)
}
