import { pgTable, text, jsonb, timestamp } from 'drizzle-orm/pg-core'

export const customMcpServers = pgTable('custom_mcp_servers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  instructions: text('instructions').notNull().default(''),
  tools: jsonb('tools').notNull().$type<unknown[]>(),
  editKeyHash: text('edit_key_hash').notNull(),
  tokenHash: text('token_hash'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

export const shares = pgTable('shares', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  payload: jsonb('payload').notNull().$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})
