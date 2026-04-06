import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const resolveUrl = (candidate: string, baseUrl: string) => {
  try {
    if (!candidate) return "";
    if (candidate.startsWith("data:")) return candidate;
    if (candidate.startsWith("//")) return `https:${candidate}`;
    if (candidate.startsWith("http://") || candidate.startsWith("https://")) {
      return candidate;
    }
    return new URL(candidate, baseUrl).toString();
  } catch {
    return "";
  }
};

const pickMetaContent = (html: string, patterns: RegExp[]): string => {
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) return match[1].trim();
  }
  return "";
};

const sanitizeText = (value: string, maxLen: number) =>
  value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);

const isTemuChallengeHtml = (html: string) =>
  /Security Verification|captcha|verify.*human|challenge.*required|id=["']imageSemantics["']|\bverifyDialog\b|Click on the corresponding images/i
    .test(html);

const isAliExpressChallengeHtml = (html: string) =>
  /Security Verification|captcha|verify.*human|challenge.*required|punish|_bx_verify|slider.*verify/i
    .test(html) ||
  (!/productTitle|product-title|product-info|ItemTitle|ogTitle/i.test(html) &&
    html.length < 50000);

const hasTemuProductSignals = (html: string) =>
  /"goodsName"|"goods_name"|"goodsTitle"|"goods_title"|"goods_gallery_url"|window\.__rawData__|window\.rawData|og:image|twitter:image|(?:https?:)?\\?\/\\?\/(?:img|aimg)\.kwcdn\.com/i
    .test(html);

const hasAliExpressProductSignals = (html: string) =>
  /productTitle|product-title|ItemTitle|"subject"|"title"|skuAttr|imageBigViewURL|og:title/i
    .test(html);

const cleanMarketplaceTitle = (value: string) =>
  value
    .replace(/\s*[|–-]\s*Buy\s+.*?on\s+Alibaba\.?com\s*$/i, "")
    .replace(/\s*[|–-]\s*Alibaba\.?com\s*$/i, "")
    .replace(/^Alibaba\.?com\s*[:|–-]\s*/i, "")
    .replace(/\s*[|–-]\s*Temu\s*.*$/i, "")
    .replace(/^Temu\s*[:|–-]\s*/i, "")
    .replace(/\s*[|–-]\s*(?:Buy\s+.*?on\s+)?AliExpress(?:\s+\d+)?\s*$/i, "")
    .replace(/^AliExpress\s*[:|–-]\s*/i, "")
    .replace(/\s*[|–-]\s*Free Shipping.*$/i, "")
    .replace(/\s*[|–-]\s*Amazon\.(?:com|co\.\w{2}|[a-z]{2,3}).*$/i, "")
    .replace(/^Amazon\.(?:com|co\.\w{2}|[a-z]{2,3})\s*[:|–-]\s*/i, "")
    .trim();

const isAliExpressItemIdTitle = (value: string) =>
  /^(?:item\s*)?\d{8,}$|^item\s+\d{8,}$/i.test(value.trim());

const isMarketplaceNoiseTitle = (value: string) => {
  const v = value.toLowerCase().trim();
  if (!v) return true;
  if (/^aliexpress\.?(?:com)?$/i.test(v)) return true;
  if (/^alibaba\.?(?:com)?$/i.test(v)) return true;
  if (/^temu$/i.test(v)) return true;
  if (/^amazon\.?(?:com)?$/i.test(v)) return true;
  if (/^recaptcha$/i.test(v)) return true;
  if (/^placeholder product$/i.test(v)) return true;
  if (isAliExpressItemIdTitle(v)) return true;
  if (v.length < 5) return true;
  return false;
};

const isMarketplaceNoiseText = (value: string) => {
  const v = value.toLowerCase();
  if (!v) return true;
  return /sign in|join free|ready to ship|trade assurance|verified supplier|contact supplier|chat now|protection plans?|seller rating|warranty|social|follow us|smarter shopping, better living|discover incredible deals and a vast selection|shop smart and save big on everything you need|discover an extensive selection of products from around the globe at competitive prices|seamless shopping experience for all your needs|i'?m shopping for\.{0,3}$|discover product [A-Z0-9]{5,}|a versatile item designed to enhance your daily life/
    .test(v);
};

const isAliExpressGenericDescription = (value: string) => {
  const v = sanitizeText(value || "", 400).toLowerCase();
  if (!v) return true;
  return /smarter shopping, better living|discover an extensive selection of products from around the globe at competitive prices|seamless shopping experience for all your needs|ali(express|baba)(\.com)?|i'?m shopping for/.test(v);
};

const decodeEscapedText = (value: string) =>
  sanitizeText(
    (value || "")
      .replace(/\\u0026/gi, "&")
      .replace(/\\u003c/gi, "<")
      .replace(/\\u003e/gi, ">")
      .replace(/\\\//g, "/")
      .replace(/\\n/g, " ")
      .replace(/\\t/g, " ")
      .replace(/\\r/g, " ")
      .replace(/\\"/g, '"'),
    400,
  );

const extractAliExpressSeoText = (
  rawHtml: string,
): { title: string; description: string } => {
  const result = { title: "", description: "" };
  const patterns = [
    /"seo":\s*\{[\s\S]{0,4000}?"title":\s*"([^"\\]*(?:\\.[^"\\]*)*)"[\s\S]{0,4000}?"description":\s*"([^"\\]*(?:\\.[^"\\]*)*)"/i,
    /"metaDataComponent":\s*\{[\s\S]{0,4000}?"title":\s*"([^"\\]*(?:\\.[^"\\]*)*)"[\s\S]{0,4000}?"description":\s*"([^"\\]*(?:\\.[^"\\]*)*)"/i,
    /"pageTitle":\s*"([^"\\]*(?:\\.[^"\\]*)*)"[\s\S]{0,2000}?"pageDescription":\s*"([^"\\]*(?:\\.[^"\\]*)*)"/i,
  ];

  for (const pattern of patterns) {
    const match = rawHtml.match(pattern);
    if (!match) continue;

    const title = cleanMarketplaceTitle(decodeEscapedText(match[1] || ""));
    const description = decodeEscapedText(match[2] || "");

    if (title && !isMarketplaceNoiseTitle(title) && !isMarketplaceNoiseText(title)) {
      result.title = title;
    }
    if (description && !isAliExpressGenericDescription(description)) {
      result.description = description;
    }
    if (result.title || result.description) return result;
  }

  return result;
};

const extractAliExpressTitleFromSummImagePath = (rawHtml: string): string => {
  const match = rawHtml.match(
    /summImagePathList"\s*:\s*\["[^"\n]+\/([^"/]+?)\.jpg_\d+x\d+\.jpg/i,
  );
  if (!match?.[1]) return "";

  try {
    return sanitizeText(
      decodeURIComponent(match[1]).replace(/[-_]+/g, " "),
      120,
    );
  } catch {
    return sanitizeText(match[1].replace(/[-_]+/g, " "), 120);
  }
};

const extractAliExpressAlternateItemUrl = (rawHtml: string): string => {
  const match = rawHtml.match(/href=["'](https?:\/\/(?:www\.)?aliexpress\.(?:us|com)\/item\/\d+\.html(?:\?[^"'#]*)?(?:#search-key)?)['"]/i);
  if (!match?.[1]) return "";

  try {
    const parsed = new URL(match[1].replace(/&amp;/g, "&"));
    const itemMatch = parsed.pathname.match(/\/item\/(\d+)\.html/i);
    if (!itemMatch?.[1]) return "";
    return `https://www.aliexpress.com/item/${itemMatch[1]}.html`;
  } catch {
    return "";
  }
};

const pickBestProductTitle = (candidates: string[]): string => {
  let best = "";
  let bestScore = Number.NEGATIVE_INFINITY;

  for (const rawCandidate of candidates) {
    const candidate = cleanMarketplaceTitle(
      sanitizeText(rawCandidate || "", 120),
    );
    if (
      !candidate || isMarketplaceNoiseTitle(candidate) ||
      isMarketplaceNoiseText(candidate)
    ) continue;

    let score = 0;
    if (!isAliExpressItemIdTitle(candidate)) score += 6;
    if (candidate.split(/\s+/).length >= 4) score += 2;
    if (candidate.length >= 24) score += 2;
    if (/[A-Za-zÀ-ÿ\u0600-\u06FF]/.test(candidate)) score += 1;
    if (/\d+\s*V/i.test(candidate)) score += 1;
    if (/item\s+\d{8,}/i.test(candidate)) score -= 8;

    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }

  return best;
};

const buildAliExpressDescriptionFromTitle = (title: string): string => {
  const cleanedTitle = cleanMarketplaceTitle(title);
  if (!cleanedTitle || isMarketplaceNoiseTitle(cleanedTitle)) return "";

  const details: string[] = [];
  const voltageMatches = Array.from(
    new Set(cleanedTitle.match(/\b\d+\s*V\b/gi) || []),
  )
    .map((value) => value.replace(/\s+/g, ""));

  if (/hogedruk|high[-\s]?pressure/i.test(cleanedTitle)) {
    details.push("high-pressure cleaning");
  }
  if (/draadloos|wireless|cordless/i.test(cleanedTitle)) {
    details.push("cordless use");
  }
  if (/lithium/i.test(cleanedTitle)) details.push("a lithium-battery setup");
  if (voltageMatches.length > 0) {
    details.push(`support for ${voltageMatches.join(", ")}`);
  }
  if (/wash|washer|wasstraat|reinig|clean/i.test(cleanedTitle)) {
    details.push("washing and outdoor cleaning tasks");
  }

  if (details.length === 0) return cleanedTitle;

  return sanitizeText(
    `${cleanedTitle}. Designed for ${details.join(", ")}.`,
    280,
  );
};

const extractJsonLdProductText = (
  rawHtml: string,
): { name: string; description: string } => {
  const scripts = rawHtml.match(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi,
  ) || [];
  const result = { name: "", description: "" };

  const flattenNodes = (node: any): any[] => {
    if (!node) return [];
    if (Array.isArray(node)) return node.flatMap(flattenNodes);
    if (typeof node !== "object") return [];
    const graph = Array.isArray(node["@graph"]) ? node["@graph"] : [];
    const mainEntity = node.mainEntity ? flattenNodes(node.mainEntity) : [];
    return [node, ...graph.flatMap(flattenNodes), ...mainEntity];
  };

  for (const script of scripts) {
    const jsonText = script.replace(/^[\s\S]*?>/i, "").replace(
      /<\/script>\s*$/i,
      "",
    ).trim();
    try {
      const parsed = JSON.parse(jsonText);
      const nodes = flattenNodes(parsed);
      for (const node of nodes) {
        const nodeTypeRaw = node?.["@type"];
        const nodeType = Array.isArray(nodeTypeRaw)
          ? nodeTypeRaw.join(" ")
          : String(nodeTypeRaw || "");
        if (!/product/i.test(nodeType)) continue;

        if (!result.name && typeof node?.name === "string") {
          result.name = sanitizeText(node.name, 120);
        }
        if (!result.description && typeof node?.description === "string") {
          result.description = sanitizeText(node.description, 400);
        }
        if (result.name && result.description) return result;
      }
    } catch {
      // ignore malformed JSON-LD
    }
  }

  return result;
};

const extractNearH1Description = (rawHtml: string): string => {
  const h1Match = rawHtml.match(/<h1[^>]*>[\s\S]{1,600}?<\/h1>/i)?.[0] || "";
  const h1Index = h1Match ? rawHtml.indexOf(h1Match) : -1;
  if (h1Index < 0) return "";

  const section = rawHtml.slice(
    Math.max(0, h1Index - 10_000),
    Math.min(rawHtml.length, h1Index + 35_000),
  );

  const pTags = section.match(/<p[^>]*>[\s\S]{20,900}?<\/p>/gi) || [];
  for (const p of pTags) {
    const text = sanitizeText(p, 320);
    if (text.length < 40) continue;
    if (isMarketplaceNoiseText(text)) continue;
    return text;
  }

  const jsonLikePatterns = [
    /"description"\s*:\s*"([^"\\]*(?:\\.[^"\\]*){30,500})"/gi,
    /"productDescription"\s*:\s*"([^"\\]*(?:\\.[^"\\]*){30,500})"/gi,
    /"shortDescription"\s*:\s*"([^"\\]*(?:\\.[^"\\]*){30,500})"/gi,
    /"seoDescription"\s*:\s*"([^"\\]*(?:\\.[^"\\]*){30,500})"/gi,
  ];

  for (const pattern of jsonLikePatterns) {
    for (const match of section.matchAll(pattern)) {
      const decoded = sanitizeText(
        match[1]
          .replace(/\\u0026/g, "&")
          .replace(/\\u003c/gi, "<")
          .replace(/\\u003e/gi, ">")
          .replace(/\\\//g, "/")
          .replace(/\\"/g, '"'),
        320,
      );
      if (decoded.length < 40) continue;
      if (isMarketplaceNoiseText(decoded)) continue;
      return decoded;
    }
  }

  return "";
};

const extractMarketplaceMarkdownDescription = (
  markdown: string,
  title: string,
): string => {
  if (!markdown) return "";

  const lines = markdown
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const attrStart = lines.findIndex((line) => /^##\s+Attributes/i.test(line));
  if (attrStart >= 0) {
    const attrs: string[] = [];
    for (let i = attrStart + 1; i < lines.length; i++) {
      const line = lines[i];
      if (/^##\s+/.test(line)) break;
      if (line.startsWith("![") || line.startsWith("[")) continue;
      if (/^previous slide|next slide$/i.test(line)) continue;

      const formatted = sanitizeText(
        line
          .replace(/([a-z])([A-Z])/g, "$1 $2")
          .replace(/:+/g, ": "),
        80,
      );
      if (formatted.length < 4) continue;
      if (isMarketplaceNoiseText(formatted)) continue;
      attrs.push(formatted);
      if (attrs.length >= 3) break;
    }

    if (attrs.length > 0) {
      const summary = `${title}. Key details: ${attrs.join(", ")}.`;
      return sanitizeText(summary, 320);
    }
  }

  return "";
};

const toBase64 = (bytes: Uint8Array): string => {
  const CHARS =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let b64 = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i], b1 = bytes[i + 1] ?? 0, b2 = bytes[i + 2] ?? 0;
    b64 += CHARS[b0 >> 2];
    b64 += CHARS[((b0 & 3) << 4) | (b1 >> 4)];
    b64 += i + 1 < bytes.length ? CHARS[((b1 & 15) << 2) | (b2 >> 6)] : "=";
    b64 += i + 2 < bytes.length ? CHARS[b2 & 63] : "=";
  }
  return b64;
};

/** Try to download an image and return base64 + size. Returns null on failure. */
async function downloadImage(
  imgUrl: string,
  referer: string,
): Promise<{ base64: string; size: number; mime: string } | null> {
  try {
    const imgRes = await fetch(imgUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept":
          "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
        "Referer": referer,
      },
    });
    if (!imgRes.ok) return null;
    const contentType = imgRes.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) return null;
    const arrayBuf = await imgRes.arrayBuffer();
    const bytes = new Uint8Array(arrayBuf);
    if (bytes.length < 2000) return null; // skip tiny placeholders/icons (< 2KB)
    if (bytes.length > 4 * 1024 * 1024) return null; // skip > 4MB
    const mime = contentType.split(";")[0].trim();
    const base64 = `data:${mime};base64,${toBase64(bytes)}`;
    return { base64, size: bytes.length, mime };
  } catch {
    return null;
  }
}

/** Check if a URL looks like a banner/header image based on dimension hints in the URL */
function looksLikeBanner(url: string): boolean {
  // Amazon UI/site assets — never product images
  if (/amazon|media-amazon/i.test(url)) {
    if (
      /\/omaha\/|flyout|yoda|sprite|navbar|loading|prime[\-_]|gift[\-_]card|topnav|bottomnav|checkout|cart[\-_]|navlogo|button/i
        .test(url)
    ) return true;
    // Don't apply generic dimension checks to Amazon product images
    return false;
  }

  const dimMatch = url.match(/(?:tps-|[-_])(\d+)[-x](\d+)/i);
  if (dimMatch) {
    const w = parseInt(dimMatch[1]);
    const h = parseInt(dimMatch[2]);
    if (w > 0 && h > 0) {
      const ratio = w / h;
      if (ratio > 1.5 || ratio < 0.55) return true;
      if (w >= 1200 && h >= 700) return true;
      if (w < 60 || h < 60) return true;
    }
  }

  if (/imgextra\/.*-0-tps-\d+-\d+/i.test(url)) return true;

  return false;
}

type ImageCandidateBuckets = {
  nearH1: string[];
  productContext: string[];
  metaPriority: string[];
  fallback: string[];
};

/** Extract Alibaba/AliExpress/Temu product gallery images specifically */
function extractMarketplaceGalleryImages(
  rawHtml: string,
  pageUrl: string,
): string[] {
  const isAlibaba = /alibaba\.com|aliexpress\.com|1688\.com/i.test(pageUrl);
  const isTemu = /temu\.com/i.test(pageUrl);
  if (!isAlibaba && !isTemu) return [];

  const candidates: string[] = [];
  const seen = new Set<string>();
  const add = (u: string) => {
    const resolved = resolveUrl(u, pageUrl);
    if (!resolved || seen.has(resolved)) return;
    if (looksLikeBanner(resolved)) return;
    if (
      /favicon|sprite|icon|pixel|spacer|blank|tracking|logo|brand|seller|warranty|placeholder|avatar|badge|flag|facebook|whatsapp|header|footer|hero|promo/i
        .test(resolved)
    ) return;
    seen.add(resolved);
    candidates.push(resolved);
  };

  const collectKfFromHtml = (htmlChunk: string) => {
    // Alibaba CDN images (s.alicdn.com/@sc*/kf/...)
    const kfImages = htmlChunk.match(
      /["'](https?:\/\/s\.alicdn\.com\/@sc\d*\/kf\/[^"'\s]+\.(?:jpg|jpeg|png|webp)[^"'\s]*)["']/gi,
    ) || [];
    for (const match of kfImages) {
      const url = match.replace(/^["']|["']$/g, "").replace(/&amp;/g, "&");
      const upgraded = url.replace(/_\d+x\d+(\.\w+)/, "_960x960$1");
      add(upgraded !== url ? upgraded : url);
    }
  };

  const collectTemuImages = (htmlChunk: string) => {
    const normalizeTemuUrl = (value: string) =>
      value
        .replace(/\\u002F/g, "/")
        .replace(/\\\//g, "/")
        .replace(/^"|"$/g, "")
        .replace(/^'|'$/g, "")
        .replace(/&amp;/g, "&");

    const isLikelyTemuProductImage = (value: string) => {
      const normalized = normalizeTemuUrl(value);
      return /(?:https?:)?\/\/(?:img|aimg)\.kwcdn\.com/i.test(normalized) &&
        !/upload_aimg(?:_b)?\/web\/|tree-selector|logo|icon|sprite|placeholder|banner|avatar|favicon|flag|\/web\/pc\/|\/dawn\//i
          .test(normalized);
    };

    // Temu CDN images (allow avif, extensionless and escaped URLs)
    const temuImageRegexes = [
      /["']((?:https?:)?\/\/(?:img|aimg)\.kwcdn\.com\/[^"'\s<>]+)["']/gi,
      /((?:https?:\\\/\\\/|https?:\/\/|\\\/\\\/|\/\/)?(?:img|aimg)\.kwcdn\.com[^"'\s<>\\]+)/gi,
    ];

    for (const pattern of temuImageRegexes) {
      for (const match of htmlChunk.matchAll(pattern)) {
        const raw = match[1] || match[0] || "";
        const url = normalizeTemuUrl(raw);
        if (!url || !isLikelyTemuProductImage(url)) continue;

        // Upgrade to high-res: remove common thumbnail hints
        const upgraded = url
          .replace(/[._]\d+x\d+(?=\.|\?|$)/g, "")
          .replace(/\.thumb(?=\.|\?|$)/g, "")
          .replace(/([?&])imageView2\/2\/w\/\d+(?=&|$)/g, "$1")
          .replace(/\?&/, "?")
          .replace(/[?&]$/, "");

        add(upgraded || url);
      }
    }
  };

  // Prioritize images from the product area around H1
  const h1Tag = rawHtml.match(/<h1[^>]*>[\s\S]{1,500}?<\/h1>/i)?.[0] || "";
  const h1Index = h1Tag ? rawHtml.indexOf(h1Tag) : -1;
  if (h1Index >= 0) {
    const sectionStart = Math.max(0, h1Index - 30_000);
    const sectionEnd = Math.min(rawHtml.length, h1Index + 40_000);
    const section = rawHtml.slice(sectionStart, sectionEnd);
    if (isAlibaba) collectKfFromHtml(section);
    if (isTemu) collectTemuImages(section);
  }

  // Fallback to full-page scan only if focused scan found nothing
  if (candidates.length === 0) {
    if (isAlibaba) collectKfFromHtml(rawHtml);
    if (isTemu) collectTemuImages(rawHtml);
  }

  return candidates;
}

/** Extract Amazon product gallery images specifically */
function extractAmazonGalleryImages(
  rawHtml: string,
  pageUrl: string,
): string[] {
  if (!/amazon\.|media-amazon\.com/i.test(pageUrl)) return [];

  const candidates: string[] = [];
  const seen = new Set<string>();
  const add = (u: string) => {
    const resolved = resolveUrl(u, pageUrl);
    if (!resolved || seen.has(resolved)) return;
    if (looksLikeBanner(resolved)) return;
    if (
      /favicon|sprite|icon|pixel|spacer|blank|tracking|logo|brand|seller|warranty|placeholder|avatar|badge|flag|facebook|whatsapp|header|footer|hero|promo/i
        .test(resolved)
    ) return;
    seen.add(resolved);
    candidates.push(resolved);
  };

  const upgradeAmazonUrl = (url: string): string =>
    url.replace(/\._[A-Z][A-Z0-9_,]+_\./, ".");

  // 1) colorImages JSON in scripts
  const colorImagesMatch = rawHtml.match(
    /'colorImages'\s*:\s*\{[^}]*'initial'\s*:\s*(\[[\s\S]*?\])\s*\}/,
  );
  if (colorImagesMatch) {
    try {
      const images = JSON.parse(colorImagesMatch[1].replace(/'/g, '"'));
      for (const img of images) {
        const hiRes = img.hiRes || img.large || img.main?.url;
        if (typeof hiRes === "string") add(hiRes);
      }
    } catch { /* ignore */ }
  }

  // 2) data-old-hires attributes
  const landingImgs = rawHtml.match(/data-old-hires=["']([^"']+)["']/gi) || [];
  for (const match of landingImgs) {
    const url = match.match(/=["']([^"']+)["']/)?.[1];
    if (url) add(upgradeAmazonUrl(url));
  }

  // 3) m.media-amazon.com product images near the H1
  const h1Tag = rawHtml.match(/<h1[^>]*>[\s\S]{1,500}?<\/h1>/i)?.[0] || "";
  const h1Index = h1Tag ? rawHtml.indexOf(h1Tag) : -1;
  if (h1Index >= 0) {
    const section = rawHtml.slice(
      Math.max(0, h1Index - 30_000),
      Math.min(rawHtml.length, h1Index + 15_000),
    );
    const amazonImgPattern =
      /["'](https?:\/\/m\.media-amazon\.com\/images\/I\/[^"'\s]+\.(?:jpg|jpeg|png|webp)[^"'\s]*)["']/gi;
    for (const match of section.matchAll(amazonImgPattern)) {
      const url = match[1].replace(/&amp;/g, "&");
      add(upgradeAmazonUrl(url));
    }
  }

  // 4) Full-page scan fallback
  if (candidates.length === 0) {
    const amazonImgPattern =
      /["'](https?:\/\/m\.media-amazon\.com\/images\/I\/[^"'\s]+\.(?:jpg|jpeg|png|webp)[^"'\s]*)["']/gi;
    for (const match of rawHtml.matchAll(amazonImgPattern)) {
      const url = match[1].replace(/&amp;/g, "&");
      add(upgradeAmazonUrl(url));
      if (candidates.length >= 10) break;
    }
  }

  return candidates;
}

/** Extract image candidates specifically from the main product section around the H1 */
function extractMainSectionImages(rawHtml: string, pageUrl: string): string[] {
  const galleryCandidates: string[] = []; // images inside gallery/slider/carousel containers
  const imgTagCandidates: string[] = [];
  const urlStringCandidates: string[] = [];
  const seen = new Set<string>();
  const addTo = (list: string[], u: string) => {
    const resolved = resolveUrl(u, pageUrl);
    if (!resolved || seen.has(resolved)) return;
    if (looksLikeBanner(resolved)) return;
    if (
      /favicon|sprite|icon|svg|pixel|spacer|blank|tracking|logo|brand|warranty|seller|placeholder|avatar|badge|banner|flag|facebook|whatsapp|header|footer|hero|promo|payment|category/i
        .test(resolved)
    ) return;
    seen.add(resolved);
    list.push(resolved);
  };

  const h1Tag = rawHtml.match(/<h1[^>]*>[\s\S]{1,500}?<\/h1>/i)?.[0] || "";
  const h1Index = h1Tag ? rawHtml.indexOf(h1Tag) : -1;
  if (h1Index < 0) return [];

  // Keep a focused window around product title
  const preStart = Math.max(0, h1Index - 20_000);
  const preSection = rawHtml.slice(
    preStart,
    Math.min(rawHtml.length, h1Index + 2_000),
  );
  const postSection = rawHtml.slice(
    h1Index,
    Math.min(rawHtml.length, h1Index + 20_000),
  );

  // First pass: find images inside gallery/slider/carousel containers
  const collectGalleryImages = (html: string) => {
    // Match gallery container blocks (swiper, slider, carousel, gallery, lightbox)
    const galleryBlocks = html.match(
      /<(?:div|section|ul)[^>]*class=["'][^"']*(?:swiper-wrapper|gallery|slider|carousel|product-image|lightbox|image-viewer|magnifier)[^"']*["'][^>]*>[\s\S]*?<\/(?:div|section|ul)>/gi,
    ) || [];
    for (const block of galleryBlocks) {
      const imgTags = block.match(/<img[^>]+>/gi) || [];
      for (const tag of imgTags) {
        if (
          /warranty|seller|flag|avatar|icon|social|facebook|whatsapp|payment|badge|logo|brand|header|footer|hero|promo/i
            .test(tag)
        ) continue;
        const dataSrc = tag.match(/data-src=["']([^"']+)["']/i)?.[1];
        const src = tag.match(/\ssrc=["']([^"']+)["']/i)?.[1];
        if (dataSrc) addTo(galleryCandidates, dataSrc);
        if (src && !src.startsWith("data:")) addTo(galleryCandidates, src);
      }
    }
    // Also match individual slide items with images
    const slideImgs = html.match(
      /<(?:div|li)[^>]*class=["'][^"']*(?:swiper-slide|slide|gallery-item|product-thumb)[^"']*["'][^>]*>[\s\S]*?<img[^>]+>[\s\S]*?<\/(?:div|li)>/gi,
    ) || [];
    for (const slideBlock of slideImgs) {
      const imgTags = slideBlock.match(/<img[^>]+>/gi) || [];
      for (const tag of imgTags) {
        if (
          /warranty|seller|flag|avatar|icon|social|facebook|whatsapp|payment|badge|logo|brand|header|footer|hero|promo/i
            .test(tag)
        ) continue;
        const dataSrc = tag.match(/data-src=["']([^"']+)["']/i)?.[1];
        const src = tag.match(/\ssrc=["']([^"']+)["']/i)?.[1];
        if (dataSrc) addTo(galleryCandidates, dataSrc);
        if (src && !src.startsWith("data:")) addTo(galleryCandidates, src);
      }
    }
  };

  const collectFromTags = (html: string) => {
    const imgTags = html.match(/<img[^>]+>/gi) || [];
    for (const tag of imgTags) {
      // Keep filtering strict for known non-product assets
      if (
        /warranty|seller|flag|avatar|icon|social|facebook|whatsapp|payment|badge|logo|brand|header|footer|hero|promo/i
          .test(tag)
      ) continue;

      // Boost priority for images inside gallery/slider containers
      const dataSrc = tag.match(/data-src=["']([^"']+)["']/i)?.[1];
      const src = tag.match(/\ssrc=["']([^"']+)["']/i)?.[1];
      const srcset = tag.match(/srcset=["']([^"']+)["']/i)?.[1];

      if (dataSrc) addTo(imgTagCandidates, dataSrc);
      if (src && !src.startsWith("data:")) addTo(imgTagCandidates, src);
      if (srcset) {
        const parts = srcset.split(",").map((s) => s.trim().split(/\s+/));
        parts.sort((a, b) => parseInt(b[1] || "0") - parseInt(a[1] || "0"));
        for (const [u] of parts) if (u) addTo(imgTagCandidates, u);
      }
    }
  };

  const collectFromUrlStrings = (html: string) => {
    const urlRegex =
      /https?:\/\/[^"'\s>]+\.(?:png|jpe?g|webp)(?:\?[^"'\s>]*)?/gi;
    for (const match of html.matchAll(urlRegex)) {
      addTo(urlStringCandidates, match[0]);
    }
  };

  collectGalleryImages(preSection);
  collectGalleryImages(postSection);
  collectFromTags(preSection);
  collectFromTags(postSection);
  collectFromUrlStrings(preSection);
  collectFromUrlStrings(postSection);

  // Priority: gallery images first, then other <img> tags, then bare URL strings
  return [...galleryCandidates, ...imgTagCandidates, ...urlStringCandidates];
}

/** Extract ALL candidate product image URLs grouped by priority */
function extractImageCandidates(
  rawHtml: string,
  pageUrl: string,
): ImageCandidateBuckets {
  const mainSectionImages: string[] = extractMainSectionImages(
    rawHtml,
    pageUrl,
  );
  const marketplaceGallery: string[] = extractMarketplaceGalleryImages(
    rawHtml,
    pageUrl,
  );
  const amazonGallery: string[] = extractAmazonGalleryImages(rawHtml, pageUrl);
  const productImages: string[] = [];
  const metaImages: string[] = [];
  const otherImages: string[] = [];
  const seen = new Set<string>([
    ...mainSectionImages,
    ...marketplaceGallery,
    ...amazonGallery,
  ]);

  const addTo = (list: string[], u: string) => {
    const resolved = resolveUrl(u, pageUrl);
    if (!resolved || seen.has(resolved)) return;
    if (looksLikeBanner(resolved)) return;
    if (
      /favicon|sprite|icon|svg|pixel|spacer|blank|tracking|logo|brand|warranty|seller|placeholder|avatar|badge|banner|flag|facebook|whatsapp|header|footer|hero|promo|flyout|yoda|omaha|navbar|topnav|bottomnav|checkout|cart[\-_]|navlogo|button|gift[\-_]card|prime[\-_]/i
        .test(resolved)
    ) return;
    // Skip Amazon non-product images (site UI assets served from images-na)
    if (
      /images-na\.ssl-images-amazon\.com\/images\/(?:G|S)\//i.test(resolved)
    ) return;
    seen.add(resolved);
    list.push(resolved);
  };

  // 1) Product-focused metadata first
  const metaPatterns = [
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["'][^>]*>/gi,
    /<meta[^>]+name=["']og:image["'][^>]+content=["']([^"']+)["'][^>]*>/gi,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["'][^>]*>/gi,
    /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["'][^>]*>/gi,
    /<meta[^>]+property=["']twitter:image["'][^>]+content=["']([^"']+)["'][^>]*>/gi,
  ];
  for (const pattern of metaPatterns) {
    for (const match of rawHtml.matchAll(pattern)) {
      if (match[1]) addTo(metaImages, match[1]);
    }
  }

  // 2) JSON-LD Product schema images
  const scripts = rawHtml.match(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi,
  ) || [];
  for (const s of scripts) {
    const jsonText = s.replace(/^[\s\S]*?>/i, "").replace(/<\/script>\s*$/i, "")
      .trim();
    try {
      const parsed = JSON.parse(jsonText);
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        const isProduct = item?.["@type"] === "Product" ||
          item?.["@type"]?.includes?.("Product");
        const targetList = isProduct ? productImages : metaImages;
        const images = item?.image;
        if (Array.isArray(images)) {
          for (const img of images) {
            if (typeof img === "string") addTo(targetList, img);
            else if (img?.url) addTo(targetList, img.url);
          }
        } else if (typeof images === "string") {
          addTo(targetList, images);
        } else if (images?.url) {
          addTo(targetList, images.url);
        }
        if (isProduct && item?.thumbnailUrl) {
          addTo(targetList, item.thumbnailUrl);
        }
      }
    } catch {
      // ignore malformed JSON-LD
    }
  }

  // 3) Generic <img> extraction with product context only
  const imgTags = rawHtml.match(/<img[^>]+>/gi) || [];
  for (const tag of imgTags) {
    if (
      /warranty|seller|flag|avatar|icon|social|facebook|whatsapp|payment|badge|logo|brand|header|footer|hero|promo/i
        .test(tag)
    ) continue;
    const isProductContext =
      /product|gallery|main-image|detail|zoom|carousel|slider|thumb|thumbnail|sku|image-viewer|magnifier/i
        .test(tag);
    if (!isProductContext) continue;

    const dataSrc = tag.match(/data-src=["']([^"']+)["']/i)?.[1];
    const src = tag.match(/\ssrc=["']([^"']+)["']/i)?.[1];
    const srcset = tag.match(/srcset=["']([^"']+)["']/i)?.[1];

    if (dataSrc) addTo(productImages, dataSrc);
    if (src && !src.startsWith("data:")) addTo(productImages, src);
    if (srcset) {
      const parts = srcset.split(",").map((s) => s.trim().split(/\s+/));
      parts.sort((a, b) => parseInt(b[1] || "0") - parseInt(a[1] || "0"));
      for (const [u] of parts) if (u) addTo(productImages, u);
    }
  }

  // 4) Optional broad fallback (kept as last resort)
  const urlRegex =
    /https?:\/\/[^"'\s>]+\.(?:png|jpe?g|webp|avif)(?:\?[^"'\s>]*)?/gi;
  for (const match of rawHtml.matchAll(urlRegex)) {
    addTo(otherImages, match[0]);
  }

  // Temu often stores image URLs without extensions in escaped JSON blobs
  const temuLooseRegex =
    /(?:https?:\\\/\\\/|https?:\/\/|\\\/\\\/|\/\/)?(?:img|aimg)\.kwcdn\.com[^"'\s<>\\]+/gi;
  for (const match of rawHtml.matchAll(temuLooseRegex)) {
    const candidate = (match[0] || "").replace(/\\u002F/g, "/").replace(
      /\\\//g,
      "/",
    );
    addTo(otherImages, candidate);
  }

  return {
    nearH1: [...amazonGallery, ...mainSectionImages],
    productContext: [...marketplaceGallery, ...productImages],
    metaPriority: metaImages,
    fallback: otherImages,
  };
}

/** Try to upgrade an image URL to a higher resolution version */
function tryUpgradeUrl(url: string): string[] {
  const upgrades: string[] = [];

  // Alibaba/AliExpress: remove size suffixes like _220x220.jpg → .jpg or use _960x960
  if (/alicdn\.com/i.test(url)) {
    const upgraded = url.replace(/_\d+x\d+(\.\w+)/, "_960x960$1");
    if (upgraded !== url) upgrades.push(upgraded);
    const original = url.replace(/_\d+x\d+(\.\w+)/, "$1");
    if (original !== url) upgrades.push(original);
  }

  // Amazon: remove ALL size/format suffixes like ._AC_UL116_SR116,116_. or ._AC_SL1500_.
  if (/amazon|media-amazon/i.test(url)) {
    const upgraded = url.replace(/\._[A-Z][A-Z0-9_,]+_\./, ".");
    if (upgraded !== url) upgrades.push(upgraded);
  }

  // General: try removing common resize params
  try {
    const u = new URL(url);
    const sizeParams = [
      "w",
      "h",
      "width",
      "height",
      "size",
      "resize",
      "fit",
      "quality",
    ];
    let changed = false;
    for (const p of sizeParams) {
      if (u.searchParams.has(p)) {
        u.searchParams.delete(p);
        changed = true;
      }
    }
    if (changed) upgrades.push(u.toString());
  } catch { /* ignore */ }

  return upgrades;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const body = await req.json();
    let url = (body?.url || "").trim();
    const projectId = body?.projectId;
    if (!url) throw new Error("URL is required");

    // Normalize Temu tracking links to a stable canonical goods URL
    if (/temu\.com/i.test(url)) {
      try {
        const parsed = new URL(url);
        const goodsId = parsed.searchParams.get("goods_id");
        if (goodsId) {
          url = `https://www.temu.com/goods.html?goods_id=${goodsId}`;
          console.log("Normalized Temu URL to canonical goods URL:", url);
        }
      } catch {
        // keep original url
      }
    }

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    let serviceClient: any = null;
    if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
      const { createClient } = await import("npm:@supabase/supabase-js@2");
      serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    }

    let rawHtml = "";
    let rawMarkdown = "";
    let extractedTitle = "";
    let extractedDescription = "";
    let aliExpressMetadataHtml = "";
    let firecrawlMetadataTitle = "";
    let firecrawlMetadataDescription = "";

    const fetchDirectHtml = async () => {
      const pageRes = await fetch(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml",
          "Accept-Language": "en-US,en;q=0.9",
        },
      });
      if (!pageRes.ok) {
        throw new Error(`Page returned HTTP ${pageRes.status}`);
      }

      const html = await pageRes.text();
      if (html.length < 200) {
        throw new Error("Page returned very little content");
      }

      return html;
    };

    // Detect sites that need Firecrawl (block bots or are JS-heavy)
    const isAliExpressSite = /aliexpress\.com/i.test(url);
    const isJsHeavySite = /alibaba\.com|aliexpress\.com|1688\.com/i.test(url);
    const isTemuSite = /temu\.com/i.test(url);
    const isAmazonSite = /amazon\.\w|amzn\./i.test(url);
    const needsFirecrawl = isJsHeavySite || isAmazonSite; // Amazon blocks direct server-side fetch
    const FIRECRAWL_API_KEY = Deno.env.get("FIRECRAWL_API_KEY");

    // ── Step 1: Fetch the page HTML ──
    let usedFirecrawl = false;

    const tryAliExpressFirecrawlRecovery = async (
      reason: string,
    ): Promise<boolean> => {
      if (!isAliExpressSite || !FIRECRAWL_API_KEY) return false;
      try {
        console.log(
          `Retrying AliExpress with Firecrawl (${reason}), longer wait...`,
        );
        const fcRes = await fetch("https://api.firecrawl.dev/v1/scrape", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${FIRECRAWL_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            url,
            formats: ["html", "markdown"],
            onlyMainContent: false,
            waitFor: 15000,
          }),
        });
        if (!fcRes.ok) {
          console.warn("AliExpress Firecrawl recovery failed:", fcRes.status);
          return false;
        }
        const fcData = await fcRes.json();
        const fcHtml = fcData?.data?.html || fcData?.html || "";
        const fcMarkdown = fcData?.data?.markdown || fcData?.markdown || "";
        firecrawlMetadataTitle = sanitizeText(
          fcData?.data?.metadata?.title || fcData?.metadata?.title || "",
          120,
        );
        firecrawlMetadataDescription = sanitizeText(
          fcData?.data?.metadata?.description || fcData?.metadata?.description || "",
          320,
        );
        if (fcHtml.length <= 500) return false;

        rawHtml = fcHtml;
        rawMarkdown = fcMarkdown;
        usedFirecrawl = true;

        if (projectId && serviceClient) {
          serviceClient.from("generation_costs").insert({
            project_id: projectId,
            call_type: "scrape",
            model: "firecrawl/scrape",
            block_index: null,
            input_tokens: 0,
            output_tokens: 0,
            raw_usage: {
              note: `AliExpress Firecrawl recovery: ${reason}`,
              url,
            },
            cost_usd: 0.0063,
          }).then(({ error }: any) => {
            if (error) console.error("Scrape cost log error:", error);
          });
        }

        console.log(
          `AliExpress Firecrawl recovery returned ${rawHtml.length} chars of HTML`,
        );
        return hasAliExpressProductSignals(rawHtml);
      } catch (e) {
        console.warn("AliExpress Firecrawl recovery error:", e);
        return false;
      }
    };

    const tryTemuFirecrawlRecovery = async (
      reason: string,
    ): Promise<boolean> => {
      if (!isTemuSite || usedFirecrawl || !FIRECRAWL_API_KEY) return false;

      try {
        console.log(`Retrying Temu with Firecrawl (${reason})...`);
        const fcRes = await fetch("https://api.firecrawl.dev/v1/scrape", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${FIRECRAWL_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            url,
            formats: ["html", "markdown"],
            onlyMainContent: false,
            waitFor: 12000,
          }),
        });

        if (!fcRes.ok) {
          console.warn(
            "Temu Firecrawl recovery failed:",
            fcRes.status,
            await fcRes.text().catch(() => ""),
          );
          return false;
        }

        const fcData = await fcRes.json();
        const fcHtml = fcData?.data?.html || fcData?.html || "";
        const fcMarkdown = fcData?.data?.markdown || fcData?.markdown || "";

        if (fcHtml.length <= 500) {
          console.warn("Temu Firecrawl recovery returned insufficient HTML");
          return false;
        }

        rawHtml = fcHtml;
        rawMarkdown = fcMarkdown;
        usedFirecrawl = true;

        if (projectId && serviceClient) {
          serviceClient.from("generation_costs").insert({
            project_id: projectId,
            call_type: "scrape",
            model: "firecrawl/scrape",
            block_index: null,
            input_tokens: 0,
            output_tokens: 0,
            raw_usage: { note: `Temu Firecrawl recovery: ${reason}`, url },
            cost_usd: 0.0063,
          }).then(({ error }: any) => {
            if (error) console.error("Scrape cost log error:", error);
          });
        }

        console.log(
          `Temu Firecrawl recovery returned ${rawHtml.length} chars of HTML`,
        );
        return !isTemuChallengeHtml(rawHtml);
      } catch (e) {
        console.warn("Temu Firecrawl recovery threw an error:", e);
        return false;
      }
    };

    const tryTemuCrawlerUaRecovery = async (): Promise<boolean> => {
      if (!isTemuSite || usedFirecrawl) return false;

      const crawlerUserAgents = [
        "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
        "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      ];

      for (const userAgent of crawlerUserAgents) {
        try {
          const response = await fetch(url, {
            headers: {
              "User-Agent": userAgent,
              "Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
              "Accept-Language": "en-US,en;q=0.9",
            },
          });

          if (!response.ok) continue;
          const html = await response.text();
          if (html.length <= 500 || isTemuChallengeHtml(html)) continue;

          if (hasTemuProductSignals(html)) {
            rawHtml = html;
            rawMarkdown = "";
            console.log(`Temu crawler-UA recovery succeeded with ${userAgent}`);
            return true;
          }
        } catch {
          // keep trying next crawler UA
        }
      }

      return false;
    };

    if (needsFirecrawl && FIRECRAWL_API_KEY) {
      // Use Firecrawl for JS-rendered sites
      try {
        console.log("Using Firecrawl for JS-heavy site:", url);
        const fcRes = await fetch("https://api.firecrawl.dev/v1/scrape", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${FIRECRAWL_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            url,
            formats: ["html", "markdown"],
            onlyMainContent: !isAmazonSite,
            waitFor: isAmazonSite ? 8000 : 5000,
          }),
        });
        if (fcRes.ok) {
          const fcData = await fcRes.json();
          rawHtml = fcData?.data?.html || fcData?.html || "";
          rawMarkdown = fcData?.data?.markdown || fcData?.markdown || "";
          firecrawlMetadataTitle = sanitizeText(
            fcData?.data?.metadata?.title || fcData?.metadata?.title || "",
            120,
          );
          firecrawlMetadataDescription = sanitizeText(
            fcData?.data?.metadata?.description || fcData?.metadata?.description || "",
            320,
          );
          if (rawHtml.length > 500) {
            usedFirecrawl = true;
            console.log(`Firecrawl returned ${rawHtml.length} chars of HTML`);
            // Log Firecrawl scrape cost
            if (projectId && serviceClient) {
              serviceClient.from("generation_costs").insert({
                project_id: projectId,
                call_type: "scrape",
                model: "firecrawl/scrape",
                block_index: null,
                input_tokens: 0,
                output_tokens: 0,
                raw_usage: { note: "Firecrawl web scrape", url },
                cost_usd: 0.0063,
              }).then(({ error }: any) => {
                if (error) console.error("Scrape cost log error:", error);
              });
            }
          } else {
            console.warn(
              "Firecrawl returned insufficient HTML, falling back to direct fetch",
            );
          }
        } else {
          console.warn(
            "Firecrawl failed:",
            fcRes.status,
            await fcRes.text().catch(() => ""),
          );
        }
      } catch (fcErr) {
        console.warn("Firecrawl error, falling back to direct fetch:", fcErr);
      }
    }

    if (!usedFirecrawl) {
      try {
        rawHtml = await fetchDirectHtml();
      } catch (fetchErr) {
        console.error("Page fetch failed:", fetchErr);
        return new Response(
          JSON.stringify({
            productName: "",
            productDescription: "",
            imageUrl: "",
            productImageBase64: "",
            fallbackReason: "url_unreachable",
            error: `Could not access this URL: ${(fetchErr as Error).message}`,
          }),
          {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
      }
    }

    if (isAliExpressSite) {
      aliExpressMetadataHtml = rawHtml;
      if (usedFirecrawl) {
        try {
          aliExpressMetadataHtml = await fetchDirectHtml();
          console.log(
            `AliExpress direct metadata HTML fetched: ${aliExpressMetadataHtml.length} chars`,
          );
        } catch (error) {
          console.warn(
            "AliExpress direct metadata fetch failed, using rendered HTML only:",
            error,
          );
        }
      }

      const aliExpressAltItemUrl = extractAliExpressAlternateItemUrl(rawHtml);
      if (aliExpressAltItemUrl && aliExpressAltItemUrl !== url) {
        try {
          const altHtml = await fetch(aliExpressAltItemUrl, {
            headers: {
              "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
              "Accept": "text/html,application/xhtml+xml",
              "Accept-Language": "en-US,en;q=0.9",
            },
          }).then((res) => res.ok ? res.text() : "");

          if (altHtml.length > aliExpressMetadataHtml.length) {
            aliExpressMetadataHtml = altHtml;
            console.log(`AliExpress alternate item URL fetched: ${aliExpressAltItemUrl}`);
          }
        } catch (error) {
          console.warn("AliExpress alternate item URL fetch failed:", error);
        }
      }
    }

    // ── CAPTCHA / anti-bot detection ──
    const isCaptchaPage = isTemuChallengeHtml(rawHtml) ||
      /Security Verification|captcha|verify.*human|challenge.*required/i.test(
        rawHtml,
      );
    if (isCaptchaPage) {
      console.warn("Page returned an anti-bot challenge, attempting recovery");
      const recoveredWithCrawlerUa = await tryTemuCrawlerUaRecovery();
      if (!recoveredWithCrawlerUa) {
        await tryTemuFirecrawlRecovery("captcha-challenge");
      }
    }

    // Temu-specific: if HTML has no product signals, try crawler UA first, then Firecrawl.
    if (isTemuSite && !hasTemuProductSignals(rawHtml)) {
      console.warn(
        "Temu HTML missing product signals, attempting crawler-UA recovery",
      );
      const recoveredWithCrawlerUa = await tryTemuCrawlerUaRecovery();
      if (!recoveredWithCrawlerUa) {
        console.warn(
          "Crawler-UA recovery failed, attempting Firecrawl recovery",
        );
        await tryTemuFirecrawlRecovery("missing-product-signals");
      }
    }

    // AliExpress-specific: if HTML has no product signals, try Firecrawl with longer wait
    if (isAliExpressSite && !hasAliExpressProductSignals(rawHtml)) {
      console.warn(
        "AliExpress HTML missing product signals, attempting Firecrawl recovery",
      );
      await tryAliExpressFirecrawlRecovery("missing-product-signals");
    }

    // ── Amazon SSR data extraction ──
    let amazonExtracted: {
      title: string;
      description: string;
      imageUrl: string;
    } | null = null;
    if (isAmazonSite) {
      const amzTitleCandidates: string[] = [];
      const amzDescCandidates: string[] = [];
      let amzImage = "";

      // Amazon product title is in <span id="productTitle">
      const productTitleMatch = rawHtml.match(
        /<span[^>]+id=["']productTitle["'][^>]*>\s*([\s\S]*?)\s*<\/span>/i,
      );
      if (productTitleMatch?.[1]) {
        amzTitleCandidates.push(sanitizeText(productTitleMatch[1], 200));
      }

      // Also try #title span
      const titleSpanMatch = rawHtml.match(
        /<div[^>]+id=["']title_feature_div["'][^>]*>[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/i,
      );
      if (titleSpanMatch?.[1]) {
        amzTitleCandidates.push(sanitizeText(titleSpanMatch[1], 200));
      }

      // JSON-LD
      const amzJsonLd = extractJsonLdProductText(rawHtml);
      if (amzJsonLd.name) amzTitleCandidates.push(amzJsonLd.name);
      if (amzJsonLd.description) amzDescCandidates.push(amzJsonLd.description);

      // og:title
      const amzOgTitle = sanitizeText(
        pickMetaContent(rawHtml, [
          /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["'][^>]*>/i,
        ]),
        200,
      );
      if (amzOgTitle) amzTitleCandidates.push(amzOgTitle);

      // <title> tag
      const amzTitleTag = sanitizeText(
        rawHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "",
        200,
      );
      if (amzTitleTag) amzTitleCandidates.push(amzTitleTag);

      // h1
      const amzH1 = sanitizeText(
        rawHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || "",
        200,
      );
      if (amzH1) amzTitleCandidates.push(amzH1);

      // Firecrawl metadata
      if (firecrawlMetadataTitle) amzTitleCandidates.push(firecrawlMetadataTitle);
      if (firecrawlMetadataDescription) amzDescCandidates.push(firecrawlMetadataDescription);

      // Description from #productDescription or #feature-bullets
      const productDescMatch = rawHtml.match(
        /<div[^>]+id=["']productDescription["'][^>]*>([\s\S]*?)<\/div>/i,
      );
      if (productDescMatch?.[1]) {
        const descText = sanitizeText(productDescMatch[1], 400);
        if (descText.length >= 30) amzDescCandidates.push(descText);
      }

      const featureBullets = rawHtml.match(
        /<div[^>]+id=["']feature-bullets["'][^>]*>([\s\S]*?)<\/div>/i,
      );
      if (featureBullets?.[1]) {
        const bullets = (featureBullets[1].match(/<span[^>]*>([\s\S]*?)<\/span>/gi) || [])
          .map((s: string) => sanitizeText(s, 100))
          .filter((s: string) => s.length >= 10 && !isMarketplaceNoiseText(s))
          .slice(0, 3);
        if (bullets.length > 0) {
          amzDescCandidates.push(bullets.join(". ") + ".");
        }
      }

      // meta description
      const amzMetaDesc = sanitizeText(
        pickMetaContent(rawHtml, [
          /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
          /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
        ]),
        400,
      );
      if (amzMetaDesc) amzDescCandidates.push(amzMetaDesc);

      // Amazon main image from data-old-hires or id="landingImage"
      const mainImageMatch = rawHtml.match(
        /data-old-hires=["'](https?:\/\/m\.media-amazon\.com\/images\/I\/[^"']+)["']/i,
      ) || rawHtml.match(
        /<img[^>]+id=["']landingImage["'][^>]+src=["'](https?:\/\/[^"']+)["'][^>]*>/i,
      );
      if (mainImageMatch?.[1]) {
        amzImage = mainImageMatch[1];
      }

      // Also try og:image
      if (!amzImage) {
        const ogImage = pickMetaContent(rawHtml, [
          /<meta[^>]+property=["']og:image["'][^>]+content=["'](https?:\/\/[^"']+)["'][^>]*>/i,
        ]);
        if (ogImage && /media-amazon|images-amazon/i.test(ogImage)) {
          amzImage = ogImage;
        }
      }

      // Clean Amazon title suffixes
      const cleanAmazonTitle = (t: string) =>
        t.replace(/\s*[|–-]\s*Amazon\.(?:com|co\.\w{2}|[a-z]{2,3}).*$/i, "").trim();

      const amzTitle = amzTitleCandidates
        .map((c) => cleanAmazonTitle(cleanMarketplaceTitle(sanitizeText(c, 200))))
        .find((c) => c.length >= 8 && !isMarketplaceNoiseTitle(c) && !isMarketplaceNoiseText(c)) || "";

      // Clean Amazon noise from description candidates
      const cleanAmazonDesc = (d: string) =>
        d.replace(/^Amazon\.(?:com|co\.\w{2}|[a-z]{2,3}):\s*/i, "")
          .replace(/\s*:\s*(?:Grocery|Home|Kitchen|Beauty|Health|Electronics|Sports|Clothing|Tools|Toys|Garden|Automotive|Baby|Pet|Office|Software|Books|Movies|Music|Games|Industrial|Arts)[^\n]*$/i, "")
          .trim();

      const amzDesc = amzDescCandidates
        .map((c) => cleanAmazonDesc(sanitizeText(c, 320)))
        .find((c) => c.length >= 20 && !isMarketplaceNoiseText(c)) || "";

      if (amzTitle || amzImage) {
        amazonExtracted = {
          title: amzTitle,
          description: amzDesc,
          imageUrl: amzImage,
        };
        console.log(
          `Amazon SSR extraction: title="${amzTitle}" desc_len=${amzDesc.length} image=${amzImage ? "found" : "none"}`,
        );
      }
    }

    if (
      isTemuSite &&
      (isTemuChallengeHtml(rawHtml) || !hasTemuProductSignals(rawHtml))
    ) {
      return new Response(
        JSON.stringify({
          productName: "",
          productDescription: "",
          imageUrl: "",
          productImageBase64: "",
          fallbackReason: "captcha_blocked",
          error:
            "Temu blocked automated product extraction for this link. Please upload the product image manually and keep the text fields editable.",
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    // ── AliExpress SSR data extraction ──
    let aliExpressExtracted: {
      title: string;
      description: string;
      imageUrl: string;
    } | null = null;
    if (isAliExpressSite) {
      const htmlSources = [rawHtml, aliExpressMetadataHtml].filter(Boolean);
      const aeSSRTitlePatterns = [
        /"(?:subject|productTitle|title)"\s*:\s*"([^"]{8,200})"/i,
        /"(?:product_title|itemTitle|goodsTitle)"\s*:\s*"([^"]{8,200})"/i,
      ];
      const aeSSRDescPatterns = [
        /"(?:description|productDescription|detail)"\s*:\s*"([^"]{15,500})"/i,
      ];
      const aeSSRImagePatterns = [
        /"(?:imageUrl|imageBigViewURL|imagePathList|mainImage|productImage)"\s*:\s*"([^"]+)"/gi,
        /(https?:\/\/(?:ae-pic-a1\.aliexpress-media\.com|ae\d*\.alicdn\.com)\/kf\/[^"'\s]+\.(?:jpg|jpeg|png|webp|avif)[^"'\s]*)/gi,
      ];

      const aeTitleCandidates: string[] = [];
      const aeDescCandidates: string[] = [];
      let aeImage = "";

      for (const htmlSource of htmlSources) {
        const sourceSeoText = extractAliExpressSeoText(htmlSource);
        for (const p of aeSSRTitlePatterns) {
          const m = htmlSource.match(p);
          if (m?.[1]) {
            aeTitleCandidates.push(m[1]);
          }
        }

        for (const p of aeSSRDescPatterns) {
          const m = htmlSource.match(p);
          if (m?.[1]) {
            aeDescCandidates.push(m[1]);
          }
        }

        const sourceTitleTag = sanitizeText(
          htmlSource.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "",
          120,
        );
        const sourceOgTitle = sanitizeText(
          pickMetaContent(htmlSource, [
            /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["'][^>]*>/i,
            /<meta[^>]+name=["']og:title["'][^>]+content=["']([^"']+)["'][^>]*>/i,
          ]),
          120,
        );
        const sourceJsonLd = extractJsonLdProductText(htmlSource);
        const sourceSummImageTitle = extractAliExpressTitleFromSummImagePath(
          htmlSource,
        );
        const sourceH1 = sanitizeText(
          htmlSource.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || "",
          120,
        );
        const sourceMetaDescription = sanitizeText(
          pickMetaContent(htmlSource, [
            /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
            /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
            /<meta[^>]+name=["']twitter:description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
          ]),
          320,
        );

        aeTitleCandidates.push(
          sourceSeoText.title,
          sourceOgTitle,
          sourceTitleTag,
          sourceJsonLd.name,
          sourceSummImageTitle,
          sourceH1,
          firecrawlMetadataTitle,
        );
        aeDescCandidates.push(
          sourceSeoText.description,
          sourceJsonLd.description,
          extractNearH1Description(htmlSource),
          sourceMetaDescription,
          firecrawlMetadataDescription,
        );

        for (const p of aeSSRImagePatterns) {
          for (const m of htmlSource.matchAll(p)) {
            const candidate = (m[1] || m[0] || "").replace(/&amp;/g, "&");
            if (
              candidate &&
              /alicdn\.com|aliexpress-media\.com/i.test(candidate) &&
              !/logo|icon|sprite|avatar|flag/i.test(candidate)
            ) {
              aeImage = candidate;
              break;
            }
          }
          if (aeImage) break;
        }
      }

      const aeTitle = pickBestProductTitle(aeTitleCandidates);
      const aeDesc = aeDescCandidates
        .map((candidate) => sanitizeText(candidate || "", 320))
        .find((candidate) =>
          candidate.length >= 30 && !isMarketplaceNoiseText(candidate) &&
          !isAliExpressGenericDescription(candidate)
        ) ||
        extractMarketplaceMarkdownDescription(rawMarkdown, aeTitle) ||
        buildAliExpressDescriptionFromTitle(aeTitle);

      if (aeTitle || aeImage) {
        aliExpressExtracted = {
          title: aeTitle,
          description: aeDesc,
          imageUrl: aeImage,
        };
        console.log(
          `AliExpress SSR extraction: title="${aeTitle}" image=${
            aeImage ? "found" : "none"
          }`,
        );
      }
    }

    // ── Temu SSR data extraction ──
    // Temu embeds product data in script tags as JSON; extract before metadata parsing
    let temuExtracted:
      | { title: string; description: string; imageUrl: string }
      | null = null;
    if (isTemuSite) {
      // Try to find product data in SSR scripts (window.__rawData__, window.rawData, etc.)
      const ssrPatterns = [
        /"goodsName"\s*:\s*"([^"]{5,180})"/i,
        /"goods_name"\s*:\s*"([^"]{5,180})"/i,
        /"goodsTitle"\s*:\s*"([^"]{5,180})"/i,
        /"goods_title"\s*:\s*"([^"]{5,180})"/i,
      ];
      const imgPatterns = [
        /"(?:goods_gallery_url|goodsImageUrl|imageUrl|mainImage|hdThumbUrl|thumbUrl|goods_img_url|primaryImage|coverImage|image_url)"\s*:\s*"([^"]+)"/gi,
        /((?:https?:\\\/\\\/|https?:\/\/|\\\/\\\/|\/\/)?(?:img|aimg)\.kwcdn\.com[^"'\s<>\\]+)/gi,
      ];
      const descPatterns = [
        /"(?:goodsDesc|goods_desc|description)"\s*:\s*"([^"]{10,400})"/i,
      ];

      let temuTitle = "";
      let temuImage = "";
      let temuDesc = "";

      const normalizeTemuImageUrl = (value: string) =>
        value
          .replace(/\\u002F/g, "/")
          .replace(/\\\//g, "/")
          .replace(/^"|"$/g, "")
          .replace(/^'|'$/g, "")
          .replace(/&amp;/g, "&");

      const isTemuNoiseTitle = (v: string) =>
        /unavailable|not found|out of stock|sold out|security verification|captcha|adjust|share|save|home|login/i
          .test(v);

      const isTemuLikelyProductImage = (u: string) => {
        const normalized = normalizeTemuImageUrl(u);
        return /(?:https?:)?\/\/(?:img|aimg)\.kwcdn\.com/i.test(normalized) &&
          !/upload_aimg(?:_b)?\/web\/|tree-selector|logo|icon|sprite|placeholder|banner|avatar|favicon|flag|\/web\/pc\/|\/dawn\//i
            .test(normalized);
      };

      for (const p of ssrPatterns) {
        const m = rawHtml.match(p);
        if (m?.[1]) {
          const candidate = sanitizeText(m[1], 120);
          if (!isTemuNoiseTitle(candidate)) {
            temuTitle = candidate;
            break;
          }
        }
      }

      for (const p of imgPatterns) {
        for (const m of rawHtml.matchAll(p)) {
          const rawCandidate = m?.[1] || m?.[0] || "";
          const candidate = normalizeTemuImageUrl(rawCandidate);
          if (isTemuLikelyProductImage(candidate)) {
            temuImage = candidate;
            break;
          }
        }
        if (temuImage) break;
      }

      for (const p of descPatterns) {
        const m = rawHtml.match(p);
        if (m?.[1]) {
          temuDesc = sanitizeText(m[1], 320);
          break;
        }
      }

      if (temuTitle || temuImage) {
        temuExtracted = {
          title: temuTitle,
          description: temuDesc,
          imageUrl: temuImage,
        };
        console.log(
          `Temu SSR extraction: title="${temuTitle}" image=${
            temuImage ? "found" : "none"
          }`,
        );
      }
    }
    const titleTag = sanitizeText(
      rawHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "",
      120,
    );
    const h1Title = sanitizeText(
      rawHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || "",
      120,
    );
    const markdownTitle = sanitizeText(
      rawMarkdown.match(/^#\s+(.+)$/m)?.[1] || "",
      120,
    );
    const { name: jsonLdTitle, description: jsonLdDescription } =
      extractJsonLdProductText(rawHtml);

    const metaTitle = sanitizeText(
      pickMetaContent(rawHtml, [
        /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["'][^>]*>/i,
        /<meta[^>]+name=["']og:title["'][^>]+content=["']([^"']+)["'][^>]*>/i,
        /<meta[^>]+name=["']twitter:title["'][^>]+content=["']([^"']+)["'][^>]*>/i,
      ]) || titleTag,
      120,
    );

    const metaDescription = sanitizeText(
      pickMetaContent(rawHtml, [
        /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
        /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
        /<meta[^>]+name=["']twitter:description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
      ]),
      320,
    );

    if (isAliExpressSite && aliExpressExtracted?.title) {
      // AliExpress: trust SSR-extracted data
      extractedTitle = aliExpressExtracted.title;
      extractedDescription = aliExpressExtracted.description ||
        metaDescription || extractedTitle;
      console.log(
        `AliExpress SSR picked title="${extractedTitle}" desc_len=${extractedDescription.length}`,
      );
    } else if (isAmazonSite && amazonExtracted?.title) {
      extractedTitle = amazonExtracted.title;
      extractedDescription = amazonExtracted.description || metaDescription || extractedTitle;
      console.log(
        `Amazon SSR picked title="${extractedTitle}" desc_len=${extractedDescription.length}`,
      );
    } else if (isTemuSite && temuExtracted?.title) {
      // Temu: only trust SSR metadata when we have a valid product title
      extractedTitle = temuExtracted.title;
      extractedDescription = temuExtracted.description || metaDescription ||
        extractedTitle;
      console.log(
        `Temu metadata picked title="${extractedTitle}" desc_len=${extractedDescription.length}`,
      );
    } else if (isTemuSite) {
      extractedTitle = "";
      extractedDescription = "";
      console.log("Temu metadata not reliable, falling back to AI extraction");
    } else if (isJsHeavySite) {
      const titleCandidates = [
        jsonLdTitle,
        h1Title,
        markdownTitle,
        metaTitle,
        titleTag,
      ]
        .map((v) => cleanMarketplaceTitle(v || ""))
        .filter((v) =>
          v.length >= 8 && !isMarketplaceNoiseText(v) &&
          !isMarketplaceNoiseTitle(v)
        );

      const descriptionCandidates = [
        jsonLdDescription,
        extractNearH1Description(rawHtml),
        extractMarketplaceMarkdownDescription(
          rawMarkdown,
          titleCandidates[0] || cleanMarketplaceTitle(markdownTitle) ||
            cleanMarketplaceTitle(metaTitle),
        ),
        metaDescription,
      ]
        .map((v) => sanitizeText(v || "", 320))
        .filter((v) => v.length >= 30 && !isMarketplaceNoiseText(v));

      extractedTitle = titleCandidates[0] || "";
      extractedDescription = descriptionCandidates[0] || "";

      // If title is still noise or empty, fall through to AI
      if (isMarketplaceNoiseTitle(extractedTitle)) {
        extractedTitle = "";
        extractedDescription = "";
        console.log(
          "Marketplace metadata is noise, falling back to AI extraction",
        );
      }
    } else {
      extractedTitle = sanitizeText(metaTitle || titleTag, 90);
      extractedDescription = sanitizeText(metaDescription, 280);
    }

    if (isJsHeavySite || isTemuSite) {
      console.log(
        `Marketplace metadata picked title="${extractedTitle}" desc_len=${extractedDescription.length}`,
      );
    }

    // ── Step 3: Find and download the BEST product image ──
    // Strategy: try near-H1 gallery first, then product-context images, then broad fallback.
    let { nearH1, productContext, metaPriority, fallback: fallbackCandidates } =
      extractImageCandidates(rawHtml, url);

    if (isTemuSite) {
      const isTemuProductCandidate = (candidate: string) =>
        /(?:https?:)?\/\/(?:img|aimg)\.kwcdn\.com/i.test(candidate) &&
        !/upload_aimg(?:_b)?\/web\/|tree-selector|logo|icon|sprite|placeholder|banner|avatar|favicon|flag|pinimg\.com|\/web\/pc\/|\/dawn\//i
          .test(candidate);

      nearH1 = nearH1.filter(isTemuProductCandidate);
      productContext = productContext.filter(isTemuProductCandidate);
      metaPriority = metaPriority.filter(isTemuProductCandidate);
      fallbackCandidates = fallbackCandidates.filter(isTemuProductCandidate);
    }

    // For Temu, inject SSR-extracted image as top priority
    if (isTemuSite && temuExtracted?.imageUrl) {
      nearH1.unshift(temuExtracted.imageUrl);
    }

    const totalCandidates = nearH1.length + productContext.length +
      metaPriority.length + fallbackCandidates.length;
    console.log(
      `Found ${totalCandidates} image candidates`,
      nearH1.slice(0, 8).length
        ? nearH1.slice(0, 8)
        : (metaPriority.slice(0, 8).length
          ? metaPriority.slice(0, 8)
          : productContext.slice(0, 8)),
    );

    let bestImage:
      | { base64: string; size: number; mime: string; url: string }
      | null = null;
    let fallbackNearH1Image: {
      base64: string;
      size: number;
      mime: string;
      url: string;
    } | null = null;
    let fallbackProductImage: {
      base64: string;
      size: number;
      mime: string;
      url: string;
    } | null = null;
    let fallbackAnyImage: {
      base64: string;
      size: number;
      mime: string;
      url: string;
    } | null = null;

    const MAX_NEAR_H1_CANDIDATES = 16;
    const MAX_PRODUCT_CANDIDATES = 24;
    const MAX_FALLBACK_CANDIDATES = 12;
    const MIN_ACCEPT_SIZE = 12_000;

    const tryBucket = async (
      candidateList: string[],
      maxCandidates: number,
      bucketName: "near-h1" | "product-context" | "meta-priority" | "fallback",
    ): Promise<boolean> => {
      let tried = 0;
      for (const candidateUrl of candidateList) {
        if (tried >= maxCandidates) break;
        tried++;

        const urlsToTry = [...tryUpgradeUrl(candidateUrl), candidateUrl];
        for (const tryUrl of urlsToTry) {
          const result = await downloadImage(tryUrl, url);
          if (!result) continue;

          const image = { ...result, url: tryUrl };
          if (
            bucketName === "near-h1" &&
            (!fallbackNearH1Image || image.size > fallbackNearH1Image.size)
          ) fallbackNearH1Image = image;
          if (
            (bucketName === "near-h1" || bucketName === "product-context" ||
              bucketName === "meta-priority") &&
            (!fallbackProductImage || image.size > fallbackProductImage.size)
          ) fallbackProductImage = image;
          if (!fallbackAnyImage || image.size > fallbackAnyImage.size) {
            fallbackAnyImage = image;
          }

          // first valid high-quality image wins in each priority bucket
          if (image.size >= MIN_ACCEPT_SIZE) {
            bestImage = image;
            console.log(
              `Selected prioritized ${bucketName} product image: ${image.size} bytes from ${
                tryUrl.substring(0, 120)
              }`,
            );
            return true;
          }
        }
      }
      return false;
    };

    const foundInNearH1 = await tryBucket(
      nearH1,
      MAX_NEAR_H1_CANDIDATES,
      "near-h1",
    );
    if (!foundInNearH1) {
      // For JS-heavy marketplaces, metadata image is often the canonical main product image.
      const firstSecondaryBucket = isJsHeavySite
        ? "meta-priority"
        : "product-context";
      const firstSecondaryCandidates = isJsHeavySite
        ? metaPriority
        : productContext;
      const secondSecondaryBucket = isJsHeavySite
        ? "product-context"
        : "meta-priority";
      const secondSecondaryCandidates = isJsHeavySite
        ? productContext
        : metaPriority;

      const foundInFirstSecondary = await tryBucket(
        firstSecondaryCandidates,
        MAX_PRODUCT_CANDIDATES,
        firstSecondaryBucket as "meta-priority" | "product-context",
      );
      if (!foundInFirstSecondary) {
        const foundInSecondSecondary = await tryBucket(
          secondSecondaryCandidates,
          MAX_PRODUCT_CANDIDATES,
          secondSecondaryBucket as "meta-priority" | "product-context",
        );
        if (!foundInSecondSecondary) {
          await tryBucket(
            fallbackCandidates,
            MAX_FALLBACK_CANDIDATES,
            "fallback",
          );
        }
      }
    }

    type ImageInfo = {
      base64: string;
      size: number;
      mime: string;
      url: string;
    };
    if (!bestImage && fallbackNearH1Image) {
      bestImage = fallbackNearH1Image;
      console.log(
        `Using fallback near-h1 image: ${
          (bestImage as ImageInfo).size
        } bytes from ${(bestImage as ImageInfo).url.substring(0, 120)}`,
      );
    } else if (!bestImage && fallbackProductImage) {
      bestImage = fallbackProductImage;
      console.log(
        `Using fallback product-context image: ${
          (bestImage as ImageInfo).size
        } bytes from ${(bestImage as ImageInfo).url.substring(0, 120)}`,
      );
    } else if (!bestImage && fallbackAnyImage) {
      bestImage = fallbackAnyImage;
      console.log(
        `Using fallback product image: ${
          (bestImage as ImageInfo).size
        } bytes from ${(bestImage as ImageInfo).url.substring(0, 120)}`,
      );
    }

    if (bestImage) {
      console.log(
        `Best product image: ${(bestImage as ImageInfo).size} bytes, mime=${
          (bestImage as ImageInfo).mime
        }`,
      );
    } else {
      console.warn("No valid product image found from any candidate");
    }

    // ── Step 4: AI extraction for product name/description ──
    const buildFallbackProduct = (
      fallbackReason: string = "metadata_fallback",
    ) => ({
      productName: extractedTitle || "Product Name Not Found",
      productDescription: extractedDescription ||
        "Could not automatically extract full product details from this URL. Please edit manually.",
      imageUrl: bestImage?.url || "",
      fallbackReason,
    });

    // For JS-heavy marketplaces, metadata around H1/JSON-LD is reliable enough to skip AI.
    // For Temu, only skip AI if we have a trusted SSR title. For AliExpress, only if SSR found data.
    const shouldReturnFromMetadata =
      (isAliExpressSite && !!aliExpressExtracted?.title) ||
      (isAmazonSite && !!amazonExtracted?.title) ||
      (isJsHeavySite && !isAliExpressSite) ||
      (isTemuSite && !!temuExtracted?.title);
    // Collect all unique candidate image URLs for the frontend image picker
    const allCandidateImageUrls = [
      ...new Set([
        ...nearH1,
        ...productContext,
        ...metaPriority,
        ...fallbackCandidates,
      ]),
    ].slice(0, 30);

    if (
      shouldReturnFromMetadata && extractedTitle &&
      !isMarketplaceNoiseTitle(extractedTitle) &&
      extractedTitle !== "Product Name Not Found" && extractedDescription
    ) {
      const product = buildFallbackProduct("none");
      return new Response(
        JSON.stringify({
          ...product,
          productImageBase64: (bestImage as ImageInfo | null)?.base64 || "",
          allImageUrls: allCandidateImageUrls,
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const plainHtml = rawHtml
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/\s+/g, " ");
    const pageContent = isJsHeavySite
      ? plainHtml.substring(0, 6000)
      : plainHtml.substring(0, 12000);

    const hint = bestImage
      ? `\nKnown main image URL: ${(bestImage as ImageInfo).url}`
      : "";
    const aiPrompt =
      `Extract the product information from this web page content and return ONLY a JSON object with these fields:
- productName: string (the product name, max 60 chars)
- productDescription: string (a compelling 2-3 sentence product description)
- imageUrl: string (the main product image URL if you can find an absolute URL, else empty string)

Page content:
${pageContent}
${hint}

Return ONLY valid JSON, no markdown, no explanation.`;

    const aiRes = await fetch(
      "https://ai.gateway.lovable.dev/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-2.5-flash",
          messages: [{ role: "user", content: aiPrompt }],
        }),
      },
    );

    if (!aiRes.ok) {
      const errText = await aiRes.text().catch(() => "");
      console.error("AI extraction failed:", aiRes.status, errText);
      const fallbackReason = aiRes.status === 402
        ? "ai_payment_required"
        : aiRes.status === 429
        ? "ai_rate_limited"
        : "ai_unavailable";
      const product = buildFallbackProduct(fallbackReason);
      return new Response(
        JSON.stringify({
          ...product,
          productImageBase64: (bestImage as ImageInfo | null)?.base64 || "",
          allImageUrls: allCandidateImageUrls,
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const aiData = await aiRes.json();
    const rawContent = aiData.choices?.[0]?.message?.content || "{}";

    // Log cost
    if (projectId && serviceClient) {
      const usage = aiData?.usage || {};
      const inputT = usage.prompt_tokens || 0;
      const outputT = usage.completion_tokens || 0;
      const costUsd = (inputT / 1_000_000) * 0.15 +
        (outputT / 1_000_000) * 0.60;
      const resHeaders: Record<string, string> = {};
      aiRes.headers.forEach((v: string, k: string) => {
        resHeaders[k] = v;
      });
      serviceClient.from("generation_costs").insert({
        project_id: projectId,
        call_type: "url_extract",
        model: "google/gemini-2.5-flash",
        block_index: null,
        input_tokens: inputT,
        output_tokens: outputT,
        raw_usage: usage,
        cost_usd: costUsd,
        response_headers: resHeaders,
      }).then(({ error }: any) => {
        if (error) console.error("URL extract cost log error:", error);
      });
    }

    // Parse AI response
    const cleaned = rawContent.replace(/```json\n?/gi, "").replace(
      /```\n?/gi,
      "",
    ).trim();
    const product = buildFallbackProduct();
    try {
      const parsed = JSON.parse(cleaned) as Record<string, unknown>;
      if (typeof parsed.productName === "string" && parsed.productName.trim()) {
        product.productName = sanitizeText(parsed.productName, 90);
      }
      if (
        typeof parsed.productDescription === "string" &&
        parsed.productDescription.trim()
      ) {
        product.productDescription = sanitizeText(
          parsed.productDescription,
          280,
        );
      }
      // If AI found a better image URL, try downloading it too
      if (typeof parsed.imageUrl === "string" && parsed.imageUrl.trim()) {
        const aiImgUrl = resolveUrl(parsed.imageUrl.trim(), url);
        const isTemuUiAsset = isTemuSite &&
          /upload_aimg(?:_b)?\/web\/|tree-selector|logo|icon|sprite|placeholder|banner|avatar|favicon|flag|\/web\/pc\/|\/dawn\//i
            .test(aiImgUrl || "");
        if (aiImgUrl && !isTemuUiAsset) {
          product.imageUrl = aiImgUrl;
          // If we don't have a good image yet, try downloading the AI-suggested one
          if (!bestImage || (bestImage as ImageInfo).size < MIN_ACCEPT_SIZE) {
            const aiImg = await downloadImage(aiImgUrl, url);
            if (
              aiImg &&
              (!bestImage || aiImg.size > (bestImage as ImageInfo).size)
            ) {
              bestImage = { ...aiImg, url: aiImgUrl };
              console.log(`AI-suggested image is better: ${aiImg.size} bytes`);
            }
          }
        }
      }
      product.fallbackReason = "none";
    } catch {
      // Keep metadata fallback product
    }

    // Final image URL
    if ((bestImage as ImageInfo | null)?.url) {
      product.imageUrl = (bestImage as ImageInfo).url;
    }

    // Collect all unique candidate image URLs for the frontend image picker
    const allImageUrls = [
      ...new Set([
        ...nearH1,
        ...productContext,
        ...metaPriority,
        ...fallbackCandidates,
      ]),
    ].slice(0, 30);

    return new Response(
      JSON.stringify({
        ...product,
        productImageBase64: (bestImage as ImageInfo | null)?.base64 || "",
        allImageUrls,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (error) {
    console.error("Error:", error);
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
