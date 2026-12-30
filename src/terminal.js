// Converse com o atendente no terminal, sem precisar de WhatsApp.
import { createInterface } from 'node:readline/promises';
import { carregarNegocio } from './config.js';
import { abrirBanco } from './banco.js';
import { criarAgenda } from './agenda.js';
import { criarAtendente } from './atendente.js';

if (!process.env.ANTHROPIC_API_KEY) {
  console.error('Preencha ANTHROPIC_API_KEY no .env para conversar.');
  process.exit(1);
}
const negocio = carregarNegocio();
const db = abrirBanco();
const atendente = criarAtendente({
  db, negocio, agenda: criarAgenda(db, negocio), chave: process.env.ANTHROPIC_API_KEY, modelo: process.env.MODELO || undefined,
});
const telefone = `teste-${Date.now()}`;
const rl = createInterface({ input: process.stdin, output: process.stdout });
console.log(`Falando com ${negocio.nome}. Digite "sair" para encerrar.\n`);
rl.setPrompt('você: ');
rl.prompt();
for await (const linha of rl) {
  if (linha.trim() === 'sair') break;
  if (linha.trim()) console.log(`\n${negocio.nome}: ${(await atendente.responder(telefone, linha.trim())) ?? '(um humano assumiu a conversa)'}\n`);
  rl.prompt();
}
rl.close();
