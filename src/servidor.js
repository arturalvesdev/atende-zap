import { carregarNegocio } from './config.js';
import { abrirBanco } from './banco.js';
import { criarAgenda } from './agenda.js';
import { criarAtendente } from './atendente.js';
import { criarWhatsApp } from './whatsapp.js';
import { criarApp } from './app.js';

const env = process.env;
const faltando = ['ANTHROPIC_API_KEY', 'WHATSAPP_TOKEN', 'WHATSAPP_PHONE_ID', 'WHATSAPP_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN']
  .filter((v) => !env[v]);
if (faltando.length) {
  console.error(`Preencha no .env: ${faltando.join(', ')}`);
  process.exit(1);
}

const negocio = carregarNegocio();
const db = abrirBanco();
const agenda = criarAgenda(db, negocio);
const atendente = criarAtendente({
  db, negocio, agenda, chave: env.ANTHROPIC_API_KEY, modelo: env.MODELO || undefined,
  horasPausa: Number(env.HORAS_PAUSA_HUMANO) || undefined,
});
const enviar = criarWhatsApp({ token: env.WHATSAPP_TOKEN, phoneId: env.WHATSAPP_PHONE_ID, versao: env.WHATSAPP_API_VERSION || undefined });
const porta = Number(env.PORTA) || 3000;

criarApp({ db, atendente, enviar, segredo: env.WHATSAPP_APP_SECRET, tokenVerificacao: env.WHATSAPP_VERIFY_TOKEN })
  .listen(porta, () => console.log(`${negocio.nome} atendendo na porta ${porta}`));
