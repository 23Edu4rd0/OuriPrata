/* Carrinho guardado no navegador. Só peça, tamanho e quantidade importam:
   preço e estoque são sempre recalculados pelo servidor (/carrinho/cotar/). */
(function () {
  'use strict';
  const CHAVE = 'op_cart';
  const MAX = 20;

  const ler = () => {
    const v = OP.ler(CHAVE, []);
    return Array.isArray(v) ? v.filter((i) => i && i.slug).map((i) => ({
      ...i,
      // Carrinhos antigos guardavam só o endereço da peça como chave.
      slug: String(i.slug), variant: i.variant || '', quantity: Math.min(Math.max(parseInt(i.quantity, 10) || 1, 1), MAX),
    })) : [];
  };
  const contar = () => OP.contador('[data-cart-count]', ler().reduce((n, i) => n + i.quantity, 0));
  const gravar = (itens) => { OP.gravar(CHAVE, itens); contar(); };
  const mesmo = (i, slug, variant) => i.slug === slug && i.variant === (variant || '');

  const Cart = (window.Cart = {
    itens: ler,
    paraServidor: () => ler().map(({ slug, variant, quantity }) => ({ slug, variant, quantity })),
    adicionar({ slug, name, variant }) {
      const itens = ler();
      const atual = itens.find((i) => mesmo(i, slug, variant));
      if (atual) atual.quantity = Math.min(atual.quantity + 1, MAX);
      else itens.push({ slug, name, variant: variant || '', quantity: 1 });
      gravar(itens);
    },
    quantidade(slug, variant, n) {
      gravar(ler().map((i) => (mesmo(i, slug, variant) ? { ...i, quantity: Math.min(Math.max(n, 1), MAX) } : i)));
    },
    remover(slug, variant) { gravar(ler().filter((i) => !mesmo(i, slug, variant))); },
    removerPeca(slug) { gravar(ler().filter((i) => i.slug !== slug)); },
    limpar() { gravar([]); Cart.cupom = ''; },
    get cupom() { return OP.ler('op_cupom', '') || ''; },
    set cupom(v) { OP.gravar('op_cupom', v); },
    cotar: (extra) => OP.post(document.body.dataset.quoteUrl, { items: Cart.paraServidor(), coupon: Cart.cupom, ...extra }),
  });

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-add-to-cart]');
    if (!b) return;
    const tamanho = document.querySelector('input[name=tamanho]:checked');
    if ('exigeTamanho' in b.dataset && !tamanho) {
      const aviso = document.getElementById('avisoTamanho');
      aviso.textContent = 'Escolha um tamanho para continuar.';
      document.querySelector('input[name=tamanho]:not(:disabled)')?.focus();
      return;
    }
    Cart.adicionar({ slug: b.dataset.slug, name: b.dataset.name, variant: tamanho?.value });
    OP.aviso('Peça adicionada', { url: '/carrinho/', texto: 'Ver' });
  });

  if (document.querySelector('[data-limpar-carrinho]')) Cart.limpar();
  window.addEventListener('storage', contar); // outra aba mexeu no carrinho
  window.addEventListener('pageshow', contar);
  contar();
})();
