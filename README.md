# atende-zap

Atendente de IA no WhatsApp para pequenos negócios brasileiros. Responde clientes, consulta a agenda, marca e cancela horários, e chama uma pessoa quando precisa.

Feito para barbearia, salão, clínica, estúdio e qualquer negócio que vive de horário marcado.

- **Você configura em um arquivo só.** Serviços, preços, horários e folgas ficam no `negocio.json`.
- **Zero dependências.** Só Node.js. O banco é um arquivo SQLite.
- **API oficial da Meta.** Não usa WhatsApp Web automatizado.
- **A agenda é código, não IA.** A IA conversa; quem decide se o horário está livre é o programa. Dois clientes não ficam com a mesma vaga.

> **Versão 0.1.** Os testes automáticos cobrem a agenda, o fluxo do atendente e o webhook com respostas simuladas. Ainda não foi usado em produção: teste com um número de teste antes de ligar no seu cliente.

## Testar em 2 minutos, sem WhatsApp

Precisa de [Node.js 22.13 ou mais novo](https://nodejs.org) e de uma [chave da API da Claude](https://platform.claude.com) (o uso da API é pago).

```bash
git clone https://github.com/arturalvesdev/atende-zap.git
cd atende-zap
cp .env.example .env     # coloque sua ANTHROPIC_API_KEY
npm run chat
```

Experimente: *"oi, quanto tá o corte? tem horário sábado de manhã?"*

Para ver o que foi marcado:

```bash
npm run agenda
```

## Configurar o seu negócio

Edite o `negocio.json`:

| Campo | O que é |
|---|---|
| `servicos` | nome, `preco` em reais e `duracaoMin` |
| `horarios` | turnos de cada dia. Lista vazia é dia fechado |
| `folgas` | datas sem atendimento, no formato `AAAA-MM-DD` |
| `profissionais` | cada um tem a própria agenda |
| `intervaloMin` | de quanto em quanto tempo começa um horário |
| `antecedenciaMin` | tempo mínimo entre o pedido e o horário |
| `diasAFrente` | até quantos dias à frente dá para marcar |
| `perguntas` | perguntas comuns e as respostas certas |
| `tom` | o jeito de falar do atendente |

## Ligar no WhatsApp

1. Crie um app em [developers.facebook.com](https://developers.facebook.com) e adicione o produto WhatsApp. A Meta dá um número de teste.
2. Preencha no `.env` o token, o ID do número, a chave secreta do app e uma frase sua em `WHATSAPP_VERIFY_TOKEN`.
3. Rode `npm start` em um servidor com HTTPS.
4. No painel da Meta, configure o webhook como `https://seu-dominio/webhook`, com a mesma frase, e assine o campo `messages`.

A Meta pode cobrar por mensagens, conforme a tabela dela.

## Quando um humano assume

Se o cliente pedir uma pessoa, reclamar ou perguntar algo que o atendente não sabe, o robô para de responder naquela conversa por 12 horas (mude em `HORAS_PAUSA_HUMANO`) e registra o motivo no terminal. Ainda não existe aviso automático para o dono: essa é uma boa primeira contribuição.

## Privacidade

Nome, telefone e mensagens dos clientes ficam no arquivo `dados.db`, no seu servidor. O texto das conversas é enviado para a API da Anthropic para gerar as respostas. Quem usa o projeto é responsável por informar os clientes e seguir a LGPD.

## Contribuir

Toda ajuda é bem-vinda, inclusive de quem nunca abriu um pull request. Veja o [CONTRIBUTING.md](CONTRIBUTING.md).

Ideias para começar:

- Avisar o dono quando um cliente pedir atendimento humano
- Lembrete automático antes do horário
- Exemplos de `negocio.json` para outros ramos
- Integração com Google Agenda
- Entender mensagens de áudio
- Guia de hospedagem barata

## Licença

[MIT](LICENSE). Pode usar, mudar e vender. Criado por [Artur Alves](https://github.com/arturalvesdev), da Alvez AI.

Projeto independente, sem vínculo com WhatsApp, Meta ou Anthropic.
