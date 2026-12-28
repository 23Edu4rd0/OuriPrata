/* A senha não sai do navegador. Dela sai uma chave, por uma conta lenta de
   propósito (600 mil voltas), e só a chave é enviada. Quem copiar o banco de
   dados teria de refazer essa conta a cada palpite. */
(function () {
  'use strict';
  const VOLTAS = 600000;
  const enc = new TextEncoder();
  window.derivarSenha = async (email, senha) => {
    const base = await crypto.subtle.importKey('raw', enc.encode(senha.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
    // O sal sai do e-mail: assim o site não precisa contar se a conta existe.
    const salt = await crypto.subtle.digest('SHA-256', enc.encode(`ouriprata:${email.trim().toLowerCase()}`));
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: VOLTAS }, base, 256);
    return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
  };
  /** Preenche os campos escondidos do formulário. Devolve false se faltar algo. */
  window.prepararSenhas = async (form) => {
    const aviso = form.querySelector('[data-aviso]');
    const email = form.dataset.emailFixo || form.querySelector('[data-email]').value;
    for (const campo of form.querySelectorAll('[data-senha]')) {
      if (campo.autocomplete === 'new-password' && campo.value.length < 12) {
        aviso.textContent = 'Use pelo menos 12 letras na senha.';
        campo.focus();
        return false;
      }
      form.querySelector(`input[name=${campo.dataset.senha}]`).value = await window.derivarSenha(email, campo.value);
    }
    aviso.textContent = '';
    return true;
  };
  document.querySelectorAll('form[data-senhas]').forEach((form) => form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const botao = e.submitter;
    const texto = botao.textContent;
    botao.disabled = true;
    botao.textContent = 'Um instante…';
    if (await window.prepararSenhas(form)) {
      if (botao.name) form.insertAdjacentHTML('beforeend', `<input type="hidden" name="${botao.name}" value="${botao.value}">`);
      form.submit();
    }
    botao.disabled = false;
    botao.textContent = texto;
  }));
})();
