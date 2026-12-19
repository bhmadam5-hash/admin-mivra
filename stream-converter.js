/**
 * Stream Link Converter for Admin Panel
 * Keeps the real stream URL (.ts / .m3u8 / .mp4) internally and generates an /index.html endpoint URL.
 */
const StreamConverter = (() => {
  const STORAGE_KEY = "admin_mivra_streams_v1";

  function slugify(text = "") {
    return text
      .toString()
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\u0600-\u06FF]+/g, "-")
      .replace(/^-+|-+$/g, "") || "channel";
  }

  function encodePayload(obj) {
    const json = JSON.stringify(obj);
    return btoa(unescape(encodeURIComponent(json)))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  }

  function decodePayload(token) {
    try {
      const base64 = token.replace(/-/g, "+").replace(/_/g, "/");
      const json = decodeURIComponent(escape(atob(base64)));
      return JSON.parse(json);
    } catch {
      return null;
    }
  }

  /**
   * Builds a public URL ending with /index.html
   * mode:
   *  - 'path':  https://base/streams/<slug>/index.html?token=...
   *  - 'query': https://base/index.html?ch=<id>&token=...
   */
  function toIndexHtmlUrl({
    id,
    name,
    realUrl,
    baseUrl = "https://example.com",
    mode = "path",
    referer = "",
    userAgent = ""
  }) {
    const cleanBase = baseUrl.replace(/\/+$/, "");
    const safeId = slugify(id || name);
    const token = encodePayload({
      id: safeId,
      url: realUrl.trim(),
      ref: referer.trim(),
      ua: userAgent.trim()
    });

    if (mode === "query") {
      return `${cleanBase}/index.html?ch=${encodeURIComponent(safeId)}&t=${token}`;
    }
    return `${cleanBase}/streams/${safeId}/index.html?t=${token}`;
  }

  function loadAll() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    } catch {
      return [];
    }
  }

  function saveAll(items) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }

  function upsertChannel(input) {
    const items = loadAll();
    const id = slugify(input.id || input.name);
    const indexUrl = toIndexHtmlUrl({
      id,
      name: input.name,
      realUrl: input.realUrl,
      baseUrl: input.baseUrl,
      mode: input.mode || "path",
      referer: input.referer || "",
      userAgent: input.userAgent || ""
    });

    const record = {
      id,
      name: input.name.trim(),
      category: (input.category || "General").trim(),
      realUrl: input.realUrl.trim(), // الرابط الحقيقي (.ts / .m3u8)
      publicUrl: indexUrl,           // الرابط النهائي المنتهي بـ index.html
      mode: input.mode || "path",
      referer: (input.referer || "").trim(),
      userAgent: (input.userAgent || "").trim(),
      updatedAt: new Date().toISOString()
    };

    const existingIdx = items.findIndex((x) => x.id === id);
    if (existingIdx >= 0) {
      items[existingIdx] = record;
    } else {
      items.push(record);
    }

    saveAll(items);
    return record;
  }

  function convertAllRealUrls(newBaseUrl, mode = "path") {
    const items = loadAll().map((item) => ({
      ...item,
      mode,
      publicUrl: toIndexHtmlUrl({
        id: item.id,
        name: item.name,
        realUrl: item.realUrl,
        baseUrl: newBaseUrl,
        mode,
        referer: item.referer,
        userAgent: item.userAgent
      }),
      updatedAt: new Date().toISOString()
    }));
    saveAll(items);
    return items;
  }

  function exportJson(includeRealUrl = false) {
    const items = loadAll().map((item) => {
      const base = {
        id: item.id,
        name: item.name,
        category: item.category,
        url: item.publicUrl, // ينتهي بـ index.html
        referer: item.referer,
        userAgent: item.userAgent
      };
      if (includeRealUrl) {
        base.realUrl = item.realUrl;
      }
      return base;
    });
    return JSON.stringify(items, null, 2);
  }

  function exportM3u() {
    const items = loadAll();
    const lines = ["#EXTM3U"];
    for (const item of items) {
      lines.push(`#EXTINF:-1 group-title="${item.category}",${item.name}`);
      if (item.referer) lines.push(`#EXTVLCOPT:http-referrer=${item.referer}`);
      if (item.userAgent) lines.push(`#EXTVLCOPT:http-user-agent=${item.userAgent}`);
      lines.push(item.publicUrl);
    }
    return lines.join("\n");
  }

  return {
    loadAll,
    saveAll,
    upsertChannel,
    convertAllRealUrls,
    toIndexHtmlUrl,
    decodePayload,
    exportJson,
    exportM3u
  };
})();
