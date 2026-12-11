/**
 * Phase 2 Reading Aids & Curated Paper Preset Themes Engine.
 *
 * Enforces the strict Anti-Drift Transformation Pipeline order:
 *   Stage 1: Chinese S2T / T2S (text-node-only replacement with WeakMap revert)
 *   Stage 2: Text Rules (regex try/catch, book_id scope enforced, font-size:0 + ::after)
 *   Stage 3: User Highlights (executed by highlightEngine.ts via CSS.highlights)
 *   Stage 4: Text Color (Unicode codePointAt, Latin-dominant >= 90% auto-disables latin)
 *   Stage 5: Bionic Reading (LAST; non-CJK alphabetic words; instant unwrap + normalize)
 *
 * Also provides:
 * - 20 curated eye-care paper preset themes (`PAPER_PRESET_THEMES`)
 * - RSVP Speed Reading chapter tokenizer with ORP focal index & punctuation multipliers
 * - Visual line clusterer for the stepped Reading Ruler (`rect.top < last.bottom - 2`)
 */

import type { TextColorConfig, TextRule } from "./tauri";

export interface PaperPresetTheme {
  id: string;
  name: string;
  bg: string;
  fg: string;
  isDark: boolean;
}

export const PAPER_PRESET_THEMES: PaperPresetTheme[] = [
  { id: "obsidian", name: "Obsidian", bg: "#1e2026", fg: "#dce0e5", isDark: true },
  { id: "midnight_ink", name: "Midnight Ink", bg: "#13161c", fg: "#cfd6e0", isDark: true },
  { id: "charcoal", name: "Charcoal", bg: "#222426", fg: "#d8d8d8", isDark: true },
  { id: "oled_night", name: "OLED Pure", bg: "#090a0d", fg: "#c8cdd5", isDark: true },
  { id: "nordic_slate", name: "Nordic Slate", bg: "#242933", fg: "#d8dee9", isDark: true },
  { id: "forest_night", name: "Forest Night", bg: "#1a221d", fg: "#d3dfd5", isDark: true },
  { id: "espresso", name: "Espresso", bg: "#231d19", fg: "#dfd5c9", isDark: true },
  { id: "paper_pure", name: "Pure Paper", bg: "#ffffff", fg: "#1f2328", isDark: false },
  { id: "paper_soft", name: "Soft Ivory", bg: "#faf8f5", fg: "#2a2723", isDark: false },
  { id: "warm_sepia", name: "Warm Sepia", bg: "#f4efe6", fg: "#322a22", isDark: false },
  { id: "parchment", name: "Parchment", bg: "#efe5d1", fg: "#3b2e20", isDark: false },
  { id: "sandstone", name: "Sandstone", bg: "#ece4d8", fg: "#2f2923", isDark: false },
  { id: "sage_eye", name: "Sage Eye-Care", bg: "#e6f0e6", fg: "#1f3023", isDark: false },
  { id: "matcha_mist", name: "Matcha Mist", bg: "#dfeadf", fg: "#243326", isDark: false },
  { id: "eink_day", name: "E-Ink Day", bg: "#f0f0ee", fg: "#161616", isDark: false },
  { id: "eink_warm", name: "E-Ink Warm", bg: "#e8e4da", fg: "#24211c", isDark: false },
  { id: "sky_breeze", name: "Sky Breeze", bg: "#ebf2f8", fg: "#1d2c3a", isDark: false },
  { id: "lavender_haze", name: "Lavender Haze", bg: "#f2eff7", fg: "#2c2438", isDark: false },
  { id: "peach_cream", name: "Peach Cream", bg: "#fbf0e6", fg: "#3a281e", isDark: false },
  { id: "solarized_cream", name: "Solarized Cream", bg: "#fdf6e3", fg: "#475559", isDark: false },
];

export function findPaperPreset(id: string): PaperPresetTheme | null {
  if (!id) return null;
  return PAPER_PRESET_THEMES.find((p) => p.id === id) ?? null;
}

// ============================================================================
// Stage 1: Compact Offline Chinese S2T / T2S Converter with WeakMap Revert
// ============================================================================

const S2T_PAIRS: [string, string][] = [
  ["这", "這"], ["个", "個"], ["国", "國"], ["学", "學"], ["说", "說"], ["会", "會"],
  ["对", "對"], ["时", "時"], ["来", "來"], ["为", "為"], ["们", "們"], ["发", "發"],
  ["后", "後"], ["里", "裡"], ["面", "麵"], ["书", "書"], ["读", "讀"], ["写", "寫"],
  ["话", "話"], ["语", "語"], ["东", "東"], ["车", "車"], ["长", "長"], ["门", "門"],
  ["间", "間"], ["开", "開"], ["关", "關"], ["见", "見"], ["觉", "覺"], ["听", "聽"],
  ["问", "問"], ["题", "題"], ["现", "現"], ["实", "實"], ["经", "經"], ["过", "過"],
  ["进", "進"], ["还", "還"], ["没", "沒"], ["让", "讓"], ["给", "給"], ["从", "從"],
  ["体", "體"], ["电", "電"], ["脑", "腦"], ["机", "機"], ["点", "點"], ["头", "頭"],
  ["爱", "愛"], ["梦", "夢"], ["风", "風"], ["云", "雲"], ["飞", "飛"], ["马", "馬"],
  ["鸟", "鳥"], ["鱼", "魚"], ["龙", "龍"], ["华", "華"], ["无", "無"], ["万", "萬"],
  ["与", "與"], ["专", "專"], ["业", "業"], ["两", "兩"], ["严", "嚴"], ["丧", "喪"],
  ["丰", "豐"], ["临", "臨"], ["义", "義"], ["乐", "樂"], ["习", "習"], ["买", "買"],
  ["乱", "亂"], ["争", "爭"], ["于", "於"], ["亚", "亞"], ["产", "產"], ["亲", "親"],
  ["亿", "億"], ["仅", "僅"], ["仆", "僕"], ["众", "眾"], ["优", "優"], ["伟", "偉"],
  ["传", "傳"], ["伤", "傷"], ["伦", "倫"], ["伪", "偽"], ["体", "體"], ["余", "餘"],
  ["儿", "兒"], ["党", "黨"], ["兰", "蘭"], ["兴", "興"], ["养", "養"], ["军", "軍"],
  ["农", "農"], ["准", "準"], ["几", "幾"], ["击", "擊"], ["划", "劃"], ["刘", "劉"],
  ["则", "則"], ["创", "創"], ["别", "別"], ["动", "動"], ["务", "務"], ["胜", "勝"],
  ["劳", "勞"], ["势", "勢"], ["区", "區"], ["医", "醫"], ["千", "千"], ["协", "協"],
  ["单", "單"], ["卖", "賣"], ["卫", "衛"], ["厂", "廠"], ["历", "歷"], ["压", "壓"],
  ["厌", "厭"], ["双", "雙"], ["变", "變"], ["叙", "敘"], ["叶", "葉"], ["号", "號"],
  ["叹", "歎"], ["合", "合"], ["员", "員"], ["响", "響"], ["图", "圖"], ["团", "團"],
  ["园", "園"], ["围", "圍"], ["圣", "聖"], ["场", "場"], ["坏", "壞"], ["块", "塊"],
  ["坚", "堅"], ["报", "報"], ["声", "聲"], ["处", "處"], ["备", "備"], ["复", "複"],
  ["够", "夠"], ["夺", "奪"], ["奖", "獎"], ["妇", "婦"], ["妈", "媽"], ["孙", "孫"],
  ["宁", "寧"], ["宝", "寶"], ["审", "審"], ["宫", "宮"], ["导", "導"], ["寿", "壽"],
  ["将", "將"], ["尔", "爾"], ["层", "層"], ["属", "屬"], ["岁", "歲"], ["岛", "島"],
  ["师", "師"], ["带", "帶"], ["帮", "幫"], ["广", "廣"], ["庄", "莊"], ["庆", "慶"],
  ["应", "應"], ["张", "張"], ["强", "強"], ["归", "歸"], ["当", "當"], ["录", "錄"],
  ["彻", "徹"], ["态", "態"], ["总", "總"], ["恶", "惡"], ["惊", "驚"], ["想", "想"],
  ["意", "意"], ["愿", "願"], ["战", "戰"], ["户", "戶"], ["执", "執"], ["扩", "擴"],
  ["扫", "掃"], ["扬", "揚"], ["护", "護"], ["报", "報"], ["担", "擔"], ["据", "據"],
  ["换", "換"], ["损", "損"], ["摇", "搖"], ["数", "數"], ["断", "斷"], ["旧", "舊"],
  ["条", "條"], ["极", "極"], ["构", "構"], ["标", "標"], ["树", "樹"], ["样", "樣"],
  ["桥", "橋"], ["欢", "歡"], ["气", "氣"], ["汉", "漢"], ["汤", "湯"], ["沟", "溝"],
  ["济", "濟"], ["满", "滿"], ["灯", "燈"], ["灵", "靈"], ["灾", "災"], ["烧", "燒"],
  ["热", "熱"], ["牵", "牽"], ["独", "獨"], ["环", "環"], ["班", "班"], ["画", "畫"],
  ["异", "異"], ["疗", "療"], ["发", "發"], ["盘", "盤"], ["确", "確"], ["离", "離"],
  ["种", "種"], ["称", "稱"], ["积", "積"], ["稳", "穩"], ["穷", "窮"], ["竞", "競"],
  ["笔", "筆"], ["简", "簡"], ["类", "類"], ["系", "係"], ["红", "紅"], ["约", "約"],
  ["级", "級"], ["纪", "紀"], ["纯", "純"], ["纲", "綱"], ["纳", "納"], ["纵", "縱"],
  ["纷", "紛"], ["纸", "紙"], ["纹", "紋"], ["线", "線"], ["组", "組"], ["细", "細"],
  ["终", "終"], ["结", "結"], ["给", "給"], ["统", "統"], ["继", "繼"], ["续", "續"],
  ["维", "維"], ["综", "綜"], ["绿", "綠"], ["网", "網"], ["罗", "羅"], ["联", "聯"],
  ["职", "職"], ["听", "聽"], ["胜", "勝"], ["胶", "膠"], ["节", "節"], ["苏", "蘇"],
  ["营", "營"], ["药", "藥"], ["蓝", "藍"], ["号", "號"], ["补", "補"], ["装", "裝"],
  ["视", "視"], ["观", "觀"], ["规", "規"], ["计", "計"], ["订", "訂"], ["认", "認"],
  ["讨", "討"], ["训", "訓"], ["议", "議"], ["记", "記"], ["讲", "講"], ["许", "許"],
  ["论", "論"], ["设", "設"], ["访", "訪"], ["证", "證"], ["评", "評"], ["识", "識"],
  ["词", "詞"], ["译", "譯"], ["试", "試"], ["诗", "詩"], ["诚", "誠"], ["详", "詳"],
  ["误", "誤"], ["请", "請"], ["诸", "諸"], ["诺", "諾"], ["课", "課"], ["调", "調"],
  ["谈", "談"], ["谋", "謀"], ["谢", "謝"], ["谨", "謹"], ["贝", "貝"], ["负", "負"],
  ["财", "財"], ["责", "責"], ["贤", "賢"], ["败", "敗"], ["货", "貨"], ["质", "質"],
  ["购", "購"], ["费", "費"], ["贴", "貼"], ["贵", "貴"], ["贷", "貸"], ["贸", "貿"],
  ["资", "資"], ["赛", "賽"], ["赞", "讚"], ["赶", "趕"], ["跃", "躍"], ["转", "轉"],
  ["轮", "輪"], ["软", "軟"], ["轻", "輕"], ["载", "載"], ["较", "較"], ["辅", "輔"],
  ["辆", "輛"], ["辈", "輩"], ["辉", "輝"], ["达", "達"], ["迁", "遷"], ["远", "遠"],
  ["违", "違"], ["连", "連"], ["迟", "遲"], ["适", "適"], ["选", "選"], ["遗", "遺"],
  ["邓", "鄧"], ["邻", "鄰"], ["郁", "鬱"], ["郑", "鄭"], ["释", "釋"], ["钟", "鐘"],
  ["钢", "鋼"], ["钱", "錢"], ["铁", "鐵"], ["错", "錯"], ["锦", "錦"], ["镇", "鎮"],
  ["镜", "鏡"], ["闪", "閃"], ["闭", "閉"], ["闲", "閒"], ["闻", "聞"], ["阅", "閱"],
  ["队", "隊"], ["阳", "陽"], ["阴", "陰"], ["阵", "陣"], ["阶", "階"], ["际", "際"],
  ["陆", "陸"], ["陈", "陳"], ["险", "險"], ["随", "隨"], ["隐", "隱"], ["难", "難"],
  ["雾", "霧"], ["静", "靜"], ["页", "頁"], ["顶", "頂"], ["项", "項"], ["顺", "順"],
  ["须", "須"], ["顽", "頑"], ["顾", "顧"], ["顿", "頓"], ["预", "預"], ["领", "領"],
  ["颇", "頗"], ["频", "頻"], ["颗", "顆"], ["颜", "顏"], ["愿", "願"], ["饭", "飯"],
  ["饮", "飲"], ["饰", "飾"], ["馆", "館"], ["驱", "驅"], ["验", "驗"], ["骑", "騎"],
  ["骗", "騙"], ["鲜", "鮮"], ["鸡", "雞"], ["鸣", "鳴"], ["麦", "麥"], ["黄", "黃"],
  ["点", "點"], ["齐", "齊"], ["齿", "齒"], ["龄", "齡"],
];

const S2T_MAP = new Map<string, string>(S2T_PAIRS);
const T2S_MAP = new Map<string, string>(S2T_PAIRS.map(([s, t]) => [t, s]));

const TW_PHRASES: [string, string][] = [
  ["軟件", "軟體"], ["硬件", "硬體"], ["網絡", "網路"], ["信息", "資訊"],
  ["數據", "資料"], ["程序", "程式"], ["用戶", "使用者"], ["視頻", "影片"],
];

const HK_PHRASES: [string, string][] = [
  ["裡面", "裏面"], ["軟體", "軟件"], ["資訊", "資訊"],
];

const ORIGINAL_TEXT_CACHE = new WeakMap<Text, string>();

function convertZhString(
  input: string,
  mode: "none" | "s2t" | "t2s" | "s2tw" | "s2hk",
): string {
  if (mode === "none") return input;
  const map = mode === "t2s" ? T2S_MAP : S2T_MAP;
  let out = "";
  for (const ch of input) {
    out += map.get(ch) ?? ch;
  }
  if (mode === "s2tw") {
    for (const [from, to] of TW_PHRASES) {
      if (out.includes(from)) out = out.split(from).join(to);
    }
  } else if (mode === "s2hk") {
    for (const [from, to] of HK_PHRASES) {
      if (out.includes(from)) out = out.split(from).join(to);
    }
  }
  return out;
}

function shouldSkipAidsElement(el: Element | null, root: HTMLElement): boolean {
  let cur: Element | null = el;
  while (cur && cur !== root) {
    const tag = cur.tagName;
    if (
      tag === "SCRIPT" ||
      tag === "STYLE" ||
      tag === "CODE" ||
      tag === "PRE" ||
      tag === "SVG" ||
      tag === "MATH" ||
      tag === "RUBY" ||
      tag === "RT" ||
      tag === "RP"
    ) {
      return true;
    }
    if (
      cur.classList.contains("hr-text-rule-replace") ||
      cur.classList.contains("hr-text-rule-delete")
    ) {
      return true;
    }
    cur = cur.parentElement;
  }
  return false;
}

/**
 * Reverts ALL visual DOM decorations injected by the Reading Aids pipeline cleanly
 * back to pristine text nodes so `highlightEngine.ts` offsets remain 100% invariant.
 */
export function revertReadingAidsPipeline(root: HTMLElement): void {
  // Unwrap all reading-aid spans (bionic, text-color, text-rules)
  const wrapped = root.querySelectorAll(
    ".hr-bionic-word, .hr-bionic-bold, .hr-text-color, .hr-text-rule-replace, .hr-text-rule-delete, .hr-text-rule-highlight",
  );
  wrapped.forEach((el) => {
    const parent = el.parentNode;
    if (!parent) return;
    while (el.firstChild) {
      parent.insertBefore(el.firstChild, el);
    }
    parent.removeChild(el);
  });

  // Restore any S2T/T2S converted text nodes from WeakMap before normalizing
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let cur = walker.nextNode() as Text | null;
  while (cur) {
    const orig = ORIGINAL_TEXT_CACHE.get(cur);
    if (orig !== undefined) {
      cur.nodeValue = orig;
      ORIGINAL_TEXT_CACHE.delete(cur);
    }
    cur = walker.nextNode() as Text | null;
  }

  root.normalize();
}

/**
 * Stage 1: Chinese S2T/T2S (text-node-only; preserves DOM structure).
 */
export function applyZhConvertStage(
  root: HTMLElement,
  mode: "none" | "s2t" | "t2s" | "s2tw" | "s2hk",
): void {
  if (mode === "none") return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let cur = walker.nextNode() as Text | null;
  while (cur) {
    if (!shouldSkipAidsElement(cur.parentElement, root)) {
      const val = cur.nodeValue ?? "";
      if (val.length > 0) {
        const converted = convertZhString(val, mode);
        if (converted !== val) {
          if (!ORIGINAL_TEXT_CACHE.has(cur)) {
            ORIGINAL_TEXT_CACHE.set(cur, val);
          }
          cur.nodeValue = converted;
        }
      }
    }
    cur = walker.nextNode() as Text | null;
  }
}

/**
 * Stage 2: Text Replacement / Deletion / Highlight Rules.
 * - Strictly enforces `book_id` scoping (`rule.book_id == null || rule.book_id === bookId`).
 * - Wraps regex compilation in `try/catch` so invalid user patterns never crash the reader.
 * - Uses CSS `font-size: 0` + `data-replacement` (`::after`) so original text stays intact for copy/anchors!
 */
export function applyTextRulesStage(
  root: HTMLElement,
  rules: TextRule[],
  bookId: string,
): void {
  const activeRules = rules.filter(
    (r) =>
      r.enabled &&
      !r.deleted_at &&
      r.pattern.length > 0 &&
      (!r.book_id || r.book_id === bookId),
  );
  if (activeRules.length === 0) return;

  const compiled: { rule: TextRule; regex: RegExp }[] = [];
  for (const rule of activeRules) {
    try {
      const flags = rule.case_sensitive ? "g" : "gi";
      const src = rule.is_regex
        ? rule.pattern
        : rule.pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      compiled.push({ rule, regex: new RegExp(src, flags) });
    } catch {
      // Skip malformed regex safely
    }
  }
  if (compiled.length === 0) return;

  for (const { rule, regex } of compiled) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    let cur = walker.nextNode() as Text | null;
    while (cur) {
      if (!shouldSkipAidsElement(cur.parentElement, root)) {
        nodes.push(cur);
      }
      cur = walker.nextNode() as Text | null;
    }

    for (const node of nodes) {
      const text = node.nodeValue ?? "";
      regex.lastIndex = 0;
      if (!regex.test(text)) continue;
      regex.lastIndex = 0;

      const frag = document.createDocumentFragment();
      let lastIdx = 0;
      let match: RegExpExecArray | null = regex.exec(text);
      let guard = 0;

      while (match && guard < 500) {
        guard += 1;
        if (match[0].length === 0) {
          regex.lastIndex += 1;
          match = regex.exec(text);
          continue;
        }
        if (match.index > lastIdx) {
          frag.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
        }

        const span = document.createElement("span");
        span.textContent = match[0];
        if (rule.action === "delete") {
          span.className = "hr-text-rule-delete";
        } else if (rule.action === "replace") {
          span.className = "hr-text-rule-replace";
          span.setAttribute("data-replacement", rule.replacement);
        } else {
          span.className = "hr-text-rule-highlight";
          if (rule.highlight_color) {
            span.style.backgroundColor = rule.highlight_color;
          }
        }
        frag.appendChild(span);

        lastIdx = match.index + match[0].length;
        match = regex.exec(text);
      }

      if (lastIdx < text.length) {
        frag.appendChild(document.createTextNode(text.slice(lastIdx)));
      }
      node.parentNode?.replaceChild(frag, node);
    }
  }
}

/**
 * Stage 4: Semantic Text Coloring (6 Unicode categories + custom word groups).
 * - Uses `codePointAt` for safe surrogate-pair handling.
 * - Detects Latin-dominant prose (`>= 90%` Latin letters) and automatically disables
 *   the `latin` category to prevent rainbow-coloring entire English/Indonesian novels!
 */
export function applyTextColorStage(
  root: HTMLElement,
  config: TextColorConfig,
): void {
  if (!config.enabled) return;

  const fullSample = (root.textContent ?? "").slice(0, 6000);
  let letterCount = 0;
  let latinCount = 0;
  for (const ch of fullSample) {
    const cp = ch.codePointAt(0) ?? 0;
    const isAsciiLetter =
      (cp >= 0x41 && cp <= 0x5a) || (cp >= 0x61 && cp <= 0x7a);
    const isLatinExt = cp >= 0xc0 && cp <= 0x24f;
    const isCjk =
      (cp >= 0x4e00 && cp <= 0x9fff) ||
      (cp >= 0x3040 && cp <= 0x30ff) ||
      (cp >= 0xac00 && cp <= 0xd7af);
    if (isAsciiLetter || isLatinExt) {
      latinCount += 1;
      letterCount += 1;
    } else if (isCjk) {
      letterCount += 1;
    }
  }
  const isLatinDominant = letterCount > 0 && latinCount / letterCount >= 0.9;
  const effectiveLatin = config.latin && !isLatinDominant;

  const patterns: { regex: RegExp; color: string; cls: string }[] = [];

  // Custom word groups first (highest priority)
  for (const group of config.word_groups) {
    if (!group.enabled || group.words.length === 0) continue;
    const escaped = group.words
      .map((w) => w.trim())
      .filter(Boolean)
      .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    if (escaped.length === 0) continue;
    const src = group.whole_word
      ? `\\b(${escaped.join("|")})\\b`
      : `(${escaped.join("|")})`;
    try {
      patterns.push({
        regex: new RegExp(src, "gi"),
        color: group.color_hex,
        cls: "hr-text-color",
      });
    } catch {
      // Ignore bad pattern
    }
  }

  if (config.quoted) {
    patterns.push({
      regex: /(“[^”]{1,220}”|"[^"\n]{1,220}"|「[^」]{1,220}」|『[^』]{1,220}』)/g,
      color: "var(--hr-amber)",
      cls: "hr-text-color",
    });
  }
  if (config.bracketed) {
    patterns.push({
      regex: /(\([^)\n]{1,120}\)|\[[^\]\n]{1,120}\]|（[^）]{1,120}）|【[^】]{1,120}】)/g,
      color: "var(--hr-purple)",
      cls: "hr-text-color",
    });
  }
  if (config.number) {
    patterns.push({
      regex: /(\b\d+(?:[.,]\d+)?%?\b)/g,
      color: "var(--hr-accent)",
      cls: "hr-text-color",
    });
  }
  if (effectiveLatin) {
    patterns.push({
      regex: /(\b[A-Za-z][A-Za-z0-9'-]{1,}\b)/g,
      color: "var(--hr-green)",
      cls: "hr-text-color",
    });
  }
  if (config.punctuation) {
    patterns.push({
      regex: /([.,;:!?—–…、。，；：！？])/g,
      color: "var(--hr-text-muted)",
      cls: "hr-text-color",
    });
  }
  if (config.symbol) {
    patterns.push({
      regex: /([$€£¥%+=<>@#&*^~|\\/]+)/g,
      color: "var(--hr-red)",
      cls: "hr-text-color",
    });
  }

  if (patterns.length === 0) return;

  for (const pat of patterns) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    let cur = walker.nextNode() as Text | null;
    while (cur) {
      if (
        !shouldSkipAidsElement(cur.parentElement, root) &&
        !cur.parentElement?.classList.contains("hr-text-color")
      ) {
        nodes.push(cur);
      }
      cur = walker.nextNode() as Text | null;
    }

    for (const node of nodes) {
      const text = node.nodeValue ?? "";
      pat.regex.lastIndex = 0;
      if (!pat.regex.test(text)) continue;
      pat.regex.lastIndex = 0;

      const frag = document.createDocumentFragment();
      let lastIdx = 0;
      let match: RegExpExecArray | null = pat.regex.exec(text);
      let guard = 0;
      while (match && guard < 400) {
        guard += 1;
        if (match[0].length === 0) {
          pat.regex.lastIndex += 1;
          match = pat.regex.exec(text);
          continue;
        }
        if (match.index > lastIdx) {
          frag.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
        }
        const span = document.createElement("span");
        span.className = pat.cls;
        span.style.color = pat.color;
        span.textContent = match[0];
        frag.appendChild(span);
        lastIdx = match.index + match[0].length;
        match = pat.regex.exec(text);
      }
      if (lastIdx < text.length) {
        frag.appendChild(document.createTextNode(text.slice(lastIdx)));
      }
      node.parentNode?.replaceChild(frag, node);
    }
  }
}

/**
 * Stage 5: Bionic Reading (executed LAST in the pipeline).
 * - Bolds the leading fixation stem of non-CJK alphabetic words (>= 2 letters).
 * - Skips `<pre>`, `<code>`, `<ruby>`, `<svg>`, `<math>`, and `.hr-text-rule-*`.
 */
export function applyBionicReadingStage(
  root: HTMLElement,
  enabled: boolean,
): void {
  if (!enabled) return;

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  let cur = walker.nextNode() as Text | null;
  while (cur) {
    if (
      !shouldSkipAidsElement(cur.parentElement, root) &&
      !cur.parentElement?.classList.contains("hr-bionic-bold")
    ) {
      const val = cur.nodeValue ?? "";
      if (/[A-Za-zÀ-ÖØ-öø-ÿ]{2,}/.test(val)) {
        nodes.push(cur);
      }
    }
    cur = walker.nextNode() as Text | null;
  }

  const wordRegex = /([A-Za-zÀ-ÖØ-öø-ÿ]{2,})/g;

  for (const node of nodes) {
    const text = node.nodeValue ?? "";
    wordRegex.lastIndex = 0;
    const frag = document.createDocumentFragment();
    let lastIdx = 0;
    let match: RegExpExecArray | null = wordRegex.exec(text);

    while (match) {
      if (match.index > lastIdx) {
        frag.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
      }
      const word = match[0];
      const boldLen =
        word.length <= 3
          ? 1
          : word.length <= 6
            ? 2
            : Math.min(Math.ceil(word.length * 0.42), 6);

      const boldSpan = document.createElement("span");
      boldSpan.className = "hr-bionic-bold";
      boldSpan.textContent = word.slice(0, boldLen);
      frag.appendChild(boldSpan);

      const rest = word.slice(boldLen);
      if (rest.length > 0) {
        frag.appendChild(document.createTextNode(rest));
      }

      lastIdx = match.index + word.length;
      match = wordRegex.exec(text);
    }

    if (lastIdx < text.length) {
      frag.appendChild(document.createTextNode(text.slice(lastIdx)));
    }
    node.parentNode?.replaceChild(frag, node);
  }
}

/**
 * Full 5-stage Anti-Drift Pipeline coordinator:
 * 1. Revert prior visual wrappers cleanly
 * 2. Stage 1: zh-convert
 * 3. Stage 2: textRules
 * 4. Stage 3: caller runs `applyHighlights()` via `CSS.highlights`
 * 5. Stage 4: textColor
 * 6. Stage 5: bionic
 */
export function runReadingAidsPipeline(opts: {
  proseRoot: HTMLElement;
  bookId: string;
  zhConvert: "none" | "s2t" | "t2s" | "s2tw" | "s2hk";
  textRules: TextRule[];
  textColor: TextColorConfig;
  bionicReading: boolean;
  onApplyHighlightsStage: () => void;
}): void {
  const {
    proseRoot,
    bookId,
    zhConvert,
    textRules,
    textColor,
    bionicReading,
    onApplyHighlightsStage,
  } = opts;

  revertReadingAidsPipeline(proseRoot);
  applyZhConvertStage(proseRoot, zhConvert);
  applyTextRulesStage(proseRoot, textRules, bookId);
  applyTextColorStage(proseRoot, textColor);
  applyBionicReadingStage(proseRoot, bionicReading);
  // Apply zero-DOM CSS.highlights LAST on the stabilized TextNodes so
  // TextColor/Bionic span wrappers (which preserve exact UTF-16 character order)
  // never collapse live highlight Ranges!
  onApplyHighlightsStage();
}

// ============================================================================
// RSVP Speed Reading Tokenizer + ORP Focal Index + Punctuation Multipliers
// ============================================================================

export interface RsvpToken {
  word: string;
  blockIndex: number;
  orpIndex: number;
  delayMultiplier: number;
  isSentenceStart: boolean;
}

export function computeOrpIndex(word: string): number {
  const cleanLen = Array.from(word.replace(/[^\p{L}\p{N}]/gu, "")).length;
  const len = cleanLen > 0 ? cleanLen : Array.from(word).length;
  if (len <= 3) return 0;
  if (len <= 6) return 1;
  if (len <= 9) return 2;
  if (len <= 13) return 3;
  return 4;
}

export function extractRsvpTokensFromProse(proseRoot: HTMLElement): {
  tokens: RsvpToken[];
  blocks: HTMLElement[];
} {
  const rawBlocks = Array.from(
    proseRoot.querySelectorAll<HTMLElement>(
      "p, h1, h2, h3, h4, h5, h6, li, blockquote, pre",
    ),
  ).filter((el) => (el.textContent ?? "").trim().length > 0);

  const blocks = rawBlocks.length > 0 ? rawBlocks : [proseRoot];
  const tokens: RsvpToken[] = [];

  type SegmenterCtor = new (
    locale: string,
    opts: { granularity: "word" },
  ) => { segment: (s: string) => Iterable<{ segment: string; isWordLike?: boolean }> };

  const IntlSegmenter = (Intl as unknown as { Segmenter?: SegmenterCtor })
    .Segmenter;
  const cjkSegmenter = IntlSegmenter
    ? new IntlSegmenter("zh", { granularity: "word" })
    : null;

  blocks.forEach((block, blockIndex) => {
    const text = (block.textContent ?? "").replace(/\s+/g, " ").trim();
    if (!text) return;

    let isNextSentenceStart = true;
    const rawParts = text.split(" ");

    for (const part of rawParts) {
      if (!part) continue;
      // If part contains CJK/Japanese/Thai without spaces, segment into readable words
      if (
        cjkSegmenter &&
        /[\u3040-\u30ff\u4e00-\u9fff\u0e00-\u0e7f]/.test(part) &&
        part.length > 4
      ) {
        let buffer = "";
        for (const seg of cjkSegmenter.segment(part)) {
          const s = seg.segment;
          if (!s.trim()) continue;
          if (/^[.,!?;:，。！？；：、”’」』）】]+$/.test(s)) {
            buffer += s;
            if (buffer) {
              tokens.push(makeRsvpToken(buffer, blockIndex, isNextSentenceStart));
              isNextSentenceStart = /[.!?。！？]$/.test(buffer);
              buffer = "";
            }
          } else {
            if (buffer) {
              tokens.push(makeRsvpToken(buffer, blockIndex, isNextSentenceStart));
              isNextSentenceStart = /[.!?。！？]$/.test(buffer);
            }
            buffer = s;
          }
        }
        if (buffer) {
          tokens.push(makeRsvpToken(buffer, blockIndex, isNextSentenceStart));
          isNextSentenceStart = /[.!?。！？]$/.test(buffer);
        }
      } else {
        tokens.push(makeRsvpToken(part, blockIndex, isNextSentenceStart));
        isNextSentenceStart = /[.!?。！？]["”’»)]*$/.test(part);
      }
    }
  });

  return { tokens, blocks };
}

function makeRsvpToken(
  word: string,
  blockIndex: number,
  isSentenceStart: boolean,
): RsvpToken {
  let delayMultiplier = 1.0;
  if (/[.!?。！？]["”’»)]*$/.test(word)) {
    delayMultiplier = 2.0;
  } else if (/[,;:，；：、]["”’»)]*$/.test(word)) {
    delayMultiplier = 1.45;
  } else if (word.length >= 11) {
    delayMultiplier = 1.3;
  }
  return {
    word,
    blockIndex,
    orpIndex: computeOrpIndex(word),
    delayMultiplier,
    isSentenceStart,
  };
}

// ============================================================================
// Stepped Visual Line Clusterer for Reading Ruler
// ============================================================================

export interface VisualLineBand {
  top: number;
  bottom: number;
  height: number;
}

export function collectVisibleVisualLines(
  proseRoot: HTMLElement,
  stageEl: HTMLElement,
): VisualLineBand[] {
  const stageRect = stageEl.getBoundingClientRect();
  const walker = document.createTreeWalker(proseRoot, NodeFilter.SHOW_TEXT);
  const rawBands: { top: number; bottom: number }[] = [];

  let cur = walker.nextNode() as Text | null;
  while (cur) {
    if ((cur.nodeValue ?? "").trim().length > 0) {
      const range = document.createRange();
      range.selectNodeContents(cur);
      const rects = range.getClientRects();
      for (let i = 0; i < rects.length; i++) {
        const r = rects[i];
        if (r.height < 4 || r.width < 2) continue;
        if (
          r.right < stageRect.left ||
          r.left > stageRect.right ||
          r.bottom < stageRect.top ||
          r.top > stageRect.bottom
        ) {
          continue;
        }
        rawBands.push({
          top: r.top - stageRect.top,
          bottom: r.bottom - stageRect.top,
        });
      }
    }
    cur = walker.nextNode() as Text | null;
  }

  rawBands.sort((a, b) => a.top - b.top);
  const lines: VisualLineBand[] = [];
  for (const b of rawBands) {
    const last = lines[lines.length - 1];
    // Cluster overlapping rects on the same line: rect.top < last.bottom - 2
    if (last && b.top < last.bottom - 2) {
      last.top = Math.min(last.top, b.top);
      last.bottom = Math.max(last.bottom, b.bottom);
      last.height = last.bottom - last.top;
    } else {
      lines.push({ top: b.top, bottom: b.bottom, height: b.bottom - b.top });
    }
  }
  return lines;
}
