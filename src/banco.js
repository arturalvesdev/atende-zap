import { DatabaseSync } from 'node:sqlite';

export function abrirBanco(caminho = process.env.BANCO || 'dados.db') {
  const db = new DatabaseSync(caminho);
  db.exec(`
    CREATE TABLE IF NOT EXISTS agendamentos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      telefone TEXT NOT NULL,
      cliente TEXT NOT NULL,
      servico TEXT NOT NULL,
      profissional TEXT NOT NULL,
      data TEXT NOT NULL,
      inicio INTEGER NOT NULL,
      fim INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'marcado'
    );
    CREATE INDEX IF NOT EXISTS idx_agenda ON agendamentos (data, profissional, status);
    CREATE TABLE IF NOT EXISTS mensagens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      telefone TEXT NOT NULL,
      papel TEXT NOT NULL,
      texto TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_mensagens ON mensagens (telefone, id);
    CREATE TABLE IF NOT EXISTS recebidas (id TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS pausas (telefone TEXT PRIMARY KEY, ate INTEGER NOT NULL, motivo TEXT);
  `);
  return db;
}
