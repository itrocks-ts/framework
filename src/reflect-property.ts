import { ObjectOrType }          from '@itrocks/class-type'
import { componentOf }           from '@itrocks/composition'
import { HtmlContainer }         from '@itrocks/core-transformers'
import { CollectionType }        from '@itrocks/property-type'
import { readOnlyOf }            from '@itrocks/read-only'
import { ReflectProperty as RP } from '@itrocks/reflect'
import { applyTransformer }      from '@itrocks/transformer'
import { EDIT, HTML, OUTPUT }    from '@itrocks/transformer'
import { ReflectClass }          from './reflect-class'

type FormControl = <T extends object>(value: unknown, target: ObjectOrType<T>, property: keyof T)
	=> Promise<unknown>

let formControl: FormControl = (value, object, property) => editValue(value, object, property, HTML)

function editValue<T extends object>(value: unknown, object: ObjectOrType<T>, property: keyof T, format: string)
{
	return applyTransformer(value, object, property, format, readOnlyOf(object, property) ? OUTPUT : [EDIT, OUTPUT])
}

export function formControlDependsOn(render: FormControl): void
{
	formControl = render
}

export class ReflectProperty<T extends object, K extends keyof T = keyof T> extends RP<T, K>
{

	get class()
	{
		const value = super.class
		Object.defineProperty(this, 'class', { configurable: true, enumerable: false, value, writable: true })
		return value ? new ReflectClass<T>(value.object ?? value.type) : value
	}

	async edit(format: string = HTML): Promise<any>
	{
		const object = this.object ?? this.class.type
		if (await this.invisible(format, EDIT)) return ''
		if ((format === HTML) && this.subFields && readOnlyOf(object, this.name)) {
			return this.output(format)
		}
		const value = this.object ? this.object[this.name] : undefined
		return (format === HTML)
			? formControl<T>(await value, object, this.name)
			: editValue<T>(await value, object, this.name, format)
	}

	private async invisible(format: string, action: typeof EDIT | typeof OUTPUT)
	{
		// Property view needs the composed reflection classes.
		const { visibilityOf } = require('@itrocks/property-view') as typeof import('@itrocks/property-view')
		const visibility = await visibilityOf(this.object ?? this.class.type, this.name, format, action, () => this.value)
		return visibility === 'invisible'
	}

	async output(format: string = HTML, askFor?: HtmlContainer): Promise<any>
	{
		const object = this.object ?? this.class.type
		if (await this.invisible(format, OUTPUT)) return ''
		const value = this.object ? await this.object[this.name] : undefined
		return applyTransformer<T>(value, object, this.name, format, OUTPUT, askFor)
	}

	async outputMandatoryContainer(format: string = HTML)
	{
		return this.output(format, new HtmlContainer(true))
	}

	async outputOptionalContainer(format: string = HTML)
	{
		return this.output(format, new HtmlContainer(false))
	}

	get singleField()
	{
		return !this.subFields
	}

	get subFields()
	{
		const { SubFields, subFormOf } = require('@itrocks/property-view') as typeof import('@itrocks/property-view')
		const target = this.object ?? this.class.type
		return (subFormOf(target, this.name) === SubFields)
			&& componentOf(target, this.name)
			&& (this.type instanceof CollectionType)
	}

}
