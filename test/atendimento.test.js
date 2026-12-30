import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { setTimeout as esperar } from 'node:timers/promises';
import { validarNegocio } from '../src/config.js';
import { abrirBanco } from '../src/banco.js';
import { criarAgenda } from '../src/agenda.js';
import { criarAtendente } from '../src/atendente.js';
import { criarApp } from '../src/app.js';
import { criarWhatsApp, extrairMensagens } from '../src/whatsapp.js';

const negocio = validarNegocio(JSON.parse(readFileSync(new URL('../negocio.json', import.meta.url))));
const fala = (text) => ({ stop_reason: 'end_turn', content: [{ type: 'text', text }] });
const usa = (name, input) => ({ stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't1', name, input }] });

function montar(roteiro) {
  const db = abrirBanco(':memory:');
  const agenda = criarAgenda(db, negocio, () => new Date('2027-01-05T13:10:00Z'));
  const pedidos = [];
  const fetch = async (_url, o) => {
    pedidos.push(JSON.parse(o.body));
    const r = roteiro.shift();
    return r instanceof Error ? new Response(r.message, { status: 500 }) : Response.json(r);
  };
  return { db, agenda, pedidos, atendente: criarAtendente({ db, negocio, agenda, chave: 'x', fetch }) };
}
const marcacao = { cliente: 'Ana', servico: 'Corte', data: '2027-01-06', hora: '09:00' };

test('marca pelo telefone do WhatsApp, mesmo que a IA mande outro', async () => {
  const m = montar([usa('marcar_horario', { ...marcacao, telefone: '999' }), fala('Marcado!')]);
  assert.equal(await m.atendente.responder('551', 'pode marcar'), 'Marcado!');
  assert.equal(m.agenda.doCliente('551').length, 1);
  assert.equal(m.agenda.doCliente('999').length, 0);
  assert.equal(m.pedidos[1].messages.at(-1).content[0].type, 'tool_result');
});

test('erro da agenda volta para a IA explicar', async () => {
  const m = montar([usa('marcar_horario', { ...marcacao, hora: '03:00' }), fala('Esse não dá.')]);
  assert.equal(await m.atendente.responder('551', '3 da manhã'), 'Esse não dá.');
  assert.equal(m.pedidos[1].messages.at(-1).content[0].is_error, true);
});

test('chamar humano pausa o robô só naquela conversa', async () => {
  const m = montar([usa('chamar_humano', { motivo: 'reclamação' }), fala('Já chamo alguém.'), fala('Oi!')]);
  assert.equal(await m.atendente.responder('551', 'quero falar com gente'), 'Já chamo alguém.');
  assert.equal(await m.atendente.responder('551', 'alô?'), null);
  assert.equal(await m.atendente.responder('552', 'oi'), 'Oi!');
});

test('IA fora do ar ou em laço não derruba nem deixa o cliente sem resposta', async () => {
  assert.match(await montar([new Error('caiu')]).atendente.responder('551', 'oi'), /probleminha/);
  const laco = montar(Array.from({ length: 10 }, () => usa('meus_agendamentos', {})));
  assert.match(await laco.atendente.responder('551', 'oi'), /probleminha/);
  assert.equal(laco.pedidos.length, 6);
});

test('webhook: verificação, assinatura, repetição e áudio', async (t) => {
  const m = montar([fala('Oi, Ana!')]);
  const enviados = [];
  const app = criarApp({ db: m.db, atendente: m.atendente, enviar: async (...a) => enviados.push(a), segredo: 's', tokenVerificacao: 'v' });
  app.listen(0);
  await once(app, 'listening');
  t.after(() => app.close());
  const url = `http://127.0.0.1:${app.address().port}/webhook`;

  const ok = await fetch(`${url}?hub.mode=subscribe&hub.verify_token=v&hub.challenge=123`);
  assert.equal(await ok.text(), '123');
  assert.equal((await fetch(`${url}?hub.mode=subscribe&hub.verify_token=errado`)).status, 403);

  const postar = (msg, segredo = 's') => {
    const body = JSON.stringify({ entry: [{ changes: [{ value: { messages: [msg] } }] }] });
    return fetch(url, { method: 'POST', body, headers: { 'x-hub-signature-256': `sha256=${createHmac('sha256', segredo).update(body).digest('hex')}` } });
  };
  const oi = { id: 'a', from: '551', type: 'text', text: { body: 'oi' } };
  assert.equal((await postar(oi, 'falso')).status, 401);
  assert.equal((await postar(oi)).status, 200);
  assert.equal((await postar(oi)).status, 200);
  assert.equal((await postar({ id: 'b', from: '551', type: 'audio' })).status, 200);
  await esperar(100);
  assert.deepEqual(enviados.map((e) => e[1].slice(0, 12)), ['Oi, Ana!', 'Por enquanto']);
});

test('cliente com telefone escondido recebe resposta pelo identificador da Meta', async () => {
  const evento = { entry: [{ changes: [{ value: { messages: [{ id: 'a', from_user_id: 'BR.123', type: 'text', text: { body: 'oi' } }] } }] }] };
  const [m] = extrairMensagens(evento);
  const corpos = [];
  const enviar = criarWhatsApp({ token: 't', phoneId: '1', fetch: async (_u, o) => { corpos.push(JSON.parse(o.body)); return new Response('{}'); } });
  await enviar(m.telefone, 'olá');
  await enviar('5511999990000', 'olá');
  assert.equal(corpos[0].recipient, 'BR.123');
  assert.equal(corpos[0].to, undefined);
  assert.equal(corpos[1].to, '5511999990000');
});
