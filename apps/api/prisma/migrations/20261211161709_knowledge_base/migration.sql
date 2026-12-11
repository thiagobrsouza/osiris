-- CreateTable
CREATE TABLE "kb_articles" (
    "id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "content_md" TEXT NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "author_id" UUID,
    "updated_by_id" UUID,
    "search" tsvector,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "kb_articles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "kb_articles_search_idx" ON "kb_articles" USING GIN ("search");

-- CreateIndex
CREATE INDEX "kb_articles_category_idx" ON "kb_articles"("category");

-- AddForeignKey
ALTER TABLE "kb_articles" ADD CONSTRAINT "kb_articles_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kb_articles" ADD CONSTRAINT "kb_articles_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Busca em português sem acentos (H26): unaccent + dicionário portuguese, mantida por trigger.
CREATE EXTENSION IF NOT EXISTS unaccent;

-- unaccent() não é IMMUTABLE; este invólucro fixa o dicionário para poder ser usado em índices e triggers.
CREATE OR REPLACE FUNCTION osiris_unaccent(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$;

CREATE OR REPLACE FUNCTION kb_articles_search_update() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  NEW.search :=
    setweight(to_tsvector('portuguese', osiris_unaccent(coalesce(NEW.title, ''))), 'A') ||
    setweight(to_tsvector('portuguese', osiris_unaccent(coalesce(NEW.category, '') || ' ' || array_to_string(coalesce(NEW.tags, '{}'), ' '))), 'B') ||
    setweight(to_tsvector('portuguese', osiris_unaccent(coalesce(NEW.content_md, ''))), 'C');
  RETURN NEW;
END
$$;

CREATE TRIGGER kb_articles_search_trigger
  BEFORE INSERT OR UPDATE OF title, category, tags, content_md ON "kb_articles"
  FOR EACH ROW EXECUTE FUNCTION kb_articles_search_update();
