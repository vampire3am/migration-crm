import Parser from "rss-parser";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/crypto";

const parser = new Parser({ timeout: 10000 });

export async function syncNewsSources(agencyId: string) {
  const sources = await db.newsSource.findMany({ where: { agencyId, enabled: true } });
  let added = 0;
  const errors: { source: string; error: string }[] = [];

  for (const src of sources) {
    try {
      const feed = await parser.parseURL(src.url);
      for (const item of (feed.items || []).slice(0, 25)) {
        const title = (item.title || "").trim();
        const url = (item.link || "").trim();
        if (!title || !url) continue;
        const guidHash = sha256(item.guid || url);
        const summary = (item.contentSnippet || item.content || "").replace(/<[^>]+>/g, "").trim().slice(0, 500) || null;
        const publishedAt = item.isoDate ? new Date(item.isoDate) : item.pubDate ? new Date(item.pubDate) : null;
        const tags = (title + " " + (summary || ""))
          .match(/\b(189|190|491|482|186|494|500|485|820|801|600|OMARA|SkillSelect|TSMIT|English|IELTS|PTE)\b/gi) || [];

        const res = await db.newsArticle.upsert({
          where: { agencyId_guidHash: { agencyId, guidHash } },
          update: {},
          create: {
            agencyId,
            sourceId: src.id,
            guidHash,
            title,
            url,
            summary,
            category: src.category,
            publishedAt: publishedAt && !isNaN(publishedAt.getTime()) ? publishedAt : null,
            tags: [...new Set(tags.map((t) => t.toUpperCase()))],
          },
        });
        if (res.createdAt.getTime() > Date.now() - 5000) added++;
      }
      await db.newsSource.update({
        where: { id: src.id },
        data: { lastSyncAt: new Date(), lastSuccessAt: new Date(), lastError: null, failCount: 0 },
      });
    } catch (e) {
      const msg = (e as Error).message.slice(0, 250);
      errors.push({ source: src.name, error: msg });
      await db.newsSource.update({
        where: { id: src.id },
        data: { lastSyncAt: new Date(), lastError: msg, failCount: { increment: 1 } },
      });
    }
  }

  return { added, errors };
}
