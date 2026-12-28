/* Painel da loja: confirmações, prévia de imagem, linhas extras e ordem. */
(function () {
  'use strict';
  document.addEventListener('submit', (e) => {
    const { confirmar } = e.target.dataset;
    if (confirmar && !window.confirm(confirmar)) { e.preventDefault(); return; }
    alterado = false;
    // Clique duplo não pode mandar a mesma ação duas vezes.
    setTimeout(() => e.target.querySelectorAll('button:not([type=button])').forEach((b) => { b.disabled = true; }));
  });
  window.addEventListener('pageshow', () => document.querySelectorAll('form button:disabled').forEach((b) => { b.disabled = false; }));

  // Sair com edição não salva pede confirmação.
  let alterado = false;
  document.querySelectorAll('[data-alteracoes]').forEach((f) => f.addEventListener('input', () => { alterado = true; }));
  window.addEventListener('beforeunload', (e) => { if (alterado) e.preventDefault(); });

  document.addEventListener('change', (e) => {
    if ('enviar' in e.target.dataset) e.target.form.requestSubmit();
    const caixa = e.target.closest('[data-imagem]');
    const arquivo = caixa && e.target.type === 'file' && e.target.files[0];
    if (!arquivo) return;
    const previa = caixa.querySelector('[data-previa]');
    previa.src = URL.createObjectURL(arquivo);
    previa.hidden = false;
    caixa.querySelector('[data-vazia]').hidden = true;
  });

  document.querySelectorAll('[data-formset]').forEach((raiz) => {
    const total = raiz.querySelector('[name$=TOTAL_FORMS]');
    raiz.querySelector('[data-adicionar]').addEventListener('click', () => {
      const html = raiz.querySelector('template').innerHTML.replaceAll('__prefix__', total.value);
      total.value = Number(total.value) + 1;
      const linhas = raiz.querySelector('[data-linhas]');
      linhas.insertAdjacentHTML('beforeend', html);
      linhas.lastElementChild.querySelector('input:not([type=hidden])')?.focus();
    });
  });

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-remover-linha]');
    if (b) { b.parentElement.remove(); alterado = true; }
  });

  document.querySelectorAll('[data-ordenar]').forEach((lista) => {
    const numerar = () => [...lista.children].forEach((li, i) => { li.querySelector('[data-ordem] input').value = (i + 1) * 10; });
    lista.addEventListener('click', (e) => {
      const b = e.target.closest('[data-subir], [data-descer]');
      if (!b) return;
      const li = b.closest('li');
      if ('subir' in b.dataset) li.previousElementSibling?.before(li);
      else li.nextElementSibling?.after(li);
      numerar();
      alterado = true;
      b.focus();
    });
  });
})();
