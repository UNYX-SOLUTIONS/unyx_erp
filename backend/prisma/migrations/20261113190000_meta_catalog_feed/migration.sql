-- Feed público del catálogo Meta Commerce.
-- Singleton: una fila por despliegue (el catálogo Altosa es global al ERP).

CREATE TYPE "MetaFeedStatus" AS ENUM ('READY', 'GENERATING', 'ERROR');

CREATE TABLE "meta_catalog_feed" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "password_encrypted" TEXT NOT NULL,
    "csv" TEXT,
    "scope" TEXT NOT NULL DEFAULT 'published',
    "status" "MetaFeedStatus" NOT NULL DEFAULT 'READY',
    "stale" BOOLEAN NOT NULL DEFAULT true,
    "rows" INTEGER NOT NULL DEFAULT 0,
    "skipped" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "etag" TEXT,
    "generated_at" TIMESTAMP(3),
    "last_downloaded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "meta_catalog_feed_pkey" PRIMARY KEY ("id")
);
