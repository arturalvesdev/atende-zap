import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validarNegocio } from '../src/config.js';
import { abrirBanco } from '../src/banco.js';
import { criarAgenda } from '../src/agenda.js';

const base = JSON.parse(readFileSync(new URL('../negocio.json', import.meta.url)));
// Terça, 05/01/2027, 10:10 em São Paulo
const montar = (extra = {}, quando = '2027-01-05T13:10:00Z') =>
  criarAgenda(abrirBanco(':memory:'), validarNegocio({ ...base, ...extra }), () => new Date(quando));
const pedido = { telefone: '551', cliente: 'Ana', servico: 'Corte', data: '2027-01-06', hora: '09:00', profissional: 'Carlos' };

test('respeita almoço, fechamento e duração do serviço', () => {
  const [c] = montar().horariosLivres({ data: '2027-01-06', servico: 'corte e barba', profissional: 'carlos' });
  assert.equal(c.horarios[0], '09:00');
  assert.ok(c.horarios.includes('11:00'));
  assert.ok(!c.horarios.includes('11:30'));
  assert.ok(!c.horarios.includes('12:00'));
  assert.equal(c.horarios.at(-1), '18:00');
});

test('respeita antecedência no mesmo dia e na virada do dia', () => {
  assert.equal(montar().horariosLivres({ data: '2027-01-05', servico: 'Corte' })[0].horarios[0], '11:30');
  const noite = montar({ horarios: { qua: [['00:00', '02:00']] } }, '2027-01-06T02:30:00Z'); // 23:30 de terça
  assert.equal(noite.horariosLivres({ data: '2027-01-06', servico: 'Corte' })[0].horarios[0], '00:30');
});

test('dia fechado e folga não têm horário', () => {
  assert.deepEqual(montar().horariosLivres({ data: '2027-01-10', servico: 'Corte' })[0].horarios, []);
  assert.deepEqual(montar({ folgas: ['2027-01-06'] }).horariosLivres({ data: '2027-01-06', servico: 'Corte' })[0].horarios, []);
});

test('não marca dois clientes no mesmo horário', () => {
  const a = montar();
  a.marcar({ ...pedido, servico: 'Corte e barba' });
  assert.throws(() => a.marcar({ ...pedido, telefone: '552', hora: '09:30' }), /não está livre/);
  assert.equal(a.marcar({ ...pedido, telefone: '552', profissional: undefined }).profissional, 'Rafa');
  assert.throws(() => a.marcar({ ...pedido, telefone: '553', profissional: undefined }), /não está livre/);
});

test('recusa data impossível, passada, longe demais e hora fora da grade', () => {
  const a = montar();
  for (const data of ['2027-02-30', '2027-01-04', '2027-06-01', 'amanhã', undefined]) {
    assert.throws(() => a.marcar({ ...pedido, data }));
  }
  assert.throws(() => a.marcar({ ...pedido, hora: '09:10' }), /não está livre/);
  assert.throws(() => a.marcar({ ...pedido, cliente: ' ' }), /nome/);
});

test('cliente só cancela o próprio horário, e a vaga volta', () => {
  const a = montar();
  const { id } = a.marcar(pedido);
  assert.throws(() => a.cancelar({ telefone: '999', id }), /Não achei/);
  assert.equal(a.doCliente('551').length, 1);
  a.cancelar({ telefone: '551', id });
  assert.equal(a.doCliente('551').length, 0);
  assert.ok(a.marcar({ ...pedido, telefone: '999' }).id);
});

test('negocio.json errado dá mensagem clara', () => {
  assert.throws(() => validarNegocio({ nome: 'X', servicos: [{ nome: 'Y', preco: '45', duracaoMin: 0 }], horarios: { seg: [['9h', '18h']] } }),
    /duracaoMin[\s\S]*preco[\s\S]*seg/);
});
