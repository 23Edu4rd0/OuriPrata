/* Página do carrinho. As funções de resumo também servem à finalização. */
(function () {
  'use strict';

  /** Linhas de subtotal, desconto, frete e total. */
  OP.totais = (el, c, { frete = false } = {}) => {
    if (c.subtotal === null) { el.innerHTML = '<p>Os valores são combinados no atendimento.</p>'; return; }
    const linha = (rotulo, valor, classe = '') => `<div class="flex justify-between gap-4 ${classe}"><dt>${OP.esc(rotulo)}</dt><dd>${valor}</dd></div>`;
    let html = linha('Subtotal', OP.brl(c.subtotal));
    if (Number(c.discount)) html += linha(`Cupom ${c.coupon.code}`, `−${OP.brl(c.discount)}`);
    else if (c.coupon) html += linha(`Cupom ${c.coupon.code}`, OP.esc(c.coupon.label));
    if (Number(c.pix_discount)) html += linha('Desconto do Pix', `−${OP.brl(c.pix_discount)}`);
    if (frete) {
      const o = c.shipping_options.find((x) => x.id === c.shipping);
      html += linha('Entrega', o ? (Number(o.price) ? OP.brl(o.price) : 'Grátis') : 'A escolher');
    }
    html += linha('Total', OP.brl(c.total), 'border-t border-ink/10 pt-3 text-lg font-semibold');
    el.innerHTML = html;
  };

  const raiz = document.getElementById('carrinho');
  if (!raiz) return;
  const $ = (id) => document.getElementById(id);
  const vendas = raiz.dataset.vendas === '1';
  let ultima = null;
  let pedido = 0;

  const linhaHtml = (l) => `
    <li class="flex gap-4 py-5" data-slug="${OP.esc(l.slug)}" data-variant="${OP.esc(l.variant)}">
      <a href="${OP.esc(l.url)}" class="h-24 w-24 shrink-0 overflow-hidden rounded-controle bg-cream-200 sm:h-28 sm:w-28" tabindex="-1" aria-hidden="true">${l.image ? `<img src="${OP.esc(l.image)}" alt="" class="h-full w-full object-cover">` : ''}</a>
      <div class="flex min-w-0 flex-1 flex-col">
        <div class="flex justify-between gap-4 text-ink"><a href="${OP.esc(l.url)}" class="font-medium hover:text-gold-700">${OP.esc(l.name)}</a><span class="shrink-0 font-medium">${l.total === null ? 'Sob consulta' : OP.brl(l.total)}</span></div>
        ${l.variant ? `<p class="text-sm">Tamanho ${OP.esc(l.variant)}</p>` : ''}
        ${l.problem ? `<p class="mt-1 text-sm font-medium text-red-800">${OP.esc(l.problem.charAt(0).toUpperCase() + l.problem.slice(1))}</p>` : ''}
        <div class="mt-auto flex items-center justify-between pt-3">
          <div class="flex items-center rounded-full border border-ink/20 bg-white">
            <button type="button" data-menos class="h-11 w-11 text-lg text-ink disabled:opacity-35" aria-label="Diminuir quantidade de ${OP.esc(l.name)}" ${l.quantity <= 1 ? 'disabled' : ''}>−</button>
            <span class="min-w-[1.5rem] text-center font-medium text-ink" aria-label="Quantidade">${l.quantity}</span>
            <button type="button" data-mais class="h-11 w-11 text-lg text-ink disabled:opacity-35" aria-label="Aumentar quantidade de ${OP.esc(l.name)}" ${l.quantity >= 20 ? 'disabled' : ''}>+</button>
          </div>
          <button type="button" data-remover class="min-h-[44px] text-sm font-medium text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink" aria-label="Remover ${OP.esc(l.name)}">Remover</button>
        </div>
      </div>
    </li>`;

  const vazio = (sim) => { $('carrinhoVazio').hidden = !sim; $('carrinhoCheio').hidden = sim; };

  function whatsapp(c) {
    const botao = $('enviarWhatsapp');
    if (!botao) return;
    const linhas = c.lines.map((l) => `• ${l.quantity}x ${l.name}${l.variant ? ` (tam. ${l.variant})` : ''}${l.total === null ? '' : ` — ${OP.brl(l.total)}`}\n  ${location.origin}${l.url}`);
    let texto = `Olá! Tenho interesse nestas peças da ${raiz.dataset.loja}:\n\n${linhas.join('\n')}`;
    if (c.subtotal !== null && Number(c.subtotal)) texto += `\n\nTotal: ${OP.brl(c.total)}`;
    if (c.coupon) texto += `\nCupom: ${c.coupon.code}`;
    botao.href = `${raiz.dataset.whatsapp}?text=${encodeURIComponent(texto)}`;
  }

  async function atualizar() {
    if (!Cart.itens().length) { vazio(true); return; }
    const vez = ++pedido;
    let c;
    try {
      c = await Cart.cotar();
    } catch (e) {
      vazio(false);
      $('carrinhoAviso').innerHTML = `<p class="op-alert op-alert--bad">${OP.esc(e.message)}</p>`;
      return;
    }
    if (vez !== pedido) return; // chegou resposta velha depois de uma nova
    ultima = c;
    c.removed.forEach((slug) => Cart.removerPeca(slug));
    $('carrinhoAviso').innerHTML = c.removed.length ? '<p class="op-alert op-alert--warn">Uma peça que estava aqui saiu do catálogo e foi retirada da lista.</p>' : '';
    if (!c.lines.length) { vazio(true); return; }
    vazio(false);
    $('linhas').innerHTML = c.lines.map(linhaHtml).join('');
    OP.totais($('totais'), c);
    whatsapp(c);
    if (!vendas) return;
    const cupom = $('cupomAviso');
    cupom.className = `mt-2 text-sm font-medium ${c.coupon_error ? 'text-red-800' : 'text-emerald-800'}`;
    cupom.textContent = c.coupon_error || (c.coupon ? `${c.coupon.code}: ${c.coupon.label.toLowerCase()} aplicado.` : '');
    if (c.coupon) $('cupom').value = c.coupon.code;
    const ok = !c.lines.some((l) => l.problem);
    $('finalizar').classList.toggle('pointer-events-none', !ok);
    $('finalizar').classList.toggle('opacity-45', !ok);
    $('finalizar').setAttribute('aria-disabled', String(!ok));
  }

  $('linhas').addEventListener('click', (e) => {
    const li = e.target.closest('li');
    const b = e.target.closest('button');
    if (!li || !b) return;
    const { slug, variant } = li.dataset;
    const atual = Cart.itens().find((i) => i.slug === slug && i.variant === variant)?.quantity || 1;
    if ('mais' in b.dataset) Cart.quantidade(slug, variant, atual + 1);
    if ('menos' in b.dataset) Cart.quantidade(slug, variant, atual - 1);
    if ('remover' in b.dataset) Cart.remover(slug, variant);
    atualizar();
  });
  const aplicar = (codigo) => { Cart.cupom = codigo.trim().toUpperCase(); atualizar(); };
  $('cupomForm')?.addEventListener('submit', (e) => { e.preventDefault(); aplicar($('cupom').value); });
  document.querySelectorAll('[data-usar-cupom]').forEach((b) => b.addEventListener('click', () => { $('cupom').value = b.dataset.usarCupom; aplicar(b.dataset.usarCupom); }));
  $('finalizar')?.addEventListener('click', (e) => {
    if (ultima?.lines.some((l) => l.problem)) { e.preventDefault(); OP.aviso('Ajuste as peças marcadas antes de continuar.'); }
    // Cupom recusado não pode travar a compra na próxima página.
    if (ultima?.coupon_error) Cart.cupom = '';
  });
  atualizar();
})();
