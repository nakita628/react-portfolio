/** The schema the studio opens on. */
export const SAMPLE_SCHEMA = `datasource db {
  provider = "sqlite"
}

/// Someone who can sign in
model User {
  id    Int     @id @default(autoincrement())
  email String  @unique
  name  String?
  role  Role    @default(VIEWER)
  posts Post[]
}

model Post {
  id        Int      @id @default(autoincrement())
  title     String
  published Boolean  @default(false)
  createdAt DateTime @default(now())
  author    User     @relation(fields: [authorId], references: [id], onDelete: Cascade)
  authorId  Int
  tags      Tag[]
}

model Tag {
  id    Int    @id @default(autoincrement())
  label String @unique
  posts Post[]
}

enum Role {
  ADMIN
  VIEWER
}
`

/** A few rows for its tables, so there is something to read at once. */
export const SAMPLE_ROWS = `
INSERT INTO "User" ("email", "name", "role") VALUES
  ('alice@example.com', 'Alice', 'ADMIN'),
  ('bob@example.com', 'Bob', 'VIEWER'),
  ('carol@example.com', NULL, 'VIEWER');
INSERT INTO "Post" ("title", "published", "authorId") VALUES
  ('Hello, Prisma', 1, 1),
  ('SQLite in the browser', 1, 1),
  ('A draft', 0, 2);
INSERT INTO "Tag" ("label") VALUES ('prisma'), ('sqlite');
INSERT INTO "_PostToTag" ("A", "B") VALUES (1, 1), (2, 1), (2, 2);
`

/** The statement the SQL page opens on. */
export const SAMPLE_SQL = `SELECT u.name, count(p.id) AS posts
FROM "User" u
LEFT JOIN "Post" p ON p.authorId = u.id
GROUP BY u.id
ORDER BY posts DESC;
`

/** The document the schema page opens on, and a value it describes. */
export const SAMPLE_DOCUMENT = `{
  "title": "User",
  "type": "object",
  "required": ["name", "email", "role"],
  "properties": {
    "name": { "type": "string" },
    "email": { "type": "string", "format": "email" },
    "age": { "type": "integer", "minimum": 0 },
    "role": { "type": "string", "enum": ["admin", "member"] },
    "address": { "$ref": "#/$defs/Address" }
  },
  "$defs": {
    "Address": {
      "type": "object",
      "required": ["city"],
      "properties": {
        "city": { "type": "string" },
        "zip": { "type": "string", "pattern": "^[0-9]{3}-[0-9]{4}$" }
      }
    }
  }
}
`

export const SAMPLE_VALUE = `{
  "name": "Alice",
  "email": "alice@example.com",
  "role": "admin",
  "address": { "city": "Hakodate" }
}
`

/** The API the hono-takibi page opens on, in TypeSpec and in OpenAPI. */
export const SAMPLE_TYPESPEC = `import "@typespec/http";

using Http;

@service(#{ title: "Hono Takibi API" })
namespace HonoTakibi;

@example(#{ message: "Hono Takibi🔥" })
model Message {
  message: string;
}

@summary("Welcome")
@doc("Returns a welcome message from Hono Takibi.")
@returnsDoc("OK")
@get op welcome(): Message;
`

export const SAMPLE_OPENAPI = `openapi: 3.0.0
info:
  title: Hono Takibi API
  version: 0.0.0
paths:
  /:
    get:
      operationId: welcome
      summary: Welcome
      description: Returns a welcome message from Hono Takibi.
      responses:
        '200':
          description: OK
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Message'
components:
  schemas:
    Message:
      type: object
      required:
        - message
      properties:
        message:
          type: string
      example:
        message: Hono Takibi🔥
`
