/* Conta visitas e cliques no WhatsApp. Vai só o tipo, a origem e a peça.
   A mesma aba conta cada coisa uma vez: recarregar a página não infla o número. */
(function () {
  'use strict';
  const url = document.body.dataset.medirUrl;
  if (!url) return;
  const memoria = {};
  const ler = (k) => { try { return sessionStorage.getItem(k); } catch { return memoria[k] || null; } };
  const gravar = (k, v) => { memoria[k] = v; try { sessionStorage.setItem(k, v); } catch { /* segue sem */ } };

  const reconhecer = (texto) => {
    const t = texto.toLowerCase();
    if (/instagram|^ig$/.test(t)) return 'instagram';
    if (/whatsapp|wa\.me/.test(t)) return 'whatsapp';
    if (/facebook|^fb$/.test(t)) return 'facebook';
    if (/google/.test(t)) return 'google';
    return 'outro';
  };
  let origem = ler('op_origem');
  if (!origem) {
    const marcada = new URLSearchParams(location.search).get('utm_source');
    const veio = document.referrer && !document.referrer.startsWith(`${location.origin}/`) ? document.referrer.split('/').slice(0, 3).join('/') : '';
    origem = marcada ? reconhecer(marcada) : (veio ? reconhecer(veio) : 'direto');
    gravar('op_origem', origem);
  }

  const contar = (tipo, pecas = []) => {
    const chave = `op_m:${tipo}:${pecas.join(',')}`;
    if (ler(chave)) return;
    gravar(chave, '1');
    // keepalive: o aviso termina mesmo se a pessoa sair da página.
    fetch(url, {
      method: 'POST', credentials: 'same-origin', keepalive: true,
      headers: { 'X-CSRFToken': OP.csrf(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ tipo, origem, pecas }),
    }).catch(() => {});
  };

  contar('visita');
  const peca = document.querySelector('[data-pagina-peca]');
  if (peca) contar('visita', [peca.dataset.paginaPeca]);

  // Quem já comprou e tira dúvida do pedido não é um contato novo.
  if (location.pathname.startsWith('/pedido/')) return;
  const aoClicar = (e) => {
    if (e.type === 'auxclick' && e.button !== 1) return;
    const link = e.target.closest?.('a[href^="https://wa.me/"]');
    if (!link) return;
    const lista = link.id === 'enviarWhatsapp' ? [...new Set(window.Cart.itens().map((i) => i.slug))] : [];
    contar('whatsapp', link.dataset.peca ? [link.dataset.peca] : lista);
  };
  document.addEventListener('click', aoClicar);
  document.addEventListener('auxclick', aoClicar);
})();
