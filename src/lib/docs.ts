import type { Docs, DocsOperation, DocsTypeRef } from 'er-studio-react'

import type { Dmmf, DmmfField } from './dmmf'

const upperFirst = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`
const lowerFirst = (text: string) => `${text.charAt(0).toLowerCase()}${text.slice(1)}`

const WHERE = '  where: {\n    // ... provide filter here\n  }'
const DATA = '  data: {\n    // ... provide data here\n  }'

type Operation = {
  readonly name: string
  /** Its key among the operations Prisma maps for a model: `create` is there as `createOne`. */
  readonly key: string
  /** The type of the client's schema that holds it as a field. */
  readonly root: 'Query' | 'Mutation'
  readonly description: (model: string) => string
  /** An example: the model as a title and as a variable, and the call (`prisma.user.create`). */
  readonly usage: (model: string, one: string, call: string) => string
}

const findOne: Operation['usage'] = (model, one, call) =>
  `// Get one ${model}\nconst ${one} = await ${call}({\n${WHERE}\n})`

// The operations hekireki's docs show, with its wording and its examples.
const OPERATIONS: readonly Operation[] = [
  {
    name: 'findUnique',
    key: 'findUnique',
    root: 'Query',
    description: (model) => `Find zero or one ${model}`,
    usage: findOne,
  },
  {
    name: 'findFirst',
    key: 'findFirst',
    root: 'Query',
    description: (model) => `Find first ${model}`,
    usage: findOne,
  },
  {
    name: 'findMany',
    key: 'findMany',
    root: 'Query',
    description: (model) => `Find zero or more ${model}`,
    usage: (model, _, call) =>
      `// Get all ${model}\nconst ${model} = await ${call}()\n// Get first 10 ${model}\nconst ${model} = await ${call}({ take: 10 })`,
  },
  {
    name: 'create',
    key: 'createOne',
    root: 'Mutation',
    description: (model) => `Create one ${model}`,
    usage: (model, _, call) =>
      `// Create one ${model}\nconst ${model} = await ${call}({\n  data: {\n    // ... data to create a ${model}\n  }\n})`,
  },
  {
    name: 'update',
    key: 'updateOne',
    root: 'Mutation',
    description: (model) => `Update one ${model}`,
    usage: (model, one, call) =>
      `// Update one ${model}\nconst ${one} = await ${call}({\n${WHERE},\n${DATA}\n})`,
  },
  {
    name: 'updateMany',
    key: 'updateMany',
    root: 'Mutation',
    description: (model) => `Update zero or one ${model}`,
    usage: (_model, _one, call) => `const { count } = await ${call}({\n${WHERE},\n${DATA}\n})`,
  },
  {
    name: 'upsert',
    key: 'upsertOne',
    root: 'Mutation',
    description: (model) => `Create or update one ${model}`,
    usage: (model, one, call) =>
      `// Update or create a ${model}\nconst ${one} = await ${call}({\n  create: {\n    // ... data to create a ${model}\n  },\n  update: {\n    // ... in case it already exists, update\n  },\n  where: {\n    // ... the filter for the ${model} we want to update\n  }\n})`,
  },
  {
    name: 'delete',
    key: 'deleteOne',
    root: 'Mutation',
    description: (model) => `Delete one ${model}`,
    usage: (model, _, call) =>
      `// Delete one ${model}\nconst ${model} = await ${call}({\n  where: {\n    // ... filter to delete one ${model}\n  }\n})`,
  },
  {
    name: 'deleteMany',
    key: 'deleteMany',
    root: 'Mutation',
    description: (model) => `Delete zero or more ${model}`,
    usage: (model, _, call) =>
      `// Delete a few ${model}\nconst { count } = await ${call}({\n${WHERE}\n})`,
  },
]

function defaultOf(value: DmmfField['default']) {
  if (value === undefined) return '@default'
  if (typeof value !== 'object') return `@default(${String(value)})`
  if ('name' in value) return `@default(${value.name}(${value.args.join(',')}))`
  return `@default([${value.join(',')}])`
}

const directivesOf = (field: DmmfField) => [
  ...(field.isUnique ? ['@unique'] : []),
  ...(field.isId ? ['@id'] : []),
  ...(field.hasDefaultValue ? [defaultOf(field.default)] : []),
  ...(field.isUpdatedAt === true ? ['@updatedAt'] : []),
]

/** `Post[]` for a list, `String?` where the field may be left out. */
function typeOf(field: DmmfField) {
  if (field.isList) return `${field.type}[]`
  return field.isRequired ? field.type : `${field.type}?`
}

const refOf = ({ type, isList, location }: DocsTypeRef): DocsTypeRef => ({ type, isList, location })

/**
 * The documentation of a schema as er-studio-react's `DocsView` draws it: every model with its
 * fields and an example of each Prisma Client operation, then the types of the client's API. It
 * is what hekireki's Studio serves on its Docs page, made here from the same document (the DMMF).
 */
export function docsOf({ datamodel, schema, mappings }: Dmmf): Docs {
  const operationsOf = new Map(mappings.modelOperations.map((names) => [names['model'], names]))
  const roots = schema.outputObjectTypes.prisma ?? []

  const operationOf = (model: string, operation: Operation): DocsOperation => {
    const title = upperFirst(model)
    const clientName = operationsOf.get(model)?.[operation.key]
    const field = roots
      .find((type) => type.name === operation.root)
      ?.fields.find((candidate) => candidate.name === clientName)
    return {
      name: operation.name,
      description: operation.description(title),
      usage: operation.usage(
        title,
        lowerFirst(title),
        `prisma.${lowerFirst(model)}.${operation.name}`,
      ),
      inputs:
        field?.args.map((arg) => ({
          name: arg.name,
          types: arg.inputTypes.map(refOf),
          required: arg.isRequired,
        })) ?? null,
      output: {
        type: field?.outputType.type ?? null,
        required: field?.isNullable !== true,
        list: field?.outputType.isList ?? false,
      },
    }
  }

  return {
    models: datamodel.models.map((model) => ({
      name: model.name,
      documentation: model.documentation ?? null,
      // The rows hekireki shows: `@@unique` from the model's unique fields, `@@index` from its unique indexes.
      directives: [
        ...(model.primaryKey === null ? [] : [{ name: '@@id', values: model.primaryKey.fields }]),
        ...model.uniqueFields.map((values) => ({ name: '@@unique', values })),
        ...model.uniqueIndexes.map(({ fields }) => ({ name: '@@index', values: fields })),
      ],
      fields: model.fields.map((field) => ({
        name: field.name,
        type: typeOf(field),
        bareTypeName: field.type,
        kind: field.kind,
        directives: directivesOf(field),
        documentation: field.documentation ?? null,
        required: field.isRequired,
      })),
      operations: OPERATIONS.map((operation) => operationOf(model.name, operation)),
    })),
    inputTypes: (schema.inputObjectTypes.prisma ?? []).map((type) => ({
      name: type.name,
      fields: type.fields.map((field) => ({
        name: field.name,
        types: field.inputTypes.map(refOf),
        nullable: field.isNullable,
      })),
    })),
    outputTypes: [
      ...(schema.outputObjectTypes.model ?? []),
      ...roots.filter((type) => type.name !== 'Query' && type.name !== 'Mutation'),
    ].map((type) => ({
      name: type.name,
      fields: type.fields.map((field) => ({
        name: field.name,
        types: [refOf(field.outputType)],
        // As hekireki has it (and the page it took after): a field that is never null says "Yes".
        nullable: field.isNullable !== true,
      })),
    })),
    enumTypes: [...(schema.enumTypes.model ?? []), ...(schema.enumTypes.prisma ?? [])].map(
      ({ name, values }) => ({ name, values }),
    ),
  }
}
