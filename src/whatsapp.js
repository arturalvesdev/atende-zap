import { createHmac, timingSafeEqual } from 'node:crypto';

/** Confere se o POST veio mesmo da Meta. */
export function assinaturaValida(corpo, cabecalho, segredo) {
  if (!segredo || !cabecalho) return false;
  const esperado = Buffer.from(`sha256=${createHmac('sha256', segredo).update(corpo).digest('hex')}`);
  const recebido = Buffer.from(cabecalho);
  return esperado.length === recebido.length && timingSafeEqual(esperado, recebido);
}

export function extrairMensagens(evento) {
  return (evento?.entry ?? [])
    .flatMap((e) => e.changes ?? [])
    .flatMap((c) => c.value?.messages ?? [])
    .map((m) => ({
      id: m.id,
      // Quem usa nome de usuário pode esconder o telefone: nesse caso a Meta manda só o from_user_id.
      telefone: m.from ?? m.from_user_id,
      tipo: m.type,
      texto: m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? '',
    }))
    .filter((m) => m.id && m.telefone);
}

export function criarWhatsApp({ token, phoneId, versao = 'v27.0', fetch = globalThis.fetch }) {
  return async function enviar(telefone, texto) {
    const destino = /^\d+$/.test(telefone) ? { to: telefone } : { recipient: telefone };
    const r = await fetch(`https://graph.facebook.com/${versao}/${phoneId}/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ messaging_product: 'whatsapp', ...destino, type: 'text', text: { body: texto.slice(0, 4096) } }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!r.ok) throw new Error(`WhatsApp respondeu ${r.status}: ${(await r.text()).slice(0, 300)}`);
  };
}
