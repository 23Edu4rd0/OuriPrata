CREATE TABLE `audit_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_name` text DEFAULT '' NOT NULL,
	`action` text NOT NULL,
	`detail` text DEFAULT '' NOT NULL,
	`is_sensitive` integer DEFAULT false NOT NULL,
	`ip` text DEFAULT '' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `audit_logs_data` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE TABLE `benefits` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`text` text NOT NULL,
	`icon` text DEFAULT 'gem' NOT NULL,
	`place` text DEFAULT 'home' NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`image` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_slug_unique` ON `categories` (`slug`);--> statement-breakpoint
CREATE TABLE `collection_products` (
	`collection_id` integer NOT NULL,
	`product_id` integer NOT NULL,
	PRIMARY KEY(`collection_id`, `product_id`),
	FOREIGN KEY (`collection_id`) REFERENCES `collections`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `collection_products_peca` ON `collection_products` (`product_id`);--> statement-breakpoint
CREATE TABLE `collections` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`image` text DEFAULT '' NOT NULL,
	`featured` integer DEFAULT false NOT NULL,
	`is_season` integer DEFAULT false NOT NULL,
	`season_label` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `collections_slug_unique` ON `collections` (`slug`);--> statement-breakpoint
CREATE TABLE `daily_counts` (
	`day` text NOT NULL,
	`kind` text NOT NULL,
	`source` text NOT NULL,
	`product_id` integer DEFAULT 0 NOT NULL,
	`total` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`day`, `kind`, `source`, `product_id`)
);
--> statement-breakpoint
CREATE TABLE `faqs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`question` text NOT NULL,
	`answer` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `home_sections` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`key` text NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`subtitle` text DEFAULT '' NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `home_sections_key_unique` ON `home_sections` (`key`);--> statement-breakpoint
CREATE TABLE `invites` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`role` text NOT NULL,
	`user_id` integer,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `materials` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text DEFAULT 'contato' NOT NULL,
	`name` text NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`phone` text DEFAULT '' NOT NULL,
	`text` text NOT NULL,
	`is_done` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `messages_fila` ON `messages` (`is_done`,`created_at`);--> statement-breakpoint
CREATE TABLE `occasions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `pages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`title` text NOT NULL,
	`subtitle` text DEFAULT '' NOT NULL,
	`body` text DEFAULT '' NOT NULL,
	`image` text DEFAULT '' NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pages_slug_unique` ON `pages` (`slug`);--> statement-breakpoint
CREATE TABLE `product_images` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product_id` integer NOT NULL,
	`image` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `product_images_peca` ON `product_images` (`product_id`);--> statement-breakpoint
CREATE TABLE `product_variants` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product_id` integer NOT NULL,
	`size` text NOT NULL,
	`stock` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "estoque_tamanho_valido" CHECK("product_variants"."stock" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tamanho_unico` ON `product_variants` (`product_id`,`size`);--> statement-breakpoint
CREATE TABLE `products` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`price` integer,
	`promo_price` integer,
	`promo_starts_at` integer,
	`promo_ends_at` integer,
	`is_active` integer DEFAULT true NOT NULL,
	`featured` integer DEFAULT false NOT NULL,
	`image` text DEFAULT '' NOT NULL,
	`sku` text DEFAULT '' NOT NULL,
	`weight` integer,
	`dimensions` text DEFAULT '' NOT NULL,
	`search_terms` text DEFAULT '' NOT NULL,
	`search_index` text DEFAULT '' NOT NULL,
	`try_on_type` text DEFAULT '' NOT NULL,
	`try_on_image` text DEFAULT '' NOT NULL,
	`stock` integer,
	`gender` text DEFAULT '' NOT NULL,
	`material_id` integer NOT NULL,
	`category_id` integer,
	`occasion_id` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`material_id`) REFERENCES `materials`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`occasion_id`) REFERENCES `occasions`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "preco_valido" CHECK(("products"."price" IS NULL OR "products"."price" >= 0) AND ("products"."promo_price" IS NULL OR "products"."promo_price" >= 0)),
	CONSTRAINT "estoque_valido" CHECK("products"."stock" IS NULL OR "products"."stock" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `products_slug_unique` ON `products` (`slug`);--> statement-breakpoint
CREATE INDEX `products_vitrine` ON `products` (`is_active`,`featured`,`name`);--> statement-breakpoint
CREATE INDEX `products_categoria` ON `products` (`category_id`);--> statement-breakpoint
CREATE TABLE `rate_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`count` integer NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `recovery_codes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`code_hash` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `codigo_unico` ON `recovery_codes` (`user_id`,`code_hash`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`verified` integer DEFAULT false NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sessions_usuario` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `site_config` (
	`id` integer PRIMARY KEY NOT NULL,
	`brand_name` text DEFAULT 'OuriPrata' NOT NULL,
	`brand_tagline` text DEFAULT 'Joalheria' NOT NULL,
	`logo` text DEFAULT '' NOT NULL,
	`meta_description` text DEFAULT 'Joias em ouro e prata, com atendimento próximo e peças sob medida.' NOT NULL,
	`footer_text` text DEFAULT 'Joias em ouro e prata, feitas com amor e cuidado para cada momento especial da sua vida.' NOT NULL,
	`palette` text DEFAULT 'marfim' NOT NULL,
	`accent_color` text DEFAULT '' NOT NULL,
	`heading_font` text DEFAULT 'cormorant' NOT NULL,
	`announcement_active` integer DEFAULT false NOT NULL,
	`announcement_text` text DEFAULT '' NOT NULL,
	`announcement_url` text DEFAULT '' NOT NULL,
	`hero_title` text DEFAULT 'Joias para guardar momentos' NOT NULL,
	`hero_subtitle` text DEFAULT 'Ouro e prata em peças escolhidas uma a uma, com atendimento próximo do começo ao fim.' NOT NULL,
	`hero_button` text DEFAULT 'Ver a coleção' NOT NULL,
	`hero_button_url` text DEFAULT '/colecao/' NOT NULL,
	`hero_image` text DEFAULT '' NOT NULL,
	`hero_image_mobile` text DEFAULT '' NOT NULL,
	`whatsapp` text DEFAULT '5537998623061' NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`instagram` text DEFAULT '' NOT NULL,
	`facebook` text DEFAULT '' NOT NULL,
	`tiktok` text DEFAULT '' NOT NULL,
	`address` text DEFAULT 'Av. 1° de Junho, 411 – Sala 501, Centro' NOT NULL,
	`city` text DEFAULT 'Divinópolis – MG' NOT NULL,
	`maps_url` text DEFAULT 'https://maps.app.goo.gl/EhoHJBKm7o2f9R4U7' NOT NULL,
	`opening_hours` text DEFAULT 'Segunda a sexta, das 9h às 17h' NOT NULL,
	`legal_name` text DEFAULT '' NOT NULL,
	`legal_document` text DEFAULT '' NOT NULL,
	`show_prices` integer DEFAULT true NOT NULL,
	`try_on_active` integer DEFAULT true NOT NULL,
	`assistant_active` integer DEFAULT true NOT NULL,
	`assistant_name` text DEFAULT 'Aurora' NOT NULL,
	`assistant_greeting` text DEFAULT 'Oi! Posso ajudar a encontrar uma peça, escolher um presente ou tirar dúvidas sobre a loja.' NOT NULL,
	`last_backup_at` integer,
	CONSTRAINT "uma_linha_so" CHECK("site_config"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE `testimonials` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`city` text DEFAULT '' NOT NULL,
	`text` text NOT NULL,
	`rating` integer DEFAULT 5 NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`role` text NOT NULL,
	`password_hash` text NOT NULL,
	`totp_secret` text DEFAULT '' NOT NULL,
	`totp_last_step` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);