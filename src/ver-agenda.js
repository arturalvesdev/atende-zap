import { carregarNegocio } from './config.js';
import { abrirBanco } from './banco.js';
import { criarAgenda } from './agenda.js';

const lista = criarAgenda(abrirBanco(), carregarNegocio()).proximos();
if (lista.length) console.table(lista);
else console.log('Nenhum horário marcado de hoje em diante.');
