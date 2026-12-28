# TypeScript na Cloudflare: segurança

- Formulário só é aceito da própria origem. Cookie de sessão `__Host-`, inacessível ao JavaScript.
- A senha é derivada no navegador (PBKDF2, 600 mil voltas) e guardada assinada com o `SEGREDO`. A senha
  em si nunca chega ao servidor. Entrar sem JavaScript não funciona, de propósito.
- Tentativas de senha e código têm limite por conta e por endereço, no banco.
- Equipe, histórico e backup são só de dono. Criar link, trocar senha, mexer nas duas etapas e baixar
  backup pedem a senha de novo.
- Conta só nasce por link de uso único, com 7 dias de prazo. Não há cadastro aberto.
- Foto é conferida pelo conteúdo e servida isolada. HTML digitado no painel é sempre mostrado como texto.
- O backup sai sem senhas, segredos, sessões, contas e histórico. Ele contém mensagens de clientes.
- Os alertas do GitHub são das bibliotecas do Django, que não é publicado.
