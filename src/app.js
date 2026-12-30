import { createServer } from 'node:http';
import { assinaturaValida, extrairMensagens } from './whatsapp.js';

const LIMITE_CORPO = 1_000_000;

export function criarApp({ db, atendente, enviar, segredo, tokenVerificacao }) {
  const filas = new Map();

  // Uma mensagem por vez para cada cliente, na ordem em que chegaram.
  function enfileirar(m) {
    const vez = (filas.get(m.telefone) ?? Promise.resolve())
      .then(() => atender(m))
      .catch((e) => console.error('[mensagem]', e.message))
      .finally(() => { if (filas.get(m.telefone) === vez) filas.delete(m.telefone); });
    filas.set(m.telefone, vez);
  }

  async function atender({ telefone, tipo, texto }) {
    if (tipo === 'reaction') return;
    const resposta = texto.trim()
      ? await atendente.responder(telefone, texto.trim())
      : 'Por enquanto só consigo ler mensagem de texto. Pode escrever para mim?';
    if (resposta) await enviar(telefone, resposta);
  }

  return createServer(async (req, res) => {
    const fim = (status, corpo = '') => res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' }).end(corpo);
    try {
      const url = new URL(req.url, 'http://local');
      if (req.method === 'GET' && url.pathname === '/') return fim(200, 'no ar');
      if (url.pathname !== '/webhook') return fim(404);

      if (req.method === 'GET') {
        const ok = tokenVerificacao && url.searchParams.get('hub.mode') === 'subscribe'
          && url.searchParams.get('hub.verify_token') === tokenVerificacao;
        return ok ? fim(200, url.searchParams.get('hub.challenge') ?? '') : fim(403);
      }
      if (req.method !== 'POST') return fim(405);

      const partes = [];
      let tamanho = 0;
      for await (const p of req) {
        tamanho += p.length;
        if (tamanho > LIMITE_CORPO) return fim(413);
        partes.push(p);
      }
      const corpo = Buffer.concat(partes);
      if (!assinaturaValida(corpo, req.headers['x-hub-signature-256'], segredo)) return fim(401);
      const mensagens = extrairMensagens(JSON.parse(corpo.toString('utf8')));
      fim(200); // A Meta reenvia se a resposta demorar, então confirma antes de chamar a IA.
      for (const m of mensagens) {
        const nova = db.prepare('INSERT OR IGNORE INTO recebidas (id) VALUES (?)').run(m.id).changes;
        if (nova) enfileirar(m);
      }
    } catch (erro) {
      console.error('[webhook]', erro.message);
      if (!res.headersSent) fim(400);
    }
  });
}
