/* Finalização: CEP, opções de entrega e resumo. O servidor confere tudo de
   novo ao receber o pedido. */
(function () {
  'use strict';
  const form = document.getElementById('checkout');
  if (!form) return;
  if (!Cart.itens().length) { location.replace('/carrinho/'); return; }

  const $ = (id) => document.getElementById(id);
  const campo = (n) => form.elements[n];
  const botao = $('enviarPedido');
  let entrega = form.dataset.entrega;
  let pedido = 0;

  campo('items').value = JSON.stringify(Cart.paraServidor());
  campo('coupon').value = Cart.cupom;

  function opcoes(c) {
    const cep = campo('cep').value.replace(/\D/g, '');
    const caixa = $('entregas');
    if (!c.shipping_options.length) {
      caixa.innerHTML = `<p class="text-sm">${cep.length === 8 ? 'Ainda não entregamos neste CEP. Fale com a gente para combinar.' : 'Informe o CEP para ver as opções.'}</p>`;
      return;
    }
    caixa.innerHTML = c.shipping_options.map((o) => `
      <label class="flex cursor-pointer items-center gap-3 rounded-controle border border-ink/20 p-4 text-ink has-[:checked]:border-gold-700 has-[:checked]:bg-gold-50">
        <input type="radio" name="shipping" value="${o.id}" data-retirada="${o.is_pickup ? 1 : ''}" ${o.id === c.shipping ? 'checked' : ''}>
        <span class="flex-1"><span class="font-medium">${OP.esc(o.name)}</span><span class="block text-sm text-ink/70">${OP.esc(o.days)}</span></span>
        <span class="font-medium">${Number(o.price) ? OP.brl(o.price) : 'Grátis'}</span></label>`).join('')
      + (cep.length === 8 ? '' : '<p class="text-sm">Informe o CEP para ver as opções de envio.</p>');
  }

  async function atualizar() {
    const vez = ++pedido;
    botao.disabled = true;
    let c;
    try {
      c = await Cart.cotar({
        cep: campo('cep').value, shipping: entrega, email: campo('customer_email').value,
        payment: form.querySelector('[name=payment]:checked')?.value,
      });
    } catch (e) {
      $('resumoAviso').innerHTML = `<p class="op-alert op-alert--bad">${OP.esc(e.message)}</p>`;
      return;
    }
    if (vez !== pedido) return;
    // Sem CEP só aparece a retirada; escolhê-la aqui esconderia o endereço de
    // quem quer receber em casa.
    const cepCompleto = campo('cep').value.replace(/\D/g, '').length === 8;
    if (!c.shipping && c.shipping_options.length === 1 && cepCompleto) {
      entrega = String(c.shipping_options[0].id);
      return atualizar();
    }
    opcoes(c);
    const retirada = c.shipping_options.find((o) => o.id === c.shipping)?.is_pickup;
    $('endereco').hidden = Boolean(retirada);
    $('endereco').classList.toggle('grid', !retirada);
    $('resumoLinhas').innerHTML = c.lines.map((l) => `<li class="flex gap-3 py-3 text-ink">${l.image ? `<img src="${OP.esc(l.image)}" alt="" class="h-14 w-14 rounded-controle object-cover">` : ''}<span class="flex-1 text-sm"><span class="font-medium">${OP.esc(l.name)}</span><span class="block text-ink/70">${l.quantity} un.${l.variant ? ` · tamanho ${OP.esc(l.variant)}` : ''}</span></span><span class="text-sm font-medium">${l.total === null ? '' : OP.brl(l.total)}</span></li>`).join('');
    OP.totais($('totais'), c, { frete: true });
    const problemas = c.lines.filter((l) => l.problem).map((l) => `${l.name}: ${l.problem}`);
    if (c.removed.length) problemas.push('Uma peça saiu do catálogo.');
    if (c.coupon_error) problemas.push(`${c.coupon_error} O pedido segue sem o cupom.`);
    campo('coupon').value = c.coupon ? c.coupon.code : '';
    $('resumoAviso').innerHTML = problemas.length ? `<div class="op-alert op-alert--warn"><span>${problemas.map(OP.esc).join('<br>')}${c.can_checkout ? '' : ' <a class="op-link" href="/carrinho/">Rever carrinho</a>'}</span></div>` : '';
    botao.disabled = !c.can_checkout;
    if (c.shipping && c.total !== null) botao.textContent = `Fazer pedido de ${OP.brl(c.total)}`;
  }

  async function preencherCep() {
    const cep = campo('cep').value.replace(/\D/g, '');
    if (cep.length !== 8) return;
    campo('cep').value = `${cep.slice(0, 5)}-${cep.slice(5)}`;
    atualizar();
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const d = await r.json();
      if (d.erro) return;
      [['street', d.logradouro], ['district', d.bairro], ['city', d.localidade], ['state', d.uf]]
        .forEach(([n, v]) => { if (v) campo(n).value = v; });
      if (d.logradouro) campo('number').focus();
    } catch { /* serviço fora do ar: a pessoa digita o endereço */ }
  }

  let anterior = campo('cep').value.replace(/\D/g, '');
  campo('cep').addEventListener('input', () => {
    const cep = campo('cep').value.replace(/\D/g, '');
    if (cep !== anterior) { anterior = cep; if (cep.length === 8) preencherCep(); }
  });
  form.addEventListener('change', (e) => {
    if (e.target.name === 'shipping') { entrega = e.target.value; atualizar(); }
    if (e.target.name === 'payment' || (e.target.name === 'customer_email' && Cart.cupom)) atualizar();
  });
  form.addEventListener('submit', () => {
    // Desabilitar no mesmo instante cancelaria o envio em alguns navegadores.
    setTimeout(() => { botao.disabled = true; botao.textContent = 'Enviando…'; });
  });
  document.querySelector('[aria-invalid=true]')?.focus();
  atualizar();
})();
