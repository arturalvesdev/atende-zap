import { DIAS } from './config.js';

export const paraMin = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
export const paraHora = (m) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

const semAcento = (s) =>
  String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();

const dataUTC = (data) => new Date(`${data}T00:00:00Z`);
export const diaDaSemana = (data) => DIAS[dataUTC(data).getUTCDay()];
export function somarDias(data, n) {
  const d = dataUTC(data);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function agoraNoFuso(fuso, instante = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(instante).map((x) => [x.type, x.value]),
  );
  return { data: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}

/** Erro que pode ser mostrado para a IA, que explica ao cliente. */
export class ErroAgenda extends Error {}

export function criarAgenda(db, negocio, relogio = () => new Date()) {
  const agora = () => agoraNoFuso(negocio.fuso, relogio());

  function acharServico(nome) {
    const s = negocio.servicos.find((x) => semAcento(x.nome) === semAcento(nome));
    if (!s) throw new ErroAgenda(`Serviço não existe. Opções: ${negocio.servicos.map((x) => x.nome).join(', ')}.`);
    return s;
  }

  function acharProfissionais(nome) {
    if (!nome) return negocio.profissionais;
    const p = negocio.profissionais.find((x) => semAcento(x) === semAcento(nome));
    if (!p) throw new ErroAgenda(`Profissional não existe. Opções: ${negocio.profissionais.join(', ')}.`);
    return [p];
  }

  function validarData(data) {
    const valida = /^\d{4}-\d{2}-\d{2}$/.test(data ?? '') && !Number.isNaN(dataUTC(data).getTime())
      && dataUTC(data).toISOString().slice(0, 10) === data;
    if (!valida) throw new ErroAgenda('Data inválida. Use AAAA-MM-DD.');
    const hoje = agora().data;
    if (data < hoje) throw new ErroAgenda('Essa data já passou.');
    if (data > somarDias(hoje, negocio.diasAFrente)) {
      throw new ErroAgenda(`Só dá para marcar até ${negocio.diasAFrente} dias à frente.`);
    }
  }

  function livresDe(data, duracao, profissional) {
    if (negocio.folgas.includes(data)) return [];
    const { data: hoje, min } = agora();
    // Soma os minutos desde hoje para a antecedência valer também na virada do dia.
    const diasAte = (dataUTC(data) - dataUTC(hoje)) / 86_400_000;
    const ocupados = db.prepare(
      `SELECT inicio, fim FROM agendamentos WHERE data = ? AND profissional = ? AND status = 'marcado'`,
    ).all(data, profissional);
    const livres = [];
    for (const [abre, fecha] of negocio.horarios[diaDaSemana(data)] ?? []) {
      for (let i = paraMin(abre); i + duracao <= paraMin(fecha); i += negocio.intervaloMin) {
        if (diasAte * 1440 + i < min + negocio.antecedenciaMin) continue;
        if (ocupados.some((o) => i < o.fim && i + duracao > o.inicio)) continue;
        livres.push(i);
      }
    }
    return livres;
  }

  function horariosLivres({ data, servico, profissional }) {
    validarData(data);
    const { duracaoMin } = acharServico(servico);
    return acharProfissionais(profissional).map((p) => ({
      profissional: p,
      horarios: livresDe(data, duracaoMin, p).map(paraHora),
    }));
  }

  function marcar({ telefone, cliente, servico, data, hora, profissional }) {
    validarData(data);
    if (!cliente?.trim()) throw new ErroAgenda('Pergunte o nome do cliente antes de marcar.');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora ?? '')) throw new ErroAgenda('Hora inválida. Use HH:MM.');
    const s = acharServico(servico);
    const inicio = paraMin(hora);
    // node:sqlite é síncrono: conferir e gravar aqui não é interrompido por outra conversa.
    const p = acharProfissionais(profissional).find((x) => livresDe(data, s.duracaoMin, x).includes(inicio));
    if (!p) throw new ErroAgenda('Esse horário não está livre. Consulte os horários de novo.');
    const { lastInsertRowid } = db.prepare(
      `INSERT INTO agendamentos (telefone, cliente, servico, profissional, data, inicio, fim)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(telefone, cliente.trim(), s.nome, p, data, inicio, inicio + s.duracaoMin);
    return { id: Number(lastInsertRowid), cliente: cliente.trim(), servico: s.nome, preco: s.preco, profissional: p, data, hora };
  }

  const formatar = ({ inicio, ...resto }) => ({ ...resto, hora: paraHora(inicio) });

  function doCliente(telefone) {
    const { data, min } = agora();
    return db.prepare(
      `SELECT id, cliente, servico, profissional, data, inicio FROM agendamentos
       WHERE telefone = ? AND status = 'marcado' AND (data > ? OR (data = ? AND inicio >= ?))
       ORDER BY data, inicio`,
    ).all(telefone, data, data, min).map(formatar);
  }

  function cancelar({ telefone, id }) {
    // O telefone entra no filtro: ninguém cancela horário de outra pessoa.
    if (!doCliente(telefone).some((a) => a.id === Number(id))) {
      throw new ErroAgenda('Não achei esse agendamento futuro para este cliente.');
    }
    db.prepare(`UPDATE agendamentos SET status = 'cancelado' WHERE id = ? AND telefone = ?`).run(Number(id), telefone);
    return { cancelado: Number(id) };
  }

  function proximos() {
    return db.prepare(
      `SELECT id, data, inicio, cliente, servico, profissional, telefone FROM agendamentos
       WHERE status = 'marcado' AND data >= ? ORDER BY data, inicio`,
    ).all(agora().data).map(formatar);
  }

  return { agora, horariosLivres, marcar, doCliente, cancelar, proximos };
}
