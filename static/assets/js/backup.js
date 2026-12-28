/* Monta o arquivo de backup no navegador: dados.json e as fotos, num .zip sem
   compressão (as fotos já são comprimidas). */
(function () {
  'use strict';
  const tabela = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n;
  });
  const crc32 = (b) => { let c = ~0; for (const x of b) c = tabela[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };

  function zip(arquivos) {
    const enc = new TextEncoder();
    const [partes, indice] = [[], []];
    let pos = 0;
    let tamIndice = 0;
    for (const [nome, dados] of arquivos) {
      const n = enc.encode(nome);
      // versão, nomes em UTF-8, sem compressão, data fixa, crc, tamanhos, nome
      const comum = new DataView(new ArrayBuffer(26));
      [[0, 20], [2, 0x0800], [4, 0], [6, 0], [8, 0x21]].forEach(([p, v]) => comum.setUint16(p, v, true));
      comum.setUint32(10, crc32(dados), true);
      comum.setUint32(14, dados.length, true);
      comum.setUint32(18, dados.length, true);
      comum.setUint16(22, n.length, true);
      const fim = new DataView(new ArrayBuffer(14));
      fim.setUint32(10, pos, true);
      partes.push(new Uint8Array([80, 75, 3, 4]), comum, n, dados);
      indice.push(new Uint8Array([80, 75, 1, 2, 20, 0]), comum, fim, n);
      pos += 30 + n.length + dados.length;
      tamIndice += 46 + n.length;
    }
    const final = new DataView(new ArrayBuffer(22));
    final.setUint32(0, 0x06054b50, true);
    final.setUint16(8, arquivos.length, true);
    final.setUint16(10, arquivos.length, true);
    final.setUint32(12, tamIndice, true);
    final.setUint32(16, pos, true);
    return new Blob([...partes, ...indice, final], { type: 'application/zip' });
  }

  const form = document.querySelector('[data-backup]');
  const aviso = form.querySelector('[data-aviso]');
  const progresso = form.querySelector('[data-progresso]');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const botao = e.submitter;
    botao.disabled = true;
    try {
      if (!(await window.prepararSenhas(form))) return;
      progresso.textContent = 'Lendo os dados…';
      const dados = await window.OP.post(form.action, new FormData(form));
      const arquivos = [['dados.json', new TextEncoder().encode(JSON.stringify(dados, null, 1))]];
      const faltaram = [];
      for (const [i, chave] of dados.fotos.entries()) {
        progresso.textContent = `Baixando fotos: ${i + 1} de ${dados.fotos.length}`;
        for (const nome of [chave, `p/${chave}`]) {
          const r = await fetch(`/media/${nome}`);
          if (r.ok) arquivos.push([`fotos/${nome}`, new Uint8Array(await r.arrayBuffer())]);
          else if (nome === chave) faltaram.push(chave);
        }
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(zip(arquivos));
      a.download = `ouriprata-${new Date().toISOString().slice(0, 10)}.zip`;
      a.click();
      progresso.textContent = faltaram.length ? `Backup baixado, mas ${faltaram.length} foto(s) não vieram. Tente de novo mais tarde.` : 'Backup baixado.';
      if (!faltaram.length) await fetch('/painel/backup/pronto/', { method: 'POST' });
      form.querySelectorAll('input').forEach((c) => { c.value = ''; });
    } catch (erro) {
      progresso.textContent = '';
      aviso.textContent = erro.message;
    } finally {
      setTimeout(() => { botao.disabled = false; });
    }
  });
})();
