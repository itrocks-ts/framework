[![npm version](https://img.shields.io/npm/v/@itrocks/framework?logo=npm)](https://www.npmjs.org/package/@itrocks/framework)
[![npm downloads](https://img.shields.io/npm/dm/@itrocks/framework)](https://www.npmjs.org/package/@itrocks/framework)
[![GitHub](https://img.shields.io/github/last-commit/itrocks-ts/framework?color=2dba4e&label=commit&logo=github)](https://github.com/itrocks-ts/framework)
[![issues](https://img.shields.io/github/issues/itrocks-ts/framework)](https://github.com/itrocks-ts/framework/issues)
[![discord](https://img.shields.io/discord/1314141024020467782?color=7289da&label=discord&logo=discord&logoColor=white)](https://25.re/ditr)

# it.rocks framework

RAD framework for intuitive web application development, blending data and domain-driven design with modular architecture.

*This documentation was written by an artificial intelligence and may contain errors or approximations.
It has not yet been fully reviewed by a human. If anything seems unclear or incomplete,
please feel free to contact the author of this package.*

## Installation

```bash
npm i @itrocks/framework
```

In a typical it.rocks application you install the framework together with
the modules that provide your domain model, actions and UI pieces. The
framework itself focuses on wiring everything together.

## Usage

Importing `@itrocks/framework` has two main effects:

- it boots the framework at runtime (composition of modules, configuration
  loading, HTTP server and main loop),
- it exposes enhanced reflection helpers `ReflectClass` and
  `ReflectProperty` that integrate with the rest of the it.rocks
  ecosystem.

Most of the time you do **not** import low‑level files from this package
directly. Instead you:

1. Start your application by importing the compiled entry point
   `@itrocks/framework/cjs/framework.js` (or the plain `@itrocks/framework`
   export from Node when appropriate).
2. Use `ReflectClass` / `ReflectProperty` from `@itrocks/framework` when you
   need reflection that understands it.rocks‑specific concepts such as
   `uses` and HTML transformers.

### Minimal bootstrap example

The simplest way to start an it.rocks application is to import the
framework once at startup. It will:

- scan configuration files (`config.yaml`, `local.yaml`) of your
  application and its dependencies,
- compose all registered modules (actions, routes, templates, stores,
  transformers, …),
- build the default action workflow,
- bind framework dependencies,
- run the main server loop.

```ts
// index.ts
import '@itrocks/framework'

```

When this file is executed with Node (after TypeScript compilation), the
framework starts automatically and exposes your routes and actions.

Application code that must run after module composition but before the HTTP
server starts can register an initializer without loading domain decorators
during bootstrap:

```ts
import { beforeFrameworkRun } from '@itrocks/framework'

beforeFrameworkRun(() => import('./src/dependencies'))
```

### Applications in subdirectories

The framework supports public mount paths such as `/showtime/`. The reverse proxy sets `X-Forwarded-Prefix: /showtime`;
no business routes or filesystem paths need that prefix. Rendering uses the current request's public URL callback,
including framework URL-valued data attributes. The home container supplies a `<base>` for browser-relative endpoints
and the import map. Application containers must provide the same base element before their scripts and links.
Application browser code should use base-relative endpoints or resolve them against `document.baseURI`.

For an Apache proxy, map `/showtime/` to `http://127.0.0.1:3456/` with `ProxyPass` and set the prefix header
within that location. This mapping removes the prefix before forwarding. For proxies that forward the full
public path, set `server.proxyKeepsPrefix: true`. See the [Apache example for Sync](docs/dependencies.md#apache-reverse-proxy)
if the application uses collaborative editing.

### Collaborative form editing

Install [`@itrocks/sync`](https://github.com/itrocks-ts/sync) to enable collaboration on existing records in
standard edit forms. The framework reads the package configuration at startup and starts the WebSocket route.
See [form editing and Sync](docs/dependencies.md#collaborative-form-editing) for the access policy and proxy setup.

### Request languages

The framework can select one translation catalog for each request without sharing language state between concurrent
requests. Templates and translation keys are written in English. Configure the supported languages in the application
configuration:

```yaml
translate:
  defaultLanguage: fr-FR
  supportedLanguages:
    - en-US
    - fr-FR
```

The language stored in `request.session.language` takes precedence. Otherwise, the framework negotiates the
`Accept-Language` header, matching an exact locale first and then its base language. Unsupported values fall back to
`defaultLanguage`. The framework loads each `<language>.csv` catalog from installed packages in dependency order,
then from the application’s `app/` directory and root. Application entries override package entries. English needs
no catalog because it is the source language. Every response includes `Content-Language` and varies on `Accept-Language`.

Catalog rows contain lowercase, context-free fragments. Sentence periods stay in templates so the translation engine
can translate each sentence independently and restore contextual capitalization.

### Using framework reflection helpers

`ReflectClass` and `ReflectProperty` behave like their counterparts from
`@itrocks/reflect`, but they add framework‑level knowledge:

- `ReflectClass` understands mixins declared through `@itrocks/uses` and
  merges their property types,
- `ReflectProperty` is able to render property values using
  transformers from `@itrocks/transformer` and
  `@itrocks/core-transformers`.

```ts
import type { ObjectType }              from '@itrocks/class-type'
import { ReflectClass }                 from '@itrocks/framework'
import { EmailAddress, emailAddressOf } from '@itrocks/email-address'

class User {
  @EmailAddress()
  email = ''

  name = ''
}

async function renderUserSummary(user: User) {
  const reflectClass = new ReflectClass<User>(User as ObjectType<User>)
  const properties   = reflectClass.properties

  const result: Record<string, string> = {}

  for (const property of properties) {
    const isEmail = emailAddressOf(User, property.name as keyof User)
    const value   = await property.output()

    result[property.name] = isEmail ? `<a href="mailto:${value}">${value}</a>` : String(value ?? '')
  }

  return result
}
```

In this example:

- `ReflectClass` gives you `ReflectProperty` instances rather than the
  bare properties from `@itrocks/reflect`,
- each `ReflectProperty` can render its value using configured
  transformers (`property.output()`),
- you can combine metadata from other packages (like
  `@itrocks/email-address`) to build higher‑level behaviour.

## API

`@itrocks/framework` exposes its bootstrap initializer, two reflection helpers and the side‑effect
of bootstrapping the framework when its main module is imported.

### Framework bootstrap (side‑effect of importing `@itrocks/framework`)

When the compiled JavaScript entry point (`cjs/framework.js`) is loaded,
the following steps are executed:

1. `scanConfigFiles()` from `@itrocks/config` is called to build the
   global `config` object from all discovered `config.yaml` / `local.yaml`
   files.
2. The application composition is built with `compose()` from
   `@itrocks/compose`, wiring stores, actions, routes, templates and other
   components declared by installed modules.
3. `build()` from `@itrocks/default-action-workflow` is invoked to
   register the default actions workflow (list/new/delete, login/signup,
   output/edit/print/delete, …).
4. `bind()` from the local `dependencies` module wires framework
   dependencies (such as HTTP server, logging and storage bindings).
5. `run()` from the local `main` module starts the framework main loop
   (HTTP server and request handling in a typical application).

You normally do not call any of these functions directly. Importing the
module once at startup is enough to run your application, provided that
you have configured your routes and modules.

### `beforeFrameworkRun(initializer)`

Registers application wiring that must load after it.rocks composition and dependency binding,
but before routes are loaded and the HTTP server starts. Initializers run sequentially in their
registration order and may be asynchronous. Use this for application-specific dependency hooks;
keep domain imports inside the callback.

### `class ReflectClass<T extends object = object> extends RC<T>`

Enhanced reflection class that extends
`@itrocks/reflect:ReflectClass<T>` and adds framework‑specific
behaviour.

Typical usage:

```ts
import { ReflectClass } from '@itrocks/framework'

const reflectClass = new ReflectClass(SomeDomainClass)
```

#### Methods and properties

- `inheritedPropertyTypes(propertyTypes: PropertyTypes): void`

  Extends the base implementation by also merging property types coming
  from classes declared in the `uses` of the current type (via
  `@itrocks/uses`). This lets you treat mixin properties as if they were
  declared directly on the class.

- `get parent(): ReflectClass | undefined`

  Returns the parent `ReflectClass` if the current type inherits from
  another class. The parent is wrapped so that it also benefits from the
  framework‑specific methods.

- `get properties(): Iterable<ReflectProperty<T>>`

  Returns an iterable collection of `ReflectProperty<T>` instances, one
  for each property of the reflected class. All of them are upgraded to
  the `ReflectProperty` defined by this package.

- `property(name: KeyOf<T>): ReflectProperty<T>`

  Returns a single `ReflectProperty<T>` instance for the given property
  name. This is the preferred way to work with properties when you want
  to use framework helpers like `output()` and `edit()`.

- `get uses(): Type[]`

  Returns the list of mixin classes attached to the current type through
  `@itrocks/uses`. The result is cached on the instance.

### `class ReflectProperty<T extends object> extends RP<T>`

Enhanced property reflection class that extends
`@itrocks/reflect:ReflectProperty<T>` and knows how to call transformers
from `@itrocks/transformer` / `@itrocks/core-transformers` in the
context of the framework.

Typical usage:

```ts
import { ReflectClass } from '@itrocks/framework'

async function renderProperty(object: any, name: string) {
  const reflectClass    = new ReflectClass(object.constructor)
  const reflectProperty = reflectClass.property(name as never)
  return await reflectProperty.output()
}
```

#### Properties

- `get class: ReflectClass<T>`

  Returns the owning `ReflectClass` instance, upgraded from the base
  implementation so that it always exposes the framework‑aware
  `ReflectClass`.

#### Methods

- `async edit(format: string = HTML): Promise<any>`

  Applies the `EDIT` transformer chain to the property and returns the
  result, usually an HTML fragment representing an input field or an
  editable widget. You can change the `format` to use an alternative
  representation if you have registered other transformers.

- `async output(format: string = HTML, askFor?: HtmlContainer): Promise<any>`

  Applies the `OUTPUT` transformer chain to the property and returns the
  result (often an HTML fragment for display). The optional `askFor`
  `HtmlContainer` lets you drive how the output is wrapped.

- `async outputMandatoryContainer(format: string = HTML): Promise<any>`

  Convenience wrapper around `output()` that always wraps the result in
  a mandatory `HtmlContainer`.

- `async outputOptionalContainer(format: string = HTML): Promise<any>`

  Convenience wrapper around `output()` that wraps the result in an
  optional `HtmlContainer`.

## Typical use cases

- Quickly bootstrap a full it.rocks web application by importing the
  framework once at startup; it takes care of configuration loading,
  module composition and action workflow wiring.
- Integrate multiple it.rocks modules (actions, routes, templates,
  storage, translations, UI components, …) without writing plumbing
  code.
- Use `ReflectClass` / `ReflectProperty` when you need to:
  - inspect domain models and their properties (including mixins),
  - generate forms and views using the configured transformers,
  - render property values consistently across your application.
- Build higher‑level tooling (CRUD generators, admin dashboards,
  documentation tools) on top of the reflection API exposed by the
  framework.

## SQL relationship adapter

The public `@itrocks/framework/sql-relationships` subpath provides reflection/schema bindings for deterministic
relationship graphs without starting the framework server. Normal bootstrap installs these bindings automatically.
See [SQL relationship binding](docs/sql-relationships.md) for public hooks, inverse/link mappings and custom schemas.

### SQL projection binding

The server bootstrap binds MySQL projection conversion and SQL metadata through the public
[`@itrocks/framework/sql-projection`](docs/sql-projection.md) subpath. Isolated adapters can use the same binding
without importing the server bootstrap.

### Authorised property metadata

The public [`@itrocks/framework/property-select`](docs/property-select.md) adapter serves authorised reflection
metadata through real actions. Every routed business class is available without a selector root declaration.
Supply request-specific path restrictions through [`propertySelectDependsOn`](docs/dependencies.md#property-metadata).
The browser `property-select-metadata.js` entry provides
`HttpMetadataProvider`, implementing the selector's neutral metadata port without loading server reflection.

### Selector session composition

Bootstrap binds list state transactions to the configured HTTP session store. Each list article receives its router
identity; selector state and list column settings share durable session coordination while retaining separate
namespaces.
The list HTML includes authorised selector metadata, advice, template and session state for mounting without
additional application requests.
A stable configured `session.secret` is needed to recognise existing cookies after a server restart.
See [property selector integration](docs/property-select.md) for route-backed metadata and access.


Ordinary object collections without an explicit relation cardinality use the storage link-table convention in SQL
criteria, including filters through a collection's representative properties. Component collections retain their
inverse foreign-key mapping. Explicit relation metadata and schema mappings take precedence.
