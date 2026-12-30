const GENRE_ALIAS_MAP: Record<string, string> = {
  mystery: "悬疑",
  suspense: "悬疑",
  detective: "推理",
  action: "动作",
  adventure: "奇幻",
  "science-fiction": "科幻",
  "science fiction": "科幻",
  "sci-fi": "科幻",
  scifi: "科幻",
  fantasy: "奇幻",
  drama: "剧情",
  comedy: "喜剧",
  romance: "爱情",
  crime: "犯罪",
  healing: "治愈",
  "slice of life": "日常",
  "slice-of-life": "日常",
  thriller: "惊悚",
  horror: "惊悚",
  history: "历史",
  historical: "历史",
  documentary: "纪录片",
  shounen: "热血",
  "martial arts": "武侠",
  "悬疑推理": "悬疑",
  "科幻奇幻": "科幻",
  "动作冒险": "动作",
  "喜剧搞笑": "喜剧",
  "搞笑": "喜剧",
  "恋爱": "爱情",
  "恐怖": "惊悚",
};

/**
 * Map raw metadata tags (often English or noisy) strictly to existing user genres
 * in the target category so importing metadata never pollutes the user's genre bar.
 */
export function matchExistingGenres(
  rawTags: string[],
  existingGenreNames: string[]
): string[] {
  const existingSet = new Set(existingGenreNames);
  const matched: string[] = [];

  for (const tag of rawTags) {
    const trimmed = tag.trim();
    if (!trimmed) continue;

    // 1. Direct match
    if (existingSet.has(trimmed)) {
      if (!matched.includes(trimmed)) matched.push(trimmed);
      continue;
    }

    // 2. Alias / English-to-Chinese match
    const mapped = GENRE_ALIAS_MAP[trimmed.toLowerCase()] ?? GENRE_ALIAS_MAP[trimmed];
    if (mapped && existingSet.has(mapped)) {
      if (!matched.includes(mapped)) matched.push(mapped);
      continue;
    }

    // 3. Substring match against existing Chinese genres (e.g. "奇幻冒险" -> "奇幻")
    for (const candidate of existingGenreNames) {
      if (candidate.length >= 2 && trimmed.includes(candidate)) {
        if (!matched.includes(candidate)) matched.push(candidate);
      }
    }
  }

  return matched;
}
