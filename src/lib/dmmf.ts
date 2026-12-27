import type { TypeLocation } from 'er-studio-react'

// The part of the document Prisma's parser returns (its DMMF) that the studio reads.

type Scalar = string | number | boolean

export type DmmfField = {
  readonly name: string
  readonly dbName?: string | null
  readonly kind: 'scalar' | 'object' | 'enum' | 'unsupported'
  readonly type: string
  readonly isList: boolean
  readonly isRequired: boolean
  readonly isId: boolean
  readonly isUnique: boolean
  readonly isUpdatedAt?: boolean
  readonly hasDefaultValue: boolean
  readonly default?: Scalar | readonly Scalar[] | { name: string; args: readonly Scalar[] }
  readonly documentation?: string
  readonly relationName?: string
  readonly relationFromFields?: readonly string[]
  readonly relationToFields?: readonly string[]
  readonly relationOnDelete?: string
}

export type DmmfModel = {
  readonly name: string
  readonly dbName: string | null
  readonly documentation?: string
  readonly fields: readonly DmmfField[]
  /** The fields of an `@@id`; null when the key is one field's `@id`. */
  readonly primaryKey: { readonly fields: readonly string[] } | null
  readonly uniqueFields: readonly (readonly string[])[]
  readonly uniqueIndexes: readonly { readonly fields: readonly string[] }[]
}

/** A type of Prisma Client's API as something refers to it, and the list it is declared in. */
type TypeRef = {
  readonly type: string
  readonly isList: boolean
  readonly location: TypeLocation
}

type InputType = {
  readonly name: string
  readonly fields: readonly {
    readonly name: string
    readonly isNullable: boolean
    readonly inputTypes: readonly TypeRef[]
  }[]
}

type OutputType = {
  readonly name: string
  readonly fields: readonly {
    readonly name: string
    readonly isNullable?: boolean
    readonly outputType: TypeRef
    readonly args: readonly {
      readonly name: string
      readonly isRequired: boolean
      readonly inputTypes: readonly TypeRef[]
    }[]
  }[]
}

type EnumType = { readonly name: string; readonly values: readonly string[] }

export type Dmmf = {
  readonly datamodel: {
    readonly models: readonly DmmfModel[]
    readonly enums: readonly {
      readonly name: string
      readonly dbName?: string | null
      readonly documentation?: string
      readonly values: readonly { readonly name: string; readonly dbName?: string | null }[]
    }[]
    readonly indexes: readonly {
      readonly model: string
      readonly type: 'id' | 'normal' | 'unique' | 'fulltext'
      readonly isDefinedOnField: boolean
      readonly name?: string | null
      readonly fields: readonly { readonly name: string }[]
    }[]
  }
  /** The types of Prisma Client's API. A schema without a model leaves most of these lists out. */
  readonly schema: {
    readonly inputObjectTypes: { readonly prisma?: readonly InputType[] }
    readonly outputObjectTypes: {
      readonly model?: readonly OutputType[]
      /** Among them `Query` and `Mutation`, whose fields are the operations of every model. */
      readonly prisma?: readonly OutputType[]
    }
    readonly enumTypes: {
      readonly model?: readonly EnumType[]
      readonly prisma?: readonly EnumType[]
    }
  }
  /** What the client's schema calls each operation of a model: `createOne` is `createOneUser`. */
  readonly mappings: {
    readonly modelOperations: readonly Readonly<Record<string, string | null | undefined>>[]
  }
}
