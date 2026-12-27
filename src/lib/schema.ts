import type { CanvasRelation, Cardinality, SchemaEnum, SchemaModel } from 'er-chart-react'
import type { DataField } from 'er-data-react'
import type { StudioField } from 'er-studio-react'

import type { Dmmf, DmmfField, DmmfModel } from './dmmf'

/** A field as er-kit draws it, with what the data grid needs to know to write to its column. */
export type Field = StudioField & {
  readonly dbName: string | null
  /** Its `@default(...)` as the schema writes it (`cuid()`, `"draft"`); null without one. */
  readonly default: string | null
  readonly isUpdatedAt: boolean
}

export type Model = Omit<SchemaModel, 'fields'> & { readonly fields: readonly Field[] }

/** The schema as er-kit's views take it: the ER diagram's cards and wires, and the pages' models. */
export type Schema = {
  readonly models: readonly Model[]
  readonly enums: readonly SchemaEnum[]
  readonly relations: readonly CanvasRelation[]
}

/** A `@default(...)` value as the schema writes it: `autoincrement()`, `"draft"`, `VIEWER`. */
function defaultText(value: NonNullable<DmmfField['default']>, kind: DmmfField['kind']): string {
  const text = (scalar: string | number | boolean) =>
    typeof scalar === 'string' && kind === 'enum' ? scalar : JSON.stringify(scalar)
  if (typeof value !== 'object') return text(value)
  if ('name' in value) return `${value.name}(${value.args.map(text).join(', ')})`
  return `[${value.map(text).join(', ')}]`
}

function fieldOf(field: DmmfField, foreignKeys: ReadonlySet<string>): Field {
  const dbName = field.dbName ?? null
  const written = field.default === undefined ? null : defaultText(field.default, field.kind)
  const isUpdatedAt = field.isUpdatedAt === true
  return {
    name: field.name,
    dbName,
    kind: field.kind,
    type: field.type,
    isList: field.isList,
    isRequired: field.isRequired,
    isId: field.isId,
    isUnique: field.isUnique,
    isForeignKey: foreignKeys.has(field.name),
    default: written,
    isUpdatedAt,
    documentation: field.documentation ?? null,
    attributes: [
      ...(field.isId ? ['@id'] : []),
      ...(field.isUnique ? ['@unique'] : []),
      ...(written === null ? [] : [`@default(${written})`]),
      ...(isUpdatedAt ? ['@updatedAt'] : []),
      ...(dbName === null ? [] : [`@map(${JSON.stringify(dbName)})`]),
    ],
  }
}

/** The field at the other end of a relation field. */
function inverseOf(field: DmmfField, owner: DmmfModel, models: readonly DmmfModel[]) {
  return models
    .find((model) => model.name === field.type)
    ?.fields.find(
      (other) =>
        other.kind === 'object' &&
        other.relationName === field.relationName &&
        other.type === owner.name &&
        !(field.type === owner.name && other.name === field.name),
    )
}

/** How many rows of the model holding the foreign key one referenced row has. */
function childCardinality(inverse: DmmfField | undefined): Cardinality {
  if (inverse?.isList === true) return 'zero-many'
  return inverse?.isRequired === true ? 'one' : 'zero-one'
}

/**
 * The wires of the diagram. A relation field that holds a foreign key draws one from the column
 * it references to its own; two lists facing each other are an implicit many-to-many (Prisma
 * keeps the pairs in a join table of its own), drawn once, from the side that sorts first.
 */
function relationsOf(models: readonly DmmfModel[]): CanvasRelation[] {
  return models.flatMap((model) =>
    model.fields.flatMap((field): CanvasRelation[] => {
      if (field.kind !== 'object') return []
      const inverse = inverseOf(field, model, models)
      const [column] = field.relationFromFields ?? []
      if (column !== undefined) {
        const referenced = field.relationToFields?.[0] ?? 'id'
        return [
          {
            id: `${field.type}.${referenced}->${model.name}.${column}`,
            origin: 'inferred',
            name: field.relationName ?? null,
            onDelete: field.relationOnDelete ?? null,
            from: {
              model: field.type,
              field: referenced,
              cardinality: field.isRequired ? 'one' : 'zero-one',
            },
            to: { model: model.name, field: column, cardinality: childCardinality(inverse) },
          },
        ]
      }
      if (!field.isList || inverse?.isList !== true) return []
      const first = model.name === field.type ? field.name < inverse.name : model.name < field.type
      if (!first) return []
      return [
        {
          id: `${model.name}.${field.name}->${field.type}.${inverse.name}`,
          origin: 'implicit-many-to-many',
          name: field.relationName ?? null,
          onDelete: null,
          from: { model: model.name, field: field.name, cardinality: 'zero-many' },
          to: { model: field.type, field: inverse.name, cardinality: 'zero-many' },
        },
      ]
    }),
  )
}

export function schemaOf({ datamodel }: Dmmf): Schema {
  return {
    models: datamodel.models.map((model) => {
      const foreignKeys = new Set(model.fields.flatMap((field) => field.relationFromFields ?? []))
      return {
        name: model.name,
        dbName: model.dbName,
        documentation: model.documentation ?? null,
        primaryKey: model.primaryKey?.fields ?? null,
        fields: model.fields.map((field) => fieldOf(field, foreignKeys)),
        indexes: datamodel.indexes
          .filter((index) => index.model === model.name && !index.isDefinedOnField)
          .map((index) => ({
            type: index.type,
            name: index.name ?? null,
            fields: index.fields.map(({ name }) => name),
          })),
      }
    }),
    enums: datamodel.enums.map((value) => ({
      name: value.name,
      dbName: value.dbName ?? null,
      documentation: value.documentation ?? null,
      values: value.values.map(({ name, dbName }) => ({ name, dbName: dbName ?? null })),
    })),
    relations: relationsOf(datamodel.models),
  }
}

/** The fields a table stores: every one but the relation fields. */
export function columnsOf(model: Model) {
  return model.fields.filter((field) => field.kind !== 'object')
}

/** How each Prisma scalar is typed in; every other one (a date, JSON, bytes, a decimal) is text. */
const INPUTS: Readonly<Record<string, DataField['input']>> = {
  Int: 'integer',
  BigInt: 'integer',
  Float: 'number',
  Boolean: 'boolean',
}

/**
 * The columns of a model as er-data-react's grid edits them: typed in by their Prisma type, an
 * enum picked from the values the database stores, the columns of an `@@id` marked as the key.
 */
export function dataFields(model: Model, enums: Schema['enums']): DataField[] {
  const key = new Set(model.primaryKey)
  return columnsOf(model).map((field): DataField => {
    const column = {
      name: field.name,
      isRequired: field.isRequired,
      isId: field.isId || key.has(field.name),
      // Left empty, the database or the studio fills it in (see `insertRow`).
      isGenerated: field.default !== null || field.isUpdatedAt,
      isForeignKey: field.isForeignKey,
      documentation: field.documentation,
    }
    if (field.isList) return { ...column, input: 'text' }
    if (field.kind !== 'enum') return { ...column, input: INPUTS[field.type] ?? 'text' }
    const values = enums.find((value) => value.name === field.type)?.values ?? []
    return { ...column, input: 'enum', options: values.map(({ name, dbName }) => dbName ?? name) }
  })
}
