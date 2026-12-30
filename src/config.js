import { readFileSync } from 'node:fs';

export const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export function carregarNegocio(caminho = process.env.NEGOCIO || 'negocio.json') {
  return validarNegocio(JSON.parse(readFileSync(caminho, 'utf8')));
}

// Falha cedo e com mensagem clara: quem edita o negocio.json nem sempre é dev.
export function validarNegocio(n) {
  const erros = [];
  if (!n.nome) erros.push('falta "nome"');
  if (!n.servicos?.length) erros.push('cadastre pelo menos um item em "servicos"');
  for (const s of n.servicos ?? []) {
    if (!s.nome) erros.push('tem serviço sem "nome"');
    if (!(s.duracaoMin > 0)) erros.push(`serviço "${s.nome}" precisa de "duracaoMin" maior que zero`);
    if (typeof s.preco !== 'number') erros.push(`serviço "${s.nome}" precisa de "preco" em número`);
  }
  for (const dia of DIAS) {
    for (const [abre, fecha] of n.horarios?.[dia] ?? []) {
      if (!HORA.test(abre) || !HORA.test(fecha) || abre >= fecha) {
        erros.push(`horário inválido em "${dia}": use ["09:00", "18:00"]`);
      }
    }
  }
  if (erros.length) throw new Error(`Ajuste o negocio.json:\n- ${erros.join('\n- ')}`);
  return {
    fuso: 'America/Sao_Paulo',
    tom: 'simpático e direto',
    intervaloMin: 30,
    antecedenciaMin: 60,
    diasAFrente: 30,
    folgas: [],
    perguntas: [],
    ...n,
    horarios: n.horarios ?? {},
    profissionais: n.profissionais?.length ? n.profissionais : ['Equipe'],
  };
}
