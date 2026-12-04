import { app } from 'electron'
import { join } from 'path'
import { DatabaseSync } from 'node:sqlite'
import type { QueueItem, Settings } from '../shared/types'

let db: DatabaseSync

export function openDb(): void {
  db = new DatabaseSync(join(app.getPath('userData'), 'stream2local.db'))
  db.exec(`
    CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, data TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `)
}

export function loadItems(): QueueItem[] {
  return (db.prepare('SELECT data FROM items ORDER BY created_at').all() as { data: string }[]).map(
    (r) => JSON.parse(r.data)
  )
}

export function saveItem(item: QueueItem): void {
  db.prepare('INSERT OR REPLACE INTO items (id, data, created_at) VALUES (?, ?, ?)').run(
    item.id,
    JSON.stringify(item),
    item.createdAt
  )
}

export function deleteItem(id: string): void {
  db.prepare('DELETE FROM items WHERE id = ?').run(id)
}

export function loadKV<T>(key: string, fallback: T): T {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    { value: string } | undefined
  return row ? (JSON.parse(row.value) as T) : fallback
}

export function saveKV(key: string, value: unknown): void {
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(
    key,
    JSON.stringify(value)
  )
}

export function loadSettings(): Partial<Settings> {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'settings'").get() as
    { value: string } | undefined
  return row ? JSON.parse(row.value) : {}
}

export function saveSettings(s: Settings): void {
  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('settings', ?)").run(
    JSON.stringify(s)
  )
}
