/* Funções comuns e comportamento presente em todas as páginas. */
(function () {
  'use strict';

  const OP = (window.OP = {});

  /** Nome de peça, termo de busca e localStorage não são confiáveis: tudo que
   *  entra em HTML montado aqui passa por esta função. */
  OP.esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  OP.brl = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  OP.csrf = () => document.querySelector('[name=csrfmiddlewaretoken]')?.value || '';

  /** POST que devolve JSON. Erro vira exceção com mensagem já em português. */
  OP.post = async (url, corpo) => {
    const json = !(corpo instanceof FormData);
    let r;
    try {
      r = await fetch(url, {
        method: 'POST', credentials: 'same-origin',
        headers: { 'X-CSRFToken': OP.csrf(), ...(json && { 'Content-Type': 'application/json' }) },
        body: json ? JSON.stringify(corpo) : corpo,
      });
    } catch {
      throw new Error('Sem conexão. Verifique sua internet e tente de novo.');
    }
    const dados = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(dados.error || 'Algo deu errado. Atualize a página e tente de novo.');
    return dados;
  };

  /** localStorage pode falhar (modo privado, cheio): o site segue sem ele. */
  OP.ler = (chave, padrao) => {
    try { return JSON.parse(localStorage.getItem(chave)) ?? padrao; } catch { return padrao; }
  };
  OP.gravar = (chave, valor) => {
    try { localStorage.setItem(chave, JSON.stringify(valor)); } catch { /* sem armazenamento */ }
  };

  OP.aviso = (texto, link) => {
    document.getElementById('opAviso')?.remove();
    const el = document.createElement('div');
    el.id = 'opAviso';
    el.setAttribute('role', 'status');
    el.className = 'fixed inset-x-4 bottom-24 z-[80] mx-auto flex max-w-md animate-surge items-center justify-between gap-4 rounded-painel bg-ink px-5 py-4 text-white shadow-soft md:bottom-8';
    el.innerHTML = `<span>${OP.esc(texto)}</span>${link ? `<a class="shrink-0 font-medium underline underline-offset-4" href="${OP.esc(link.url)}">${OP.esc(link.texto)}</a>` : ''}`;
    document.body.append(el);
    setTimeout(() => el.remove(), 5000);
  };

  OP.contador = (seletor, n) => document.querySelectorAll(seletor).forEach((el) => {
    el.textContent = n > 99 ? '99+' : n;
    el.hidden = !n;
  });

  // --- Menu -----------------------------------------------------------------
  const menu = document.getElementById('navDrawer');
  const abrir = document.getElementById('navToggle');
  if (menu && abrir) {
    abrir.addEventListener('click', () => { menu.showModal(); abrir.setAttribute('aria-expanded', 'true'); });
    menu.addEventListener('close', () => abrir.setAttribute('aria-expanded', 'false'));
    document.getElementById('drawerClose').addEventListener('click', () => menu.close());
    menu.addEventListener('click', (e) => { if (e.target === menu || e.target.closest('a')) menu.close(); });
  }
  const painelBusca = document.getElementById('searchPanel');
  const botaoBusca = document.getElementById('searchToggle');
  botaoBusca?.addEventListener('click', () => {
    painelBusca.hidden = !painelBusca.hidden;
    botaoBusca.setAttribute('aria-expanded', String(!painelBusca.hidden));
    if (!painelBusca.hidden) painelBusca.querySelector('input').focus();
  });

  // --- Avisos do servidor ---------------------------------------------------
  document.querySelectorAll('[data-toast]').forEach((t) => {
    t.querySelector('[data-toast-close]').addEventListener('click', () => t.remove());
    // Erro fica até a pessoa fechar: pode precisar de tempo para ler.
    if (!t.classList.contains('op-alert--bad')) setTimeout(() => t.remove(), 7000);
  });

  // --- Copiar ---------------------------------------------------------------
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-copiar]');
    if (!b) return;
    try {
      await navigator.clipboard.writeText(b.dataset.copiar);
      OP.aviso('Copiado');
    } catch {
      const campo = document.getElementById('pixCodigo');
      if (campo) { campo.focus(); campo.select(); }
      OP.aviso('Selecione o texto e copie');
    }
  });

  // --- Carrosséis -----------------------------------------------------------
  document.querySelectorAll('[data-carousel]').forEach((raiz) => {
    const trilho = raiz.querySelector('[data-carousel-track]');
    const ant = raiz.querySelector('[data-carousel-prev]');
    const prox = raiz.querySelector('[data-carousel-next]');
    const atualizar = () => {
      const max = trilho.scrollWidth - trilho.clientWidth;
      ant.hidden = trilho.scrollLeft <= 2;
      prox.hidden = trilho.scrollLeft >= max - 2;
    };
    const andar = (d) => trilho.scrollBy({ left: d * trilho.clientWidth * 0.9 });
    ant.addEventListener('click', () => andar(-1));
    prox.addEventListener('click', () => andar(1));
    trilho.addEventListener('scroll', atualizar, { passive: true });
    new ResizeObserver(atualizar).observe(trilho);
    atualizar();
  });

  // --- Filtros da listagem --------------------------------------------------
  const caixa = document.getElementById('filtrosCaixa');
  if (caixa) {
    const largo = matchMedia('(min-width: 1024px)');
    const ajustar = () => { caixa.open = largo.matches; };
    largo.addEventListener('change', ajustar);
    ajustar();
    const form = document.getElementById('filtros');
    form.addEventListener('submit', () => {
      // Sem isto a URL sairia cheia de "?preco_min=&ocasiao=".
      form.querySelectorAll('input, select').forEach((c) => { if (!c.value) c.disabled = true; });
    });
    document.getElementById('ordenar').addEventListener('change', () => form.requestSubmit());
    window.addEventListener('pageshow', () => form.querySelectorAll(':disabled').forEach((c) => { c.disabled = false; }));
  }
})();
