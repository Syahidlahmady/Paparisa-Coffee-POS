-- ============================================================================
-- Paparisa Bandrey POS — All-in-One Supabase PostgreSQL Migration Script
-- Jalankan langsung di Supabase Dashboard -> SQL Editor (sekali klik Run).
-- Aman dijalankan ulang (idempotent).
-- ============================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS "public";

-- 1. Tables
CREATE TABLE IF NOT EXISTS "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'CASHIER',
    "phone" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Category" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "icon" TEXT NOT NULL DEFAULT 'Coffee',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Product" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sku" TEXT,
    "description" TEXT,
    "price" INTEGER NOT NULL,
    "largePrice" INTEGER,
    "cost" INTEGER NOT NULL DEFAULT 0,
    "image" TEXT,
    "categoryId" TEXT NOT NULL,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "lowStockThreshold" INTEGER NOT NULL DEFAULT 10,
    "trackStock" BOOLEAN NOT NULL DEFAULT true,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "hasOptions" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Customer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "points" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Order" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "customerId" TEXT,
    "cashierId" TEXT NOT NULL,
    "orderType" TEXT NOT NULL DEFAULT 'DINE_IN',
    "subtotal" INTEGER NOT NULL,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "tax" INTEGER NOT NULL DEFAULT 0,
    "service" INTEGER NOT NULL DEFAULT 0,
    "total" INTEGER NOT NULL,
    "paymentMethod" TEXT NOT NULL,
    "amountPaid" INTEGER NOT NULL,
    "change" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PAID',
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "OrderItem" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "options" TEXT,
    "note" TEXT,
    "subtotal" INTEGER NOT NULL,
    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "StockMovement" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "note" TEXT,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Expense" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Setting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    CONSTRAINT "Setting_pkey" PRIMARY KEY ("key")
);

-- 2. Indexes
CREATE UNIQUE INDEX IF NOT EXISTS "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX IF NOT EXISTS "Category_name_key" ON "Category"("name");
CREATE UNIQUE INDEX IF NOT EXISTS "Category_slug_key" ON "Category"("slug");
CREATE UNIQUE INDEX IF NOT EXISTS "Product_sku_key" ON "Product"("sku");
CREATE UNIQUE INDEX IF NOT EXISTS "Customer_phone_key" ON "Customer"("phone");
CREATE UNIQUE INDEX IF NOT EXISTS "Order_code_key" ON "Order"("code");
CREATE INDEX IF NOT EXISTS "Order_createdAt_idx" ON "Order"("createdAt");

-- 3. Foreign Keys (Idempotent)
DO $$ BEGIN
  ALTER TABLE "Product" ADD CONSTRAINT "Product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Order" ADD CONSTRAINT "Order_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Order" ADD CONSTRAINT "Order_cashierId_fkey" FOREIGN KEY ("cashierId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Expense" ADD CONSTRAINT "Expense_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 4. Data Exported from SQLite (prisma/paparisa.db)
-- Catatan Keamanan: Data akun & passwordHash sengaja TIDAK disertakan dalam file SQL di repositori Git.
-- Buat akun admin awal menggunakan `npm run db:seed` di lingkungan terisolasi lalu segera ganti password defaultnya.

-- Categories
INSERT INTO "Category" ("id", "name", "slug", "icon", "sortOrder", "createdAt") VALUES ('cmx3fd2j10004ik5vl2gbzhuh', 'Coffee', 'coffee', 'Coffee', 1, '2026-11-30T15:30:29.773Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "slug" = EXCLUDED."slug", "icon" = EXCLUDED."icon", "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Category" ("id", "name", "slug", "icon", "sortOrder", "createdAt") VALUES ('cmx3fd2j40005ik5vkeac42gl', 'Non-Coffee', 'non-coffee', 'Milk', 2, '2026-11-30T15:30:29.777Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "slug" = EXCLUDED."slug", "icon" = EXCLUDED."icon", "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Category" ("id", "name", "slug", "icon", "sortOrder", "createdAt") VALUES ('cmx3fd2jh0006ik5vwbp8p75c', 'Signature', 'signature', 'Sparkles', 3, '2026-11-30T15:30:29.789Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "slug" = EXCLUDED."slug", "icon" = EXCLUDED."icon", "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Category" ("id", "name", "slug", "icon", "sortOrder", "createdAt") VALUES ('cmx3fd2kq0007ik5ve8xvdo4z', 'Tea', 'tea', 'Leaf', 4, '2026-11-30T15:30:29.834Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "slug" = EXCLUDED."slug", "icon" = EXCLUDED."icon", "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Category" ("id", "name", "slug", "icon", "sortOrder", "createdAt") VALUES ('cmx3fd2kw0008ik5v2wtynfdc', 'Food', 'food', 'UtensilsCrossed', 5, '2026-11-30T15:30:29.840Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "slug" = EXCLUDED."slug", "icon" = EXCLUDED."icon", "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Category" ("id", "name", "slug", "icon", "sortOrder", "createdAt") VALUES ('cmx3fd2l10009ik5vcykya9rr', 'Snacks', 'snacks', 'Cookie', 6, '2026-11-30T15:30:29.845Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "slug" = EXCLUDED."slug", "icon" = EXCLUDED."icon", "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Category" ("id", "name", "slug", "icon", "sortOrder", "createdAt") VALUES ('cmx4lnytd0009ikf6o6mif4lx', 'dessert', 'dessert', 'Sandwich', 7, '2026-12-01T11:14:42.049Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "slug" = EXCLUDED."slug", "icon" = EXCLUDED."icon", "sortOrder" = EXCLUDED."sortOrder";

-- Products
INSERT INTO "Product" ("id", "name", "sku", "description", "price", "largePrice", "cost", "image", "categoryId", "stock", "lowStockThreshold", "trackStock", "isAvailable", "hasOptions", "createdAt", "updatedAt") VALUES ('cmx3fd2lh000bik5vlp4tpawz', 'Espresso', 'PPR-001', 'Double shot arabika Banda Neira, pekat dan bold.', 18000, NULL, 6000, '/products/espresso.jpg', 'cmx3fd2j10004ik5vl2gbzhuh', 24, 10, true, true, true, '2026-11-30T15:30:29.859Z'::timestamptz, '2026-12-02T05:57:28.153Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "sku" = EXCLUDED."sku", "description" = EXCLUDED."description", "price" = EXCLUDED."price", "largePrice" = EXCLUDED."largePrice", "cost" = EXCLUDED."cost", "image" = EXCLUDED."image", "categoryId" = EXCLUDED."categoryId", "stock" = EXCLUDED."stock", "lowStockThreshold" = EXCLUDED."lowStockThreshold", "trackStock" = EXCLUDED."trackStock", "isAvailable" = EXCLUDED."isAvailable", "hasOptions" = EXCLUDED."hasOptions", "updatedAt" = EXCLUDED."updatedAt";
INSERT INTO "Product" ("id", "name", "sku", "description", "price", "largePrice", "cost", "image", "categoryId", "stock", "lowStockThreshold", "trackStock", "isAvailable", "hasOptions", "createdAt", "updatedAt") VALUES ('cmx3fd2lr000dik5vjk6qg5un', 'Americano', 'PPR-002', 'Espresso dengan air panas, bersih dan ringan.', 22000, 22000, 7000, '/products/americano.jpg', 'cmx3fd2j10004ik5vl2gbzhuh', 71, 10, true, true, true, '2026-11-30T15:30:29.871Z'::timestamptz, '2026-12-02T06:01:45.802Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "sku" = EXCLUDED."sku", "description" = EXCLUDED."description", "price" = EXCLUDED."price", "largePrice" = EXCLUDED."largePrice", "cost" = EXCLUDED."cost", "image" = EXCLUDED."image", "categoryId" = EXCLUDED."categoryId", "stock" = EXCLUDED."stock", "lowStockThreshold" = EXCLUDED."lowStockThreshold", "trackStock" = EXCLUDED."trackStock", "isAvailable" = EXCLUDED."isAvailable", "hasOptions" = EXCLUDED."hasOptions", "updatedAt" = EXCLUDED."updatedAt";
INSERT INTO "Product" ("id", "name", "sku", "description", "price", "largePrice", "cost", "image", "categoryId", "stock", "lowStockThreshold", "trackStock", "isAvailable", "hasOptions", "createdAt", "updatedAt") VALUES ('cmx3fd2m2000fik5vysfhf0zj', 'Cappuccino', 'PPR-003', 'Espresso, susu steamed, dan foam lembut.', 28000, NULL, 9000, '/products/cappuccino.jpg', 'cmx3fd2j10004ik5vl2gbzhuh', 94, 10, true, true, true, '2026-11-30T15:30:29.882Z'::timestamptz, '2026-12-01T05:14:13.979Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "sku" = EXCLUDED."sku", "description" = EXCLUDED."description", "price" = EXCLUDED."price", "largePrice" = EXCLUDED."largePrice", "cost" = EXCLUDED."cost", "image" = EXCLUDED."image", "categoryId" = EXCLUDED."categoryId", "stock" = EXCLUDED."stock", "lowStockThreshold" = EXCLUDED."lowStockThreshold", "trackStock" = EXCLUDED."trackStock", "isAvailable" = EXCLUDED."isAvailable", "hasOptions" = EXCLUDED."hasOptions", "updatedAt" = EXCLUDED."updatedAt";
INSERT INTO "Product" ("id", "name", "sku", "description", "price", "largePrice", "cost", "image", "categoryId", "stock", "lowStockThreshold", "trackStock", "isAvailable", "hasOptions", "createdAt", "updatedAt") VALUES ('cmx3fd2m9000hik5vhebrhbif', 'Caffè Latte', 'PPR-004', 'Espresso dengan susu segar yang creamy.', 28000, NULL, 9000, '/products/caffe-latte.jpg', 'cmx3fd2j10004ik5vl2gbzhuh', 44, 10, true, true, true, '2026-11-30T15:30:29.889Z'::timestamptz, '2026-12-02T06:01:45.829Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "sku" = EXCLUDED."sku", "description" = EXCLUDED."description", "price" = EXCLUDED."price", "largePrice" = EXCLUDED."largePrice", "cost" = EXCLUDED."cost", "image" = EXCLUDED."image", "categoryId" = EXCLUDED."categoryId", "stock" = EXCLUDED."stock", "lowStockThreshold" = EXCLUDED."lowStockThreshold", "trackStock" = EXCLUDED."trackStock", "isAvailable" = EXCLUDED."isAvailable", "hasOptions" = EXCLUDED."hasOptions", "updatedAt" = EXCLUDED."updatedAt";
INSERT INTO "Product" ("id", "name", "sku", "description", "price", "largePrice", "cost", "image", "categoryId", "stock", "lowStockThreshold", "trackStock", "isAvailable", "hasOptions", "createdAt", "updatedAt") VALUES ('cmx3fd2mm000jik5vfx8yn26o', 'Kopi Susu Gula Aren', 'PPR-005', 'Kopi susu dengan gula aren asli Maluku.', 25000, NULL, 8000, '/products/kopi-susu-gula-aren.jpg', 'cmx3fd2j10004ik5vl2gbzhuh', 60, 10, true, true, true, '2026-11-30T15:30:29.902Z'::timestamptz, '2026-12-01T15:55:55.605Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "sku" = EXCLUDED."sku", "description" = EXCLUDED."description", "price" = EXCLUDED."price", "largePrice" = EXCLUDED."largePrice", "cost" = EXCLUDED."cost", "image" = EXCLUDED."image", "categoryId" = EXCLUDED."categoryId", "stock" = EXCLUDED."stock", "lowStockThreshold" = EXCLUDED."lowStockThreshold", "trackStock" = EXCLUDED."trackStock", "isAvailable" = EXCLUDED."isAvailable", "hasOptions" = EXCLUDED."hasOptions", "updatedAt" = EXCLUDED."updatedAt";
INSERT INTO "Product" ("id", "name", "sku", "description", "price", "largePrice", "cost", "image", "categoryId", "stock", "lowStockThreshold", "trackStock", "isAvailable", "hasOptions", "createdAt", "updatedAt") VALUES ('cmx3fd2ms000lik5vzp31lx8j', 'Pala Latte', 'PPR-006', 'Latte dengan sirup pala khas Banda Neira.', 35000, NULL, 11000, '/products/pala-latte.jpg', 'cmx3fd2jh0006ik5vwbp8p75c', 43, 10, true, true, true, '2026-11-30T15:30:29.908Z'::timestamptz, '2026-11-30T15:30:29.908Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "sku" = EXCLUDED."sku", "description" = EXCLUDED."description", "price" = EXCLUDED."price", "largePrice" = EXCLUDED."largePrice", "cost" = EXCLUDED."cost", "image" = EXCLUDED."image", "categoryId" = EXCLUDED."categoryId", "stock" = EXCLUDED."stock", "lowStockThreshold" = EXCLUDED."lowStockThreshold", "trackStock" = EXCLUDED."trackStock", "isAvailable" = EXCLUDED."isAvailable", "hasOptions" = EXCLUDED."hasOptions", "updatedAt" = EXCLUDED."updatedAt";
INSERT INTO "Product" ("id", "name", "sku", "description", "price", "largePrice", "cost", "image", "categoryId", "stock", "lowStockThreshold", "trackStock", "isAvailable", "hasOptions", "createdAt", "updatedAt") VALUES ('cmx3fd2no000nik5vi6n3ytlv', 'Banda Cold Brew', 'PPR-007', 'Cold brew 18 jam dengan sentuhan jeruk.', 32000, NULL, 10000, '/products/banda-cold-brew.jpg', 'cmx3fd2jh0006ik5vwbp8p75c', 6, 10, true, true, true, '2026-11-30T15:30:29.940Z'::timestamptz, '2026-11-30T15:30:29.940Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "sku" = EXCLUDED."sku", "description" = EXCLUDED."description", "price" = EXCLUDED."price", "largePrice" = EXCLUDED."largePrice", "cost" = EXCLUDED."cost", "image" = EXCLUDED."image", "categoryId" = EXCLUDED."categoryId", "stock" = EXCLUDED."stock", "lowStockThreshold" = EXCLUDED."lowStockThreshold", "trackStock" = EXCLUDED."trackStock", "isAvailable" = EXCLUDED."isAvailable", "hasOptions" = EXCLUDED."hasOptions", "updatedAt" = EXCLUDED."updatedAt";
INSERT INTO "Product" ("id", "name", "sku", "description", "price", "largePrice", "cost", "image", "categoryId", "stock", "lowStockThreshold", "trackStock", "isAvailable", "hasOptions", "createdAt", "updatedAt") VALUES ('cmx3fd2nz000pik5vk66tlctu', 'Matcha Latte', 'PPR-008', 'Matcha Jepang premium dengan susu segar.', 30000, NULL, 10000, '/products/matcha-latte.jpg', 'cmx3fd2j40005ik5vkeac42gl', 118, 10, true, true, true, '2026-11-30T15:30:29.951Z'::timestamptz, '2026-11-30T15:30:29.951Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "sku" = EXCLUDED."sku", "description" = EXCLUDED."description", "price" = EXCLUDED."price", "largePrice" = EXCLUDED."largePrice", "cost" = EXCLUDED."cost", "image" = EXCLUDED."image", "categoryId" = EXCLUDED."categoryId", "stock" = EXCLUDED."stock", "lowStockThreshold" = EXCLUDED."lowStockThreshold", "trackStock" = EXCLUDED."trackStock", "isAvailable" = EXCLUDED."isAvailable", "hasOptions" = EXCLUDED."hasOptions", "updatedAt" = EXCLUDED."updatedAt";
INSERT INTO "Product" ("id", "name", "sku", "description", "price", "largePrice", "cost", "image", "categoryId", "stock", "lowStockThreshold", "trackStock", "isAvailable", "hasOptions", "createdAt", "updatedAt") VALUES ('cmx3fd2o7000rik5v73iuqrp2', 'Chocolate', 'PPR-009', 'Cokelat pekat dengan whipped cream.', 27000, NULL, 8000, '/products/chocolate.jpg', 'cmx3fd2j40005ik5vkeac42gl', 74, 10, true, true, true, '2026-11-30T15:30:29.959Z'::timestamptz, '2026-11-30T15:30:29.959Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "sku" = EXCLUDED."sku", "description" = EXCLUDED."description", "price" = EXCLUDED."price", "largePrice" = EXCLUDED."largePrice", "cost" = EXCLUDED."cost", "image" = EXCLUDED."image", "categoryId" = EXCLUDED."categoryId", "stock" = EXCLUDED."stock", "lowStockThreshold" = EXCLUDED."lowStockThreshold", "trackStock" = EXCLUDED."trackStock", "isAvailable" = EXCLUDED."isAvailable", "hasOptions" = EXCLUDED."hasOptions", "updatedAt" = EXCLUDED."updatedAt";
INSERT INTO "Product" ("id", "name", "sku", "description", "price", "largePrice", "cost", "image", "categoryId", "stock", "lowStockThreshold", "trackStock", "isAvailable", "hasOptions", "createdAt", "updatedAt") VALUES ('cmx3fd2ok000tik5v8ehagyn7', 'Red Velvet Latte', 'PPR-010', 'Red velvet lembut dengan susu creamy.', 28000, NULL, 8500, '/products/red-velvet.jpg', 'cmx3fd2j40005ik5vkeac42gl', 75, 10, true, true, true, '2026-11-30T15:30:29.972Z'::timestamptz, '2026-11-30T15:30:29.972Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "sku" = EXCLUDED."sku", "description" = EXCLUDED."description", "price" = EXCLUDED."price", "largePrice" = EXCLUDED."largePrice", "cost" = EXCLUDED."cost", "image" = EXCLUDED."image", "categoryId" = EXCLUDED."categoryId", "stock" = EXCLUDED."stock", "lowStockThreshold" = EXCLUDED."lowStockThreshold", "trackStock" = EXCLUDED."trackStock", "isAvailable" = EXCLUDED."isAvailable", "hasOptions" = EXCLUDED."hasOptions", "updatedAt" = EXCLUDED."updatedAt";
INSERT INTO "Product" ("id", "name", "sku", "description", "price", "largePrice", "cost", "image", "categoryId", "stock", "lowStockThreshold", "trackStock", "isAvailable", "hasOptions", "createdAt", "updatedAt") VALUES ('cmx3fd2op000vik5v98v6y7wh', 'Teh Pala', 'PPR-011', 'Teh hangat dengan rempah pala dan kayu manis.', 20000, NULL, 5000, '/products/teh-pala.jpg', 'cmx3fd2kq0007ik5ve8xvdo4z', 49, 10, true, true, true, '2026-11-30T15:30:29.977Z'::timestamptz, '2026-11-30T15:30:29.977Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "sku" = EXCLUDED."sku", "description" = EXCLUDED."description", "price" = EXCLUDED."price", "largePrice" = EXCLUDED."largePrice", "cost" = EXCLUDED."cost", "image" = EXCLUDED."image", "categoryId" = EXCLUDED."categoryId", "stock" = EXCLUDED."stock", "lowStockThreshold" = EXCLUDED."lowStockThreshold", "trackStock" = EXCLUDED."trackStock", "isAvailable" = EXCLUDED."isAvailable", "hasOptions" = EXCLUDED."hasOptions", "updatedAt" = EXCLUDED."updatedAt";
INSERT INTO "Product" ("id", "name", "sku", "description", "price", "largePrice", "cost", "image", "categoryId", "stock", "lowStockThreshold", "trackStock", "isAvailable", "hasOptions", "createdAt", "updatedAt") VALUES ('cmx3fd2ox000xik5vozh4ct48', 'Lemon Tea', 'PPR-012', 'Teh segar dengan perasan lemon.', 18000, NULL, 4500, '/products/lemon-tea.jpg', 'cmx3fd2kq0007ik5ve8xvdo4z', 35, 10, true, true, true, '2026-11-30T15:30:29.985Z'::timestamptz, '2026-11-30T15:30:29.985Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "sku" = EXCLUDED."sku", "description" = EXCLUDED."description", "price" = EXCLUDED."price", "largePrice" = EXCLUDED."largePrice", "cost" = EXCLUDED."cost", "image" = EXCLUDED."image", "categoryId" = EXCLUDED."categoryId", "stock" = EXCLUDED."stock", "lowStockThreshold" = EXCLUDED."lowStockThreshold", "trackStock" = EXCLUDED."trackStock", "isAvailable" = EXCLUDED."isAvailable", "hasOptions" = EXCLUDED."hasOptions", "updatedAt" = EXCLUDED."updatedAt";
INSERT INTO "Product" ("id", "name", "sku", "description", "price", "largePrice", "cost", "image", "categoryId", "stock", "lowStockThreshold", "trackStock", "isAvailable", "hasOptions", "createdAt", "updatedAt") VALUES ('cmx3fd2p9000zik5vymg1h5mx', 'Nasi Goreng Paparisa', 'PPR-013', 'Nasi goreng rempah dengan telur mata sapi.', 38000, NULL, 14000, '/products/nasi-goreng.jpg', 'cmx3fd2kw0008ik5v2wtynfdc', 101, 10, true, true, false, '2026-11-30T15:30:29.996Z'::timestamptz, '2026-12-01T16:01:35.439Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "sku" = EXCLUDED."sku", "description" = EXCLUDED."description", "price" = EXCLUDED."price", "largePrice" = EXCLUDED."largePrice", "cost" = EXCLUDED."cost", "image" = EXCLUDED."image", "categoryId" = EXCLUDED."categoryId", "stock" = EXCLUDED."stock", "lowStockThreshold" = EXCLUDED."lowStockThreshold", "trackStock" = EXCLUDED."trackStock", "isAvailable" = EXCLUDED."isAvailable", "hasOptions" = EXCLUDED."hasOptions", "updatedAt" = EXCLUDED."updatedAt";
INSERT INTO "Product" ("id", "name", "sku", "description", "price", "largePrice", "cost", "image", "categoryId", "stock", "lowStockThreshold", "trackStock", "isAvailable", "hasOptions", "createdAt", "updatedAt") VALUES ('cmx3fd2pk0011ik5vgw2fb22j', 'Roti Bakar', 'PPR-014', 'Roti bakar cokelat keju.', 24000, NULL, 8000, '/products/roti-bakar.jpg', 'cmx3fd2kw0008ik5v2wtynfdc', 111, 10, true, true, false, '2026-11-30T15:30:30.009Z'::timestamptz, '2026-11-30T15:30:30.009Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "sku" = EXCLUDED."sku", "description" = EXCLUDED."description", "price" = EXCLUDED."price", "largePrice" = EXCLUDED."largePrice", "cost" = EXCLUDED."cost", "image" = EXCLUDED."image", "categoryId" = EXCLUDED."categoryId", "stock" = EXCLUDED."stock", "lowStockThreshold" = EXCLUDED."lowStockThreshold", "trackStock" = EXCLUDED."trackStock", "isAvailable" = EXCLUDED."isAvailable", "hasOptions" = EXCLUDED."hasOptions", "updatedAt" = EXCLUDED."updatedAt";
INSERT INTO "Product" ("id", "name", "sku", "description", "price", "largePrice", "cost", "image", "categoryId", "stock", "lowStockThreshold", "trackStock", "isAvailable", "hasOptions", "createdAt", "updatedAt") VALUES ('cmx3fd2q20013ik5vzzgcyizf', 'Pisang Goreng', 'PPR-015', 'Pisang goreng renyah dengan sambal roa.', 20000, NULL, 6000, '/products/pisang-goreng.jpg', 'cmx3fd2l10009ik5vcykya9rr', 66, 10, true, true, false, '2026-11-30T15:30:30.024Z'::timestamptz, '2026-12-01T16:12:55.826Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "sku" = EXCLUDED."sku", "description" = EXCLUDED."description", "price" = EXCLUDED."price", "largePrice" = EXCLUDED."largePrice", "cost" = EXCLUDED."cost", "image" = EXCLUDED."image", "categoryId" = EXCLUDED."categoryId", "stock" = EXCLUDED."stock", "lowStockThreshold" = EXCLUDED."lowStockThreshold", "trackStock" = EXCLUDED."trackStock", "isAvailable" = EXCLUDED."isAvailable", "hasOptions" = EXCLUDED."hasOptions", "updatedAt" = EXCLUDED."updatedAt";
INSERT INTO "Product" ("id", "name", "sku", "description", "price", "largePrice", "cost", "image", "categoryId", "stock", "lowStockThreshold", "trackStock", "isAvailable", "hasOptions", "createdAt", "updatedAt") VALUES ('cmx3fd2qd0015ik5v107qcwa3', 'Butter Croissant', 'PPR-016', 'Croissant mentega yang flaky.', 22000, NULL, 9000, '/products/croissant.jpg', 'cmx3fd2l10009ik5vcykya9rr', 0, 10, true, true, false, '2026-11-30T15:30:30.037Z'::timestamptz, '2026-12-01T16:01:35.437Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "sku" = EXCLUDED."sku", "description" = EXCLUDED."description", "price" = EXCLUDED."price", "largePrice" = EXCLUDED."largePrice", "cost" = EXCLUDED."cost", "image" = EXCLUDED."image", "categoryId" = EXCLUDED."categoryId", "stock" = EXCLUDED."stock", "lowStockThreshold" = EXCLUDED."lowStockThreshold", "trackStock" = EXCLUDED."trackStock", "isAvailable" = EXCLUDED."isAvailable", "hasOptions" = EXCLUDED."hasOptions", "updatedAt" = EXCLUDED."updatedAt";
INSERT INTO "Product" ("id", "name", "sku", "description", "price", "largePrice", "cost", "image", "categoryId", "stock", "lowStockThreshold", "trackStock", "isAvailable", "hasOptions", "createdAt", "updatedAt") VALUES ('cmx3fd2qh0017ik5vkp2d1rfv', 'Kue Lapis Banda', 'PPR-017', 'Kue lapis rempah khas Banda (musiman).', 18000, NULL, 7000, NULL, 'cmx3fd2l10009ik5vcykya9rr', 0, 10, true, true, false, '2026-11-30T15:30:30.041Z'::timestamptz, '2026-12-01T05:15:28.580Z'::timestamptz) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "sku" = EXCLUDED."sku", "description" = EXCLUDED."description", "price" = EXCLUDED."price", "largePrice" = EXCLUDED."largePrice", "cost" = EXCLUDED."cost", "image" = EXCLUDED."image", "categoryId" = EXCLUDED."categoryId", "stock" = EXCLUDED."stock", "lowStockThreshold" = EXCLUDED."lowStockThreshold", "trackStock" = EXCLUDED."trackStock", "isAvailable" = EXCLUDED."isAvailable", "hasOptions" = EXCLUDED."hasOptions", "updatedAt" = EXCLUDED."updatedAt";

-- StockMovements
INSERT INTO "StockMovement" ("id", "productId", "type", "quantity", "note", "userId", "createdAt") VALUES ('cmx3fdakd02vxik5v5l6jjnno', 'cmx3fd2lh000bik5vlp4tpawz', 'IN', 25, 'Stok awal', NULL, '2026-10-31T15:00:00.000Z'::timestamptz) ON CONFLICT ("id") DO NOTHING;
INSERT INTO "StockMovement" ("id", "productId", "type", "quantity", "note", "userId", "createdAt") VALUES ('cmx3fdakh02vzik5vdrgz81h3', 'cmx3fd2lr000dik5vjk6qg5un', 'IN', 75, 'Stok awal', NULL, '2026-10-31T15:00:00.000Z'::timestamptz) ON CONFLICT ("id") DO NOTHING;
INSERT INTO "StockMovement" ("id", "productId", "type", "quantity", "note", "userId", "createdAt") VALUES ('cmx3fdakk02w1ik5vyc50anjg', 'cmx3fd2m2000fik5vysfhf0zj', 'IN', 95, 'Stok awal', NULL, '2026-10-31T15:00:00.000Z'::timestamptz) ON CONFLICT ("id") DO NOTHING;
INSERT INTO "StockMovement" ("id", "productId", "type", "quantity", "note", "userId", "createdAt") VALUES ('cmx3fdakq02w3ik5vi2cn0471', 'cmx3fd2m9000hik5vhebrhbif', 'IN', 50, 'Stok awal', NULL, '2026-10-31T15:00:00.000Z'::timestamptz) ON CONFLICT ("id") DO NOTHING;
INSERT INTO "StockMovement" ("id", "productId", "type", "quantity", "note", "userId", "createdAt") VALUES ('cmx3fdakv02w5ik5vopq6w4cl', 'cmx3fd2mm000jik5vfx8yn26o', 'IN', 61, 'Stok awal', NULL, '2026-10-31T15:00:00.000Z'::timestamptz) ON CONFLICT ("id") DO NOTHING;
INSERT INTO "StockMovement" ("id", "productId", "type", "quantity", "note", "userId", "createdAt") VALUES ('cmx3fdaky02w7ik5vbu4i9ca8', 'cmx3fd2ms000lik5vzp31lx8j', 'IN', 43, 'Stok awal', NULL, '2026-10-31T15:00:00.000Z'::timestamptz) ON CONFLICT ("id") DO NOTHING;
INSERT INTO "StockMovement" ("id", "productId", "type", "quantity", "note", "userId", "createdAt") VALUES ('cmx3fdal402w9ik5vys2q18up', 'cmx3fd2no000nik5vi6n3ytlv', 'IN', 6, 'Stok awal', NULL, '2026-10-31T15:00:00.000Z'::timestamptz) ON CONFLICT ("id") DO NOTHING;
INSERT INTO "StockMovement" ("id", "productId", "type", "quantity", "note", "userId", "createdAt") VALUES ('cmx3fdal802wbik5v3rjnr6tg', 'cmx3fd2nz000pik5vk66tlctu', 'IN', 118, 'Stok awal', NULL, '2026-10-31T15:00:00.000Z'::timestamptz) ON CONFLICT ("id") DO NOTHING;
INSERT INTO "StockMovement" ("id", "productId", "type", "quantity", "note", "userId", "createdAt") VALUES ('cmx3fdalk02wdik5v76g2zmbg', 'cmx3fd2o7000rik5v73iuqrp2', 'IN', 74, 'Stok awal', NULL, '2026-10-31T15:00:00.000Z'::timestamptz) ON CONFLICT ("id") DO NOTHING;
INSERT INTO "StockMovement" ("id", "productId", "type", "quantity", "note", "userId", "createdAt") VALUES ('cmx3fdalp02wfik5vdlh39c66', 'cmx3fd2ok000tik5v8ehagyn7', 'IN', 75, 'Stok awal', NULL, '2026-10-31T15:00:00.000Z'::timestamptz) ON CONFLICT ("id") DO NOTHING;
INSERT INTO "StockMovement" ("id", "productId", "type", "quantity", "note", "userId", "createdAt") VALUES ('cmx3fdalu02whik5vzo7iy3wq', 'cmx3fd2op000vik5v98v6y7wh', 'IN', 49, 'Stok awal', NULL, '2026-10-31T15:00:00.000Z'::timestamptz) ON CONFLICT ("id") DO NOTHING;
INSERT INTO "StockMovement" ("id", "productId", "type", "quantity", "note", "userId", "createdAt") VALUES ('cmx3fdalx02wjik5vm5nnf85m', 'cmx3fd2ox000xik5vozh4ct48', 'IN', 35, 'Stok awal', NULL, '2026-10-31T15:00:00.000Z'::timestamptz) ON CONFLICT ("id") DO NOTHING;
INSERT INTO "StockMovement" ("id", "productId", "type", "quantity", "note", "userId", "createdAt") VALUES ('cmx3fdam902wlik5v4xbsy2mk', 'cmx3fd2p9000zik5vymg1h5mx', 'IN', 103, 'Stok awal', NULL, '2026-10-31T15:00:00.000Z'::timestamptz) ON CONFLICT ("id") DO NOTHING;
INSERT INTO "StockMovement" ("id", "productId", "type", "quantity", "note", "userId", "createdAt") VALUES ('cmx3fdame02wnik5vgc9ggxjv', 'cmx3fd2pk0011ik5vgw2fb22j', 'IN', 111, 'Stok awal', NULL, '2026-10-31T15:00:00.000Z'::timestamptz) ON CONFLICT ("id") DO NOTHING;
INSERT INTO "StockMovement" ("id", "productId", "type", "quantity", "note", "userId", "createdAt") VALUES ('cmx3fdamm02wpik5vfhvmrey0', 'cmx3fd2q20013ik5vzzgcyizf', 'IN', 68, 'Stok awal', NULL, '2026-10-31T15:00:00.000Z'::timestamptz) ON CONFLICT ("id") DO NOTHING;
INSERT INTO "StockMovement" ("id", "productId", "type", "quantity", "note", "userId", "createdAt") VALUES ('cmx3fdams02wrik5vooqrlosu', 'cmx3fd2qd0015ik5v107qcwa3', 'IN', 4, 'Stok awal', NULL, '2026-10-31T15:00:00.000Z'::timestamptz) ON CONFLICT ("id") DO NOTHING;
INSERT INTO "StockMovement" ("id", "productId", "type", "quantity", "note", "userId", "createdAt") VALUES ('cmx5prutw0001ikmuyw24aznt', 'cmx3fd2lr000dik5vjk6qg5un', 'ADJUST', 1, 'Ganti menu PPR-261202-0006: Pelanggan ganti menu', NULL, '2026-12-02T05:57:28.147Z'::timestamptz) ON CONFLICT ("id") DO NOTHING;
INSERT INTO "StockMovement" ("id", "productId", "type", "quantity", "note", "userId", "createdAt") VALUES ('cmx5pruu20003ikmu5njai1qx', 'cmx3fd2lh000bik5vlp4tpawz', 'ADJUST', -1, 'Ganti menu PPR-261202-0006: Pelanggan ganti menu', NULL, '2026-12-02T05:57:28.154Z'::timestamptz) ON CONFLICT ("id") DO NOTHING;
INSERT INTO "StockMovement" ("id", "productId", "type", "quantity", "note", "userId", "createdAt") VALUES ('cmx5psp6t0007ikmuff72m20u', 'cmx3fd2m9000hik5vhebrhbif', 'ADJUST', 1, 'Ganti menu PPR-261202-0004: Pelanggan ganti menu', NULL, '2026-12-02T05:58:07.494Z'::timestamptz) ON CONFLICT ("id") DO NOTHING;

-- Settings
INSERT INTO "Setting" ("key", "value") VALUES ('storeName', 'Paparisa Bandrey') ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";
INSERT INTO "Setting" ("key", "value") VALUES ('address', 'Boiyauw, Lonthor, Kec. Banda, Kabupaten Maluku Tengah, Maluku') ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";
INSERT INTO "Setting" ("key", "value") VALUES ('phone', '0910-21234') ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";
INSERT INTO "Setting" ("key", "value") VALUES ('taxRate', '0') ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";
INSERT INTO "Setting" ("key", "value") VALUES ('serviceRate', '0') ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";
INSERT INTO "Setting" ("key", "value") VALUES ('receiptFooter', 'Terima kasih telah berkunjung ke Paparisa Coffee — Banda Neira 🌿') ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";
INSERT INTO "Setting" ("key", "value") VALUES ('defaultDiscountRate', '0') ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";
INSERT INTO "Setting" ("key", "value") VALUES ('maxDiscountRate', '50') ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";
INSERT INTO "Setting" ("key", "value") VALUES ('payCash', 'true') ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";
INSERT INTO "Setting" ("key", "value") VALUES ('payQris', 'true') ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";
INSERT INTO "Setting" ("key", "value") VALUES ('payDebit', 'true') ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";
INSERT INTO "Setting" ("key", "value") VALUES ('payTransfer', 'true') ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";
INSERT INTO "Setting" ("key", "value") VALUES ('qrisMerchantName', 'Paparisa Bandrey Banda Neira') ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";
INSERT INTO "Setting" ("key", "value") VALUES ('bankName', 'Bank BRI') ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";
INSERT INTO "Setting" ("key", "value") VALUES ('bankAccountNumber', '') ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";
INSERT INTO "Setting" ("key", "value") VALUES ('bankAccountHolder', 'Paparisa Bandrey') ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";
INSERT INTO "Setting" ("key", "value") VALUES ('ewalletProvider', '') ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";
INSERT INTO "Setting" ("key", "value") VALUES ('ewalletNumber', '') ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";
INSERT INTO "Setting" ("key", "value") VALUES ('openingCashFloat', '500000') ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";
INSERT INTO "Setting" ("key", "value") VALUES ('qrisImage', '/uploads/qris-1796140976405.png') ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";

-- 5. Row Level Security (RLS) & Least-Privilege Grants
-- Seluruh akses database dilakukan server-side via Prisma; tutup akses langsung PostgREST untuk anon & authenticated.
ALTER TABLE public."User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Category" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Product" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Customer" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Order" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."OrderItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."StockMovement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Expense" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Setting" ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
  REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
EXCEPTION WHEN undefined_object OR insufficient_privilege THEN NULL; END $$;

-- 6. Storage Bucket Publik (untuk foto produk & QRIS)
DO $$ BEGIN
  INSERT INTO storage.buckets (id, name, public) VALUES ('paparisa-media', 'paparisa-media', true) ON CONFLICT (id) DO NOTHING;
EXCEPTION WHEN undefined_table OR insufficient_privilege THEN NULL; END $$;

COMMIT;
