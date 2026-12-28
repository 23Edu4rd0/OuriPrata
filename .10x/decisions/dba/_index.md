# Dados [DISCOVERED]

- Postgres em produção, SQLite em desenvolvimento.
- `SiteConfig`, `PaymentConfig` e `IntegrationConfig` têm uma linha cada (pk=1).
- Segredos cifrados por campo (`EncryptedField`); a chave vem do ambiente.
- Limite de tentativas usa tabela própria (`RateLimitCounter`), porque não há cache compartilhado.
- As migrações rodam no início do contêiner (`Procfile`).
