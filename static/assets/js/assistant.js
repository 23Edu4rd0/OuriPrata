/* Janela do assistente. A conversa mostrada fica só nesta aba. */
(function () {
  'use strict';
  const painel = document.getElementById('assistantPanel');
  const botao = document.getElementById('assistantToggle');
  if (!painel) return;
  const log = document.getElementById('assistantLog');
  const form = document.getElementById('assistantForm');
  const campo = document.getElementById('assistantInput');
  const dicas = document.getElementById('assistantHints');
  const CHAVE = 'op_conversa';
  let conversa = [];
  try { conversa = JSON.parse(sessionStorage.getItem(CHAVE)) || []; } catch { /* começa vazia */ }

  const cartao = (p) => `<a href="${OP.esc(p.url)}" class="flex items-center gap-3 rounded-controle border border-ink/10 bg-white p-2 pr-3 hover:border-ink/40"><span class="h-14 w-14 shrink-0 overflow-hidden rounded-controle bg-cream-200">${p.image ? `<img src="${OP.esc(p.image)}" alt="" class="h-full w-full object-cover">` : ''}</span><span class="min-w-0 text-ink"><span class="line-clamp-2 text-sm font-medium leading-snug">${OP.esc(p.name)}</span><span class="text-sm text-ink/70">${OP.esc(p.price)}</span></span></a>`;

  function bolha({ de, texto, pecas = [] }) {
    const el = document.createElement('div');
    if (de === 'voce') {
      el.className = 'ml-10 w-fit max-w-full justify-self-end whitespace-pre-line rounded-painel rounded-br-controle bg-gold-700 px-4 py-2.5 text-white';
      el.style.marginLeft = 'auto';
      el.textContent = texto;
    } else {
      el.className = 'mr-6 space-y-2';
      el.innerHTML = `<p class="w-fit whitespace-pre-line rounded-painel rounded-bl-controle bg-white px-4 py-2.5 leading-relaxed text-ink">${OP.esc(texto)}</p>${pecas.map(cartao).join('')}`;
    }
    log.append(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }
  const lembrar = (m) => {
    conversa.push(m);
    try { sessionStorage.setItem(CHAVE, JSON.stringify(conversa.slice(-20))); } catch { /* sem sessão */ }
  };

  function abrir() {
    painel.hidden = false;
    botao.hidden = true;
    if (!log.children.length) {
      bolha({ texto: log.dataset.greeting });
      conversa.forEach(bolha);
    }
    campo.focus();
  }
  function fechar() { painel.hidden = true; botao.hidden = false; botao.focus(); }

  async function perguntar(texto) {
    texto = texto.trim();
    if (!texto || form.dataset.ocupado) return;
    form.dataset.ocupado = '1';
    form.querySelector('button').disabled = true;
    dicas.hidden = true;
    const minha = { de: 'voce', texto };
    bolha(minha);
    campo.value = '';
    const espera = bolha({ texto: 'Procurando…' });
    espera.classList.add('animate-pulse');
    try {
      const r = await OP.post(document.body.dataset.assistantUrl, { message: texto });
      lembrar(minha);
      const resposta = { de: 'loja', texto: r.text, pecas: r.products };
      espera.remove();
      bolha(resposta);
      lembrar(resposta);
    } catch (e) {
      espera.remove();
      bolha({ texto: e.message });
      campo.value = texto;
    }
    delete form.dataset.ocupado;
    form.querySelector('button').disabled = false;
    campo.focus();
  }

  botao.addEventListener('click', abrir);
  document.getElementById('assistantClose').addEventListener('click', fechar);
  painel.addEventListener('keydown', (e) => { if (e.key === 'Escape') fechar(); });
  form.addEventListener('submit', (e) => { e.preventDefault(); perguntar(campo.value); });
  dicas.addEventListener('click', (e) => { const b = e.target.closest('[data-pergunta]'); if (b) perguntar(b.dataset.pergunta); });
})();
