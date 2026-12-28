/* Tabelas do site. Dinheiro em centavos inteiros; datas em segundos (UTC). */
import { sql } from 'drizzle-orm';
import { check, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

const id = () => integer('id').primaryKey({ autoIncrement: true });
const sim = (nome: string, padrao: boolean) => integer(nome, { mode: 'boolean' }).notNull().default(padrao);
const txt = (nome: string, padrao = '') => text(nome).notNull().default(padrao);
const ordem = () => integer('sort_order').notNull().default(0);
const criado = () => integer('created_at').notNull().default(sql`(unixepoch())`);

/** Uma linha só (id = 1). Vai inteira para as telas: não pode ter segredo. */
export const siteConfig = sqliteTable('site_config', {
  id: integer('id').primaryKey(),
  brandName: txt('brand_name', 'OuriPrata'),
  brandTagline: txt('brand_tagline', 'Joalheria'),
  logo: txt('logo'),
  metaDescription: txt('meta_description', 'Joias em ouro e prata, com atendimento próximo e peças sob medida.'),
  footerText: txt('footer_text', 'Joias em ouro e prata, feitas com amor e cuidado para cada momento especial da sua vida.'),
  palette: txt('palette', 'marfim'),
  accentColor: txt('accent_color'),
  headingFont: txt('heading_font', 'cormorant'),
  announcementActive: sim('announcement_active', false),
  announcementText: txt('announcement_text'),
  announcementUrl: txt('announcement_url'),
  heroTitle: txt('hero_title', 'Joias para guardar momentos'),
  heroSubtitle: txt('hero_subtitle', 'Ouro e prata em peças escolhidas uma a uma, com atendimento próximo do começo ao fim.'),
  heroButton: txt('hero_button', 'Ver a coleção'),
  heroButtonUrl: txt('hero_button_url', '/colecao/'),
  heroImage: txt('hero_image'),
  heroImageMobile: txt('hero_image_mobile'),
  whatsapp: txt('whatsapp', '5537998623061'),
  email: txt('email'),
  instagram: txt('instagram'),
  facebook: txt('facebook'),
  tiktok: txt('tiktok'),
  address: txt('address', 'Av. 1° de Junho, 411 – Sala 501, Centro'),
  city: txt('city', 'Divinópolis – MG'),
  mapsUrl: txt('maps_url', 'https://maps.app.goo.gl/EhoHJBKm7o2f9R4U7'),
  openingHours: txt('opening_hours', 'Segunda a sexta, das 9h às 17h'),
  legalName: txt('legal_name'),
  legalDocument: txt('legal_document'),
  showPrices: sim('show_prices', true),
  tryOnActive: sim('try_on_active', true),
  assistantActive: sim('assistant_active', true),
  assistantName: txt('assistant_name', 'Aurora'),
  assistantGreeting: txt('assistant_greeting', 'Oi! Posso ajudar a encontrar uma peça, escolher um presente ou tirar dúvidas sobre a loja.'),
  lastBackupAt: integer('last_backup_at'),
}, (t) => [check('uma_linha_so', sql`${t.id} = 1`)]);

export const categories = sqliteTable('categories', {
  id: id(), name: text('name').notNull(), slug: text('slug').notNull().unique(), image: txt('image'),
});
export const materials = sqliteTable('materials', { id: id(), name: text('name').notNull() });
export const occasions = sqliteTable('occasions', { id: id(), name: text('name').notNull() });

export const products = sqliteTable('products', {
  id: id(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: txt('description'),
  price: integer('price'),
  promoPrice: integer('promo_price'),
  promoStartsAt: integer('promo_starts_at'),
  promoEndsAt: integer('promo_ends_at'),
  isActive: sim('is_active', true),
  featured: sim('featured', false),
  image: txt('image'),
  sku: txt('sku'),
  /** Centésimos de grama. */
  weight: integer('weight'),
  dimensions: txt('dimensions'),
  searchTerms: txt('search_terms'),
  /** Palavras já normalizadas por peso (comum/busca.ts), para não gastar CPU a cada busca. */
  searchIndex: txt('search_index'),
  tryOnType: txt('try_on_type'),
  tryOnImage: txt('try_on_image'),
  /** Nulo: sem controle. Havendo tamanhos, quem manda é o estoque deles. */
  stock: integer('stock'),
  gender: txt('gender'),
  // restrict: apagar "Prata 925" não pode levar as peças de prata junto.
  materialId: integer('material_id').notNull().references(() => materials.id, { onDelete: 'restrict' }),
  categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
  occasionId: integer('occasion_id').references(() => occasions.id, { onDelete: 'set null' }),
  createdAt: criado(),
}, (t) => [
  index('products_vitrine').on(t.isActive, t.featured, t.name),
  index('products_categoria').on(t.categoryId),
  check('preco_valido', sql`(${t.price} IS NULL OR ${t.price} >= 0) AND (${t.promoPrice} IS NULL OR ${t.promoPrice} >= 0)`),
  check('estoque_valido', sql`${t.stock} IS NULL OR ${t.stock} >= 0`),
]);

export const productImages = sqliteTable('product_images', {
  id: id(),
  productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  image: text('image').notNull(),
  order: ordem(),
}, (t) => [index('product_images_peca').on(t.productId)]);

export const productVariants = sqliteTable('product_variants', {
  id: id(),
  productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  size: text('size').notNull(),
  stock: integer('stock').notNull().default(0),
}, (t) => [
  uniqueIndex('tamanho_unico').on(t.productId, t.size),
  check('estoque_tamanho_valido', sql`${t.stock} >= 0`),
]);

export const collections = sqliteTable('collections', {
  id: id(), name: text('name').notNull(), slug: text('slug').notNull().unique(), description: txt('description'),
  image: txt('image'), featured: sim('featured', false), isSeason: sim('is_season', false), seasonLabel: txt('season_label'),
});
export const collectionProducts = sqliteTable('collection_products', {
  collectionId: integer('collection_id').notNull().references(() => collections.id, { onDelete: 'cascade' }),
  productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
}, (t) => [primaryKey({ columns: [t.collectionId, t.productId] }), index('collection_products_peca').on(t.productId)]);

export const homeSections = sqliteTable('home_sections', {
  id: id(), key: text('key').notNull().unique(), title: txt('title'), subtitle: txt('subtitle'),
  isActive: sim('is_active', true), order: ordem(),
});
export const benefits = sqliteTable('benefits', {
  id: id(), text: text('text').notNull(), icon: txt('icon', 'gem'), place: txt('place', 'home'),
  isActive: sim('is_active', true), order: ordem(),
});
export const testimonials = sqliteTable('testimonials', {
  id: id(), name: text('name').notNull(), city: txt('city'), text: text('text').notNull(),
  rating: integer('rating').notNull().default(5), isActive: sim('is_active', true), order: ordem(),
});
export const faqs = sqliteTable('faqs', {
  id: id(), question: text('question').notNull(), answer: text('answer').notNull(), isActive: sim('is_active', true), order: ordem(),
});
export const pages = sqliteTable('pages', {
  id: id(), slug: text('slug').notNull().unique(), title: text('title').notNull(), subtitle: txt('subtitle'),
  body: txt('body'), image: txt('image'), updatedAt: integer('updated_at').notNull().default(sql`(unixepoch())`),
});

export const messages = sqliteTable('messages', {
  id: id(), kind: txt('kind', 'contato'), name: text('name').notNull(), email: txt('email'), phone: txt('phone'),
  text: text('text').notNull(), isDone: sim('is_done', false), createdAt: criado(),
}, (t) => [index('messages_fila').on(t.isDone, t.createdAt)]);

/** Soma do dia por peça e origem. Nada aqui identifica quem visitou.
 *  productId 0 é o site todo: nulo não entraria na chave única. */
export const dailyCounts = sqliteTable('daily_counts', {
  day: text('day').notNull(), kind: text('kind').notNull(), source: text('source').notNull(),
  productId: integer('product_id').notNull().default(0), total: integer('total').notNull().default(0),
}, (t) => [primaryKey({ columns: [t.day, t.kind, t.source, t.productId] })]);

// --- Acesso ao painel --------------------------------------------------------

export const users = sqliteTable('users', {
  id: id(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  role: text('role', { enum: ['dono', 'equipe'] }).notNull(),
  /** HMAC da chave que o navegador deriva da senha. A senha nunca chega aqui. */
  passwordHash: text('password_hash').notNull(),
  /** Segredo do aplicativo autenticador, cifrado. Vazio: verificação desligada. */
  totpSecret: txt('totp_secret'),
  /** Último intervalo aceito: o mesmo código não vale duas vezes. */
  totpLastStep: integer('totp_last_step').notNull().default(0),
  createdAt: criado(),
});
export const recoveryCodes = sqliteTable('recovery_codes', {
  id: id(), userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }), codeHash: text('code_hash').notNull(),
}, (t) => [uniqueIndex('codigo_unico').on(t.userId, t.codeHash)]);
export const sessions = sqliteTable('sessions', {
  tokenHash: text('token_hash').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  verified: sim('verified', false),
  expiresAt: integer('expires_at').notNull(),
}, (t) => [index('sessions_usuario').on(t.userId)]);
/** Link de uso único: cria uma conta ou, com userId, define uma senha nova. */
export const invites = sqliteTable('invites', {
  tokenHash: text('token_hash').primaryKey(),
  role: text('role', { enum: ['dono', 'equipe'] }).notNull(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: integer('expires_at').notNull(),
});
export const rateLimits = sqliteTable('rate_limits', {
  key: text('key').primaryKey(), count: integer('count').notNull(), expiresAt: integer('expires_at').notNull(),
});
export const auditLogs = sqliteTable('audit_logs', {
  id: id(), userName: txt('user_name'), action: text('action').notNull(), detail: txt('detail'),
  isSensitive: sim('is_sensitive', false), ip: txt('ip'), createdAt: criado(),
}, (t) => [index('audit_logs_data').on(t.createdAt)]);
