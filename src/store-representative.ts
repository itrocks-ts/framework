import { fileOf }              from '@itrocks/class-file'
import { Type }                from '@itrocks/class-type'
import { representativeOf }    from '@itrocks/class-view'
import { JSON }                from '@itrocks/store'
import type { PropertyStore }  from '@itrocks/store'
import { Store as SuperStore } from '@itrocks/store'

export function Store(name?: string | false): ClassDecorator & PropertyDecorator & ParameterDecorator

export function Store(name: typeof JSON): PropertyDecorator & ParameterDecorator

export function Store(name: string, format: typeof JSON): PropertyDecorator & ParameterDecorator

export function Store(format: typeof JSON, name: string): PropertyDecorator & ParameterDecorator

export function Store(name: PropertyStore = '', second?: string | typeof JSON)
{
	return function (target: object, property?: string | symbol, descriptorOrIndex?: PropertyDescriptor | number)
	{
		if ((property !== undefined) || (typeof descriptorOrIndex === 'number')) {
			const callback =
				((typeof name === 'string') && (second === JSON)) ? SuperStore(name, JSON) :
				((name === JSON) && (typeof second === 'string')) ? SuperStore(JSON, second) :
				(name === JSON) ? SuperStore(JSON) :
				SuperStore(name)
			if (typeof descriptorOrIndex === 'number') {
				callback(target, property, descriptorOrIndex)
			}
			else {
				callback(target, property!)
			}
			return
		}
		if ((name === JSON) || (second !== undefined)) {
			throw new TypeError('@Store(JSON) requires a property')
		}
		// During module evaluation, class-file registers the file only after the decorators have run.
		if (fileOf(target)) {
			representativeOf(target as Type)
		}
		SuperStore(name)(target as Type)
	}
}
