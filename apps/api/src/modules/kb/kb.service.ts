import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth.types';
import { NOT_FOUND_MESSAGE } from '../../common/auth/client-scope';
import type { Page } from '../../common/http/pagination';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { excerpt, toPrefixQuery } from './kb-search';
import type { CreateArticleInput, ListArticlesInput, UpdateArticleInput } from './kb.schemas';

const select = {
  id: true,
  title: true,
  contentMd: true,
  category: true,
  tags: true,
  createdAt: true,
  updatedAt: true,
  author: { select: { id: true, name: true } },
  updatedBy: { select: { id: true, name: true } },
} satisfies Prisma.KbArticleSelect;
type Row = Prisma.KbArticleGetPayload<{ select: typeof select }>;

export interface ArticleSummary {
  id: string;
  title: string;
  category: string;
  tags: string[];
  excerpt: string;
  author: { id: string; name: string } | null;
  updatedAt: string;
}

export interface ArticleView extends Omit<ArticleSummary, 'excerpt'> {
  contentMd: string;
  updatedBy: { id: string; name: string } | null;
  createdAt: string;
}

export interface ArticlesPage extends Page<ArticleSummary> {
  categories: Array<{ name: string; count: number }>;
}

function toView(row: Row): ArticleView {
  return {
    id: row.id,
    title: row.title,
    contentMd: row.contentMd,
    category: row.category,
    tags: row.tags,
    author: row.author,
    updatedBy: row.updatedBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * H26: base de conhecimento interna (sem cliente: vale para toda a equipe).
 * Busca full-text em português sem acentos (tsvector mantido por trigger), ordenada por relevância.
 */
@Injectable()
export class KbService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(input: ListArticlesInput): Promise<ArticlesPage> {
    const query = input.search ? toPrefixQuery(input.search) : null;
    const conditions: Prisma.Sql[] = [];
    if (input.category) conditions.push(Prisma.sql`lower(category) = lower(${input.category})`);
    if (input.tag) conditions.push(Prisma.sql`${input.tag} = ANY(tags)`);
    if (query) {
      conditions.push(Prisma.sql`search @@ to_tsquery('portuguese', osiris_unaccent(${query}))`);
    }
    const where = conditions.length
      ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}`
      : Prisma.empty;
    const order = query
      ? Prisma.sql`ORDER BY ts_rank(search, to_tsquery('portuguese', osiris_unaccent(${query}))) DESC, updated_at DESC`
      : Prisma.sql`ORDER BY updated_at DESC`;
    const offset = (input.page - 1) * input.pageSize;

    const [ids, [count], categories] = await Promise.all([
      this.prisma.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM kb_articles ${where} ${order} LIMIT ${input.pageSize} OFFSET ${offset}`,
      this.prisma.$queryRaw<Array<{ total: bigint }>>`
        SELECT count(*) AS total FROM kb_articles ${where}`,
      this.prisma.kbArticle.groupBy({
        by: ['category'],
        _count: { _all: true },
        orderBy: { category: 'asc' },
      }),
    ]);
    const rows = await this.prisma.kbArticle.findMany({
      where: { id: { in: ids.map((r) => r.id) } },
      select,
    });
    const byId = new Map(rows.map((r) => [r.id, r]));
    return {
      items: ids
        .map((r) => byId.get(r.id))
        .filter((r): r is Row => !!r)
        .map((r) => ({
          id: r.id,
          title: r.title,
          category: r.category,
          tags: r.tags,
          excerpt: excerpt(r.contentMd),
          author: r.author,
          updatedAt: r.updatedAt.toISOString(),
        })),
      page: input.page,
      pageSize: input.pageSize,
      total: Number(count?.total ?? 0),
      categories: categories.map((c) => ({ name: c.category, count: c._count._all })),
    };
  }

  async get(id: string): Promise<ArticleView> {
    return toView(await this.find(id));
  }

  async create(user: AuthUser, input: CreateArticleInput, ip?: string): Promise<ArticleView> {
    const row = await this.prisma.kbArticle.create({
      data: { ...input, authorId: user.id, updatedById: user.id },
      select,
    });
    await this.audit.record({
      actorId: user.id,
      action: 'kb.created',
      entity: 'kb_article',
      entityId: row.id,
      summary: `Artigo "${row.title}" publicado`,
      ip,
    });
    return toView(row);
  }

  async update(
    user: AuthUser,
    id: string,
    input: UpdateArticleInput,
    ip?: string,
  ): Promise<ArticleView> {
    await this.find(id);
    const row = await this.prisma.kbArticle.update({
      where: { id },
      data: { ...input, updatedById: user.id },
      select,
    });
    await this.audit.record({
      actorId: user.id,
      action: 'kb.updated',
      entity: 'kb_article',
      entityId: id,
      summary: `Artigo "${row.title}" editado`,
      ip,
    });
    return toView(row);
  }

  async remove(user: AuthUser, id: string, ip?: string): Promise<void> {
    const row = await this.find(id);
    await this.prisma.kbArticle.delete({ where: { id } });
    await this.audit.record({
      actorId: user.id,
      action: 'kb.deleted',
      entity: 'kb_article',
      entityId: id,
      summary: `Artigo "${row.title}" excluído`,
      ip,
    });
  }

  private async find(id: string): Promise<Row> {
    const row = await this.prisma.kbArticle.findUnique({ where: { id }, select });
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: NOT_FOUND_MESSAGE });
    return row;
  }
}
