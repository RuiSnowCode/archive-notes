/* ═══════════════════════════════════════════════════════════════════
   档案学全资源 2.0 — Catalogue interface
   Vanilla JavaScript. No dependencies, no network calls, no tracking.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";

  const DATA = window.ARCHIVE_DATA;
  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));
  const REDUCED_MOTION = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const PAGE_SIZE = 24;
  const SAVED_KEY = "archive2_saved_v1";

  if (!DATA || !Array.isArray(DATA.items)) {
    const main = $("#main");
    if (main) {
      main.innerHTML =
        '<div style="padding:160px 32px;max-width:720px;margin:0 auto;font-family:sans-serif;line-height:1.8">' +
        "<h1>馆藏数据没有加载</h1><p>请确认 assets/data/library.js 与页面在同一目录结构中，或重新运行构建脚本。</p></div>";
    }
    return;
  }
  const IS_NOTES = DATA.edition === "notes";

  /* ─────────────────────────── helpers ─────────────────────────── */

  const ESC_MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ESC_MAP[ch]);
  }
  function attr(value) { return esc(value); }
  function formatBytes(bytes) {
    if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(2) + " GB";
    if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + " MB";
    if (bytes >= 1024) return Math.round(bytes / 1024) + " KB";
    return bytes + " B";
  }

  const ITEMS = DATA.items.map((item) => Object.assign({}, item, { _num: parseInt(item.id, 10) || 0 }));
  const ITEM_MAP = new Map(ITEMS.map((item) => [item.id, item]));
  const MODULE_MAP = new Map(DATA.modules.map((m) => [m.id, m]));
  const KIND_ORDER = Object.keys(DATA.kinds);

  /* ─────────────────────── editorial course taxonomy ────────────────── */

  const TRACK_META = {
    core: { label: "档案学核心", color: "#b95038", dot: "#f0a28a", en: "ARCHIVAL CORE", cardClass: "notes-core", blurb: "从档案学概论到文献编纂、专门档案与科技档案，搭起学科的基本骨架。" },
    data: { label: "信息与数据", color: "#2b7068", dot: "#84c9bd", en: "INFORMATION & DATA", cardClass: "notes-data", blurb: "信息管理、数据库与数据科学——理解信息如何被组织、检索与利用。" },
    general: { label: "管理与通识", color: "#a77a32", dot: "#e4c385", en: "MANAGEMENT & GENERAL", cardClass: "notes-general", blurb: "管理学、公文写作与通识课程，把方法与更宽的视野带进笔记。" },
  };
  const COURSE_TRACKS = [
    { id: "all", label: "全部课程" },
    { id: "core", label: "档案学核心" },
    { id: "data", label: "信息与数据" },
    { id: "general", label: "管理与通识" },
  ];
  const COURSE_ORDER = [
    ["档案学概论", "core"],
    ["档案管理学", "core"],
    ["档案文献编纂学", "core"],
    ["专门档案管理", "core"],
    ["科技档案管理学", "core"],
    ["电子文件管理", "core"],
    ["档案信息化建设", "core"],
    ["中外档案事业史", "core"],
    ["保密技术理论与实践", "core"],
    ["公共文化服务", "core"],
    ["信息管理概论", "data"],
    ["数据库原理及应用", "data"],
    ["数据科学导论", "data"],
    ["管理统计学", "data"],
    ["文科数学与统计初步", "data"],
    ["程序设计", "data"],
    ["AI赋能图书情报与档案管理", "data"],
    ["管理学原理", "general"],
    ["公文写作与管理", "general"],
    ["大学生创新创业教育", "general"],
    ["大学生心理健康教育", "general"],
    ["军事理论", "general"],
    ["毛泽东思想和中国特色社会主义理论体系概论", "general"],
  ];
  const COURSE_META = {};
  COURSE_ORDER.forEach(([name, track]) => { COURSE_META[name] = { track }; });
  COURSE_META["AI赋能图书情报与档案管理"].short = "AI赋能图情档";
  COURSE_META["毛泽东思想和中国特色社会主义理论体系概论"].short = "毛概";
  COURSE_META["电子文件管理"].coverId = "097";

  const COURSE_FALLBACK = {
    "AI赋能图书情报与档案管理": {
      tone: "teal",
      glyph: "AI",
      title: "AI 赋能<br>图情与档案",
      sub: "AIGC · 8 UNITS · 8 FILES",
      index: "01",
    },
    "文科数学与统计初步": {
      tone: "amber",
      glyph: "∑",
      title: "文科数学<br>与统计初步",
      sub: "MATH · STAT · 1 FILE",
      index: "05",
    },
    "管理统计学": {
      tone: "coral",
      glyph: "σ",
      title: "管理统计学",
      sub: "STATISTICS · 16 FILES",
      index: "04",
    },
    "程序设计": {
      tone: "indigo",
      glyph: "{ }",
      title: "程序设计<br>Python",
      sub: "CODE · EXAMS · 6 FILES",
      index: "06",
    },
  };

  function courseDisplay(name) {
    return (COURSE_META[name] && COURSE_META[name].short) || name;
  }

  function trackOfItem(item) {
    if (item.module !== "courses") return null;
    return (COURSE_META[item.collection] && COURSE_META[item.collection].track) || "general";
  }

  function buildCourses() {
    const seen = new Set();
    const result = [];
    COURSE_ORDER.forEach(([name, track]) => {
      const direct = ITEMS.filter((item) => item.module === "courses" && item.collection === name);
      if (!direct.length) return;
      seen.add(name);
      const notes = direct.filter((item) => item.kind === "notes");
      let coverItem = notes.find((item) => item.hasCover) || null;
      const overrideId = COURSE_META[name].coverId;
      if (overrideId && ITEM_MAP.has(overrideId) && ITEM_MAP.get(overrideId).hasCover) coverItem = ITEM_MAP.get(overrideId);
      result.push({
        name,
        short: courseDisplay(name),
        track,
        count: direct.length,
        notes: notes.length,
        pages: direct.reduce((sum, item) => sum + (item.pages || 0), 0),
        coverItem,
        fallback: COURSE_FALLBACK[name] || null,
        items: direct,
      });
    });
    // Include any newly-added course not yet in the editorial order.
    Array.from(new Set(ITEMS.filter((item) => item.module === "courses" && !seen.has(item.collection)).map((item) => item.collection))).forEach((name) => {
      const direct = ITEMS.filter((item) => item.module === "courses" && item.collection === name);
      const notes = direct.filter((item) => item.kind === "notes");
      result.push({ name, short: name, track: "general", count: direct.length, notes: notes.length, pages: direct.reduce((sum, item) => sum + (item.pages || 0), 0), coverItem: notes[0] || null, fallback: null, items: direct });
    });
    return result;
  }
  const COURSES = buildCourses();

  /* ─────────────────────────── application state ───────────────────── */

  const state = {
    module: "all",
    kind: "all",
    course: null,
    q: "",
    sort: "catalogue",
    savedOnly: false,
    view: "grid",
    limit: PAGE_SIZE,
    courseTrack: "all",
    trackFilter: "all",
  };
  let savedIds = new Set();
  try {
    const rawSaved = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
    if (Array.isArray(rawSaved)) savedIds = new Set(rawSaved.filter((id) => ITEM_MAP.has(id)));
  } catch (err) { savedIds = new Set(); }
  function persistSaved() {
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(Array.from(savedIds))); } catch (err) { /* file:// or private mode: memory-only */ }
  }

  /* ─────────────────────────── shared bits ─────────────────────────── */

  const SVG = {
    arrowUpRight: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"></path></svg>',
    arrowRight: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"></path></svg>',
    download: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"></path></svg>',
    bookmark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4.5h11v15L12 16l-5.5 3.5z"></path></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"></path></svg>',
    cover: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3.5" width="14" height="17" rx="2"></rect><path d="M9 8h6M9 12h4"></path></svg>',
    reader: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5c3-.6 5.4-.1 8 1.6 2.6-1.7 5-2.2 8-1.6v13c-3-.6-5.4-.1-8 1.5-2.6-1.6-5-2.1-8-1.5zM12 7.1v12.9"></path></svg>',
    external: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 16 16 8M9 8h7v7"></path></svg>',
  };

  function fileUrl(item) { return "files/" + item.id + "." + item.ext; }
  function toneClass(item) { return "tone-" + item.module; }

  function pageSummary(item, short) {
    if (item.ext === "pdf" && item.pages) return short ? "PDF · " + item.pages + " 页" : item.pages + " 页";
    if (item.ext === "pptx" && item.pages) return short ? "PPTX · " + item.pages + " 页" : item.pages + " 页";
    return short ? item.format : "";
  }

  /* ─────────────────────────── generated covers ─────────────────────── */

  function generatedCover(item) {
    const fg = item.formatGroup || "other";
    const glyphs = { word: "W", excel: "X", ppt: "P", pdf: "PDF", data: "DB", video: "▶", image: "IMG", other: "DOC" };
    const types = { word: "WORD DOCUMENT", excel: "SPREADSHEET", ppt: "PRESENTATION", pdf: "PDF DOCUMENT", data: "DATABASE FILE", video: "VIDEO FILE", image: "IMAGE FILE", other: "DOCUMENT" };
    const glyph = glyphs[fg] || "DOC";
    const typeLabel = types[fg] || "DOCUMENT";
    return (
      '<div class="generated-cover gc-' + esc(fg) + '" aria-hidden="true">' +
        '<div class="gc-top"><span>档案学全资源 · 2.0</span><span>' + esc(item.id) + "</span></div>" +
        '<div class="gc-middle"><span class="gc-glyph">' + glyph + '</span><span class="gc-type">' + typeLabel + "</span></div>" +
        '<div class="gc-title' + (item.title.length > 18 ? " is-long" : "") + '">' + esc(item.title) + "</div>" +
        '<div class="gc-bottom"><span>' + esc(item.kindLabel) + "</span><span>" + esc(item.format) + "</span></div>" +
      "</div>"
    );
  }

  function coverThumb(item) {
    if (item.hasCover) {
      return '<img src="assets/covers/' + encodeURIComponent(item.id) + '.webp" alt="" loading="lazy" decoding="async">';
    }
    return generatedCover(item);
  }

  /* ─────────────────────────── collections ─────────────────────────── */

  function collectionMeta(module) {
    const list = ITEMS.filter((item) => item.module === module.id);
    const bytes = list.reduce((sum, item) => sum + item.size, 0);
    if (module.id === "courses") {
      return { count: list.length, detail: COURSES.length + " 门课程<br>" + list.filter((i) => i.kind === "notes").length + " 份个人笔记" };
    }
    const groups = new Set(list.map((item) => item.collection)).size;
    return { count: list.length, detail: groups + " 个主题<br>" + formatBytes(bytes) };
  }

  function renderCollections() {
    const root = $("#collectionGrid");
    if (!root) return;
    if (IS_NOTES) {
      root.innerHTML = ["core", "data", "general"].map((trackId, index) => {
        const meta = TRACK_META[trackId];
        const list = ITEMS.filter((item) => trackOfItem(item) === trackId);
        if (!list.length) return "";
        const pages = list.reduce((sum, item) => sum + (item.pages || 0), 0);
        const courseCount = new Set(list.map((item) => item.collection)).size;
        const number = String(index + 1).padStart(2, "0");
        let fan = "";
        if (trackId === "core") {
          const fanItems = ["094", "090", "009"].map((id) => ITEM_MAP.get(id)).filter((item) => item && item.hasCover);
          if (fanItems.length) {
            fan = '<div class="collection-card__fan" aria-hidden="true">' + fanItems.map((item, i) =>
              '<div class="fan-card fan-card--' + (i + 1) + '"><img src="assets/covers/' + item.id + '.webp" alt=""></div>'
            ).join("") + "</div>";
          }
        }
        return (
          '<a class="collection-card collection-card--' + meta.cardClass + '" href="#library" data-track="' + trackId + '" aria-label="查看' + esc(meta.label) + "的 " + list.length + ' 份个人笔记">' +
            '<div class="collection-card__top">' +
              '<span class="collection-card__index">' + number + "</span>" +
              '<span class="collection-card__en">' + esc(meta.en) + "</span>" +
              '<span class="collection-card__arrow" aria-hidden="true">' + SVG.arrowUpRight + "</span>" +
            "</div>" +
            '<div class="collection-card__body"><h3>' + esc(meta.label) + "</h3><p>" + esc(meta.blurb) + "</p></div>" +
            '<div class="collection-card__foot">' +
              '<div class="collection-card__count"><strong>' + list.length + '</strong><span>份笔记</span></div>' +
              '<div class="collection-card__foot-meta">' + courseCount + " 门课程<br>" + pages + " 页笔记</div>" +
            "</div>" +
            '<span class="collection-card__watermark" aria-hidden="true">' + number + "</span>" +
            fan +
          "</a>"
        );
      }).join("");
      return;
    }
    root.innerHTML = DATA.modules.map((module) => {
      const meta = collectionMeta(module);
      const isCourses = module.id === "courses";
      let fan = "";
      if (isCourses) {
        const fanIds = ["094", "090", "009"];
        const fanItems = fanIds.map((id) => ITEM_MAP.get(id)).filter((item) => item && item.hasCover);
        if (fanItems.length) {
          fan = '<div class="collection-card__fan" aria-hidden="true">' + fanItems.map((item, i) =>
            '<div class="fan-card fan-card--' + (i + 1) + '"><img src="assets/covers/' + item.id + '.webp" alt=""></div>'
          ).join("") + "</div>";
        }
      }
      return (
        '<a class="collection-card collection-card--' + module.id + '" href="#library" data-collection="' + module.id + '" aria-label="查看' + esc(module.name) + "馆藏，共 " + meta.count + ' 份文件">' +
          '<div class="collection-card__top">' +
            '<span class="collection-card__index">' + esc(module.index) + "</span>" +
            '<span class="collection-card__en">' + esc(module.en) + "</span>" +
            '<span class="collection-card__arrow" aria-hidden="true">' + SVG.arrowUpRight + "</span>" +
          "</div>" +
          '<div class="collection-card__body"><h3>' + esc(module.name) + "</h3><p>" + esc(module.blurb) + "</p></div>" +
          '<div class="collection-card__foot">' +
            '<div class="collection-card__count"><strong>' + meta.count + '</strong><span>份文件</span></div>' +
            '<div class="collection-card__foot-meta">' + meta.detail + "</div>" +
          "</div>" +
          '<span class="collection-card__watermark" aria-hidden="true">' + esc(module.index) + "</span>" +
          fan +
        "</a>"
      );
    }).join("");
  }

  /* ─────────────────────────── course index ────────────────────────── */

  function courseArtHtml(course) {
    const fb = course.fallback;
    if (!fb) {
      return '<div class="course-art course-art--teal"><div class="course-art__top"><span>COURSE FILE</span><span>ARCHIVE</span></div><div class="course-art__glyph">档</div><div class="course-art__bottom"><strong>' + esc(course.short) + "</strong><small>ARCHIVAL STUDIES · 2.0</small></div></div>";
    }
    return (
      '<div class="course-art course-art--' + fb.tone + '" aria-hidden="true">' +
        '<div class="course-art__top"><span>COURSE FILE</span><span>' + esc(fb.index) + "</span></div>" +
        '<div class="course-art__glyph">' + fb.glyph + "</div>" +
        '<div class="course-art__bottom"><strong>' + fb.title + "</strong><small>" + esc(fb.sub) + "</small></div>" +
      "</div>"
    );
  }

  function renderCourseTabs() {
    const root = $("#courseTabs");
    if (!root) return;
    root.innerHTML = COURSE_TRACKS.map((track) => {
      const count = track.id === "all" ? COURSES.length : COURSES.filter((c) => c.track === track.id).length;
      const active = state.courseTrack === track.id;
      const label = IS_NOTES && track.id === "all" ? "全部笔记" : track.label;
      return '<button class="course-tab' + (active ? " is-active" : "") + '" type="button" role="tab" aria-selected="' + active + '" data-course-track="' + track.id + '">' + esc(label) + "<small>" + count + "</small></button>";
    }).join("");
  }

  function renderCourseGrid() {
    const root = $("#courseGrid");
    if (!root) return;
    const list = state.courseTrack === "all" ? COURSES : COURSES.filter((c) => c.track === state.courseTrack);
    root.innerHTML = list.map((course, index) => {
      const meta = TRACK_META[course.track] || TRACK_META.general;
      const cover = course.coverItem
        ? '<img src="assets/covers/' + encodeURIComponent(course.coverItem.id) + '.webp" alt="' + attr(course.name) + ' 课程封面预览" loading="lazy" decoding="async">'
        : courseArtHtml(course);
      const countLabel = IS_NOTES ? course.pages + " 页" : (course.count + " 份" + (course.notes ? '<em>· ' + course.notes + " 笔记</em>" : ""));
      const subMeta = IS_NOTES ? "个人笔记" : (course.notes ? "含个人笔记" : "课件与练习");
      const ariaLabel = IS_NOTES
        ? "查看课程 " + course.name + " 的个人笔记，共 " + course.pages + " 页"
        : "查看课程 " + course.name + "，共 " + course.count + " 份资料";
      const fullName = course.short !== course.name ? '<span class="course-card__full">' + esc(course.name) + "</span>" : "";
      return (
        '<a class="course-card" href="#library" data-course="' + attr(course.name) + '" style="--course-i:' + index + ";--track-color:" + meta.color + '" aria-label="' + attr(ariaLabel) + '">' +
          '<div class="course-card__cover">' + cover +
            '<span class="course-card__badge">' + countLabel + "</span>" +
            '<span class="course-card__arrow" aria-hidden="true">' + SVG.arrowUpRight + "</span>" +
          "</div>" +
          '<div class="course-card__info">' +
            '<div class="course-card__meta"><span>' + esc(meta.label) + "</span><span>" + subMeta + "</span></div>" +
            '<h3 class="course-card__name">' + esc(course.short) + "</h3>" + fullName +
          "</div>" +
        "</a>"
      );
    }).join("");
  }

  /* ─────────────────────────── library filters ─────────────────────── */

  function moduleCount(id) { return id === "all" ? ITEMS.length : ITEMS.filter((item) => item.module === id).length; }
  function kindCount(id) { return id === "all" ? ITEMS.length : ITEMS.filter((item) => item.kind === id).length; }
  function trackCount(id) { return id === "all" ? ITEMS.length : ITEMS.filter((item) => trackOfItem(item) === id).length; }

  function buildFilters() {
    const moduleRoot = $("#moduleFilters");
    const kindRoot = $("#kindFilters");
    if (IS_NOTES) {
      if (moduleRoot) {
        moduleRoot.innerHTML =
          '<button class="chip" type="button" data-track-filter="all" aria-pressed="false">全部方向 <span class="chip__count">' + ITEMS.length + "</span></button>" +
          ["core", "data", "general"].map((trackId) => {
            const meta = TRACK_META[trackId];
            return '<button class="chip" type="button" data-track-filter="' + trackId + '" aria-pressed="false"><i class="chip__dot" style="--tone-dot:' + meta.dot + '"></i>' + esc(meta.label) + ' <span class="chip__count">' + trackCount(trackId) + "</span></button>";
          }).join("");
      }
      if (kindRoot) {
        kindRoot.innerHTML = "";
        const row = kindRoot.closest(".filter-row");
        if (row) row.hidden = true;
      }
      return;
    }
    if (moduleRoot) {
      moduleRoot.innerHTML =
        '<button class="chip" type="button" data-module-filter="all" aria-pressed="false">全部馆藏 <span class="chip__count">' + ITEMS.length + "</span></button>" +
        DATA.modules.map((m) =>
          '<button class="chip" type="button" data-module-filter="' + m.id + '" aria-pressed="false"><i class="chip__dot"></i>' + esc(m.name) + ' <span class="chip__count">' + moduleCount(m.id) + "</span></button>"
        ).join("");
    }
    if (kindRoot) {
      kindRoot.innerHTML =
        '<button class="chip" type="button" data-kind-filter="all" aria-pressed="false">全部类型 <span class="chip__count">' + ITEMS.length + "</span></button>" +
        KIND_ORDER.map((k) =>
          '<button class="chip" type="button" data-kind-filter="' + k + '" aria-pressed="false">' + esc(DATA.kinds[k].label) + ' <span class="chip__count">' + kindCount(k) + "</span></button>"
        ).join("");
    }
  }

  function syncControls() {
    $$("[data-track-filter]").forEach((btn) => {
      const active = btn.dataset.trackFilter === state.trackFilter;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    $$("[data-module-filter]").forEach((btn) => {
      const active = btn.dataset.moduleFilter === state.module;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    $$("[data-kind-filter]").forEach((btn) => {
      const active = btn.dataset.kindFilter === state.kind;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    const savedToggle = $("#savedToggle");
    if (savedToggle) savedToggle.setAttribute("aria-pressed", String(state.savedOnly));
    const savedCount = $("#savedCount");
    if (savedCount) savedCount.textContent = String(savedIds.size);
    const clear = $("#searchClear");
    const search = $("#searchInput");
    if (clear && search) clear.hidden = search.value.length === 0;
    if (search && search.value !== state.q) search.value = state.q;
    const sort = $("#sortSelect");
    if (sort && sort.value !== state.sort) sort.value = state.sort;
    $$(".view-switch [data-view]").forEach((btn) => {
      const active = btn.dataset.view === state.view;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    const grid = $("#resourceGrid");
    if (grid) grid.dataset.view = state.view;
  }

  /* ─────────────────────────── filter / sort ───────────────────────── */

  function enrichSearch(item) {
    if (item._search) return item._search;
    const mod = MODULE_MAP.get(item.module);
    const aliases = [item.title, item.name, item.collection, courseDisplay(item.collection), item.subgroup, item.kindLabel, item.format, item.ext, mod ? mod.name : "", (item.tags || []).join(" "), (item.path || []).join(" ")].join(" ").toLowerCase();
    let synonyms = "";
    if (item.kind === "practice") synonyms += " 习题 练习 试题 考试 测验 真题";
    if (item.kind === "slides") synonyms += " 课件 讲义 幻灯 演示文稿";
    if (item.kind === "notes") synonyms += " 学习笔记 复习 知识点";
    if (item.kind === "template") synonyms += " 模板 表格 填写";
    if (item.kind === "guide") synonyms += " 指南 规章 规定 制度 通知 手册";
    if (item.kind === "report") synonyms += " 报告 数据 名单 信息 汇总";
    if (item.formatGroup === "ppt") synonyms += " ppt pptx 课件 演示";
    if (item.formatGroup === "word") synonyms += " doc docx 文档";
    if (item.formatGroup === "excel") synonyms += " xls xlsx 表格";
    item._search = aliases + synonyms;
    return item._search;
  }

  function getFiltered() {
    const tokens = state.q.toLowerCase().split(/\s+/).filter(Boolean);
    return ITEMS.filter((item) => {
      if (state.module !== "all" && item.module !== state.module) return false;
      if (state.kind !== "all" && item.kind !== state.kind) return false;
      if (IS_NOTES && state.trackFilter !== "all" && trackOfItem(item) !== state.trackFilter) return false;
      if (state.course && item.collection !== state.course) return false;
      if (state.savedOnly && !savedIds.has(item.id)) return false;
      if (tokens.length) {
        const hay = enrichSearch(item);
        for (let i = 0; i < tokens.length; i++) if (!hay.includes(tokens[i])) return false;
      }
      return true;
    });
  }

  function relevance(item, tokens) {
    if (!tokens.length) return 0;
    const title = (item.title + " " + item.collection).toLowerCase();
    const tags = (item.tags || []).join(" ").toLowerCase();
    let score = 0;
    tokens.forEach((token) => {
      if (title.startsWith(token)) score += 14;
      else if (title.includes(token)) score += 10;
      if (tags.includes(token)) score += 3;
      if (item.name.toLowerCase().includes(token)) score += 4;
      if (courseDisplay(item.collection).toLowerCase().includes(token)) score += 4;
    });
    return score;
  }

  function sortedResults(list) {
    const copy = list.slice();
    const tokens = state.q.toLowerCase().split(/\s+/).filter(Boolean);
    if (state.sort === "size-desc") copy.sort((a, b) => b.size - a.size || a._num - b._num);
    else if (state.sort === "size-asc") copy.sort((a, b) => a.size - b.size || a._num - b._num);
    else if (state.sort === "title") copy.sort((a, b) => a.title.localeCompare(b.title, "zh-Hans-CN") || a._num - b._num);
    else if (tokens.length) copy.sort((a, b) => relevance(b, tokens) - relevance(a, tokens) || a._num - b._num);
    else copy.sort((a, b) => a._num - b._num);
    return copy;
  }

  /* ─────────────────────────── resource cards ──────────────────────── */

  function resourceCardHtml(item, index) {
    const mod = MODULE_MAP.get(item.module);
    const saved = savedIds.has(item.id);
    const privacyFlag = (item.flags || []).some((flag) => flag.type === "privacy");
    const imageOrCover = coverThumb(item);
    const flagBadge = privacyFlag ? '<span class="review-badge">发布前需处理</span>' : "";
    const flagText = privacyFlag ? '<span class="flag-text">待处理</span>' : "";
    return (
      '<article class="resource-card tone-' + esc(item.module) + '" style="--card-i:' + Math.min(index, 15) + '">' +
        '<div class="resource-card__cover">' + imageOrCover +
          '<span class="format-badge">' + esc(item.format) + "</span>" + flagBadge +
          '<button class="save-btn' + (saved ? " is-saved" : "") + '" type="button" data-save="' + item.id + '" aria-pressed="' + saved + '" aria-label="' + (saved ? "取消收藏" : "收藏") + "《" + attr(item.title) + '》" title="' + (saved ? "取消收藏" : "加入收藏") + '">' + SVG.bookmark + "</button>" +
        "</div>" +
        '<div class="resource-card__body">' +
          '<div class="resource-card__overline"><span class="kind-label">' + esc(item.kindLabel) + '</span><span class="dot"></span><span>' + esc(courseDisplay(item.collection)) + "</span>" + flagText + "</div>" +
          '<h3 class="resource-card__title">' + esc(item.title) + "</h3>" +
          '<div class="resource-card__meta"><span>' + esc(pageSummary(item, true)) + "</span><span>" + esc(formatBytes(item.size)) + "</span></div>" +
        "</div>" +
        '<button class="resource-card__hit" type="button" data-open="' + item.id + '" aria-label="查看《' + attr(item.title) + '》详情"></button>' +
      "</article>"
    );
  }

  function renderLibrary() {
    const grid = $("#resourceGrid");
    if (!grid) return;
    const filtered = getFiltered();
    const sorted = sortedResults(filtered);
    const visible = sorted.slice(0, state.limit);
    syncControls();
    grid.dataset.view = state.view;
    grid.hidden = sorted.length === 0;
    grid.innerHTML = visible.map(resourceCardHtml).join("");

    const unit = IS_NOTES ? "份笔记" : "份馆藏";
    const summary = $("#resultsSummary");
    if (summary) summary.innerHTML = "共找到 <strong>" + sorted.length + "</strong> " + unit;

    const activeRoot = $("#activeFilters");
    const hasAny = state.module !== "all" || state.kind !== "all" || state.trackFilter !== "all" || state.course || state.q || state.savedOnly;
    let activeHtml = "";
    if (state.course) {
      activeHtml += '<span class="active-filter">课程：' + esc(courseDisplay(state.course)) + '<button type="button" data-clear-course aria-label="移除课程筛选">' + SVG.x + "</button></span>";
    }
    if (hasAny) activeHtml += '<button class="clear-filters" type="button" data-clear-all>清除全部筛选</button>';
    if (activeRoot) activeRoot.innerHTML = activeHtml;

    const empty = $("#emptyState");
    if (empty) {
      empty.hidden = sorted.length !== 0;
      const heading = $("h3", empty);
      const copy = $("p", empty);
      if (state.savedOnly && savedIds.size === 0) {
        if (heading) heading.textContent = "收藏夹还是空的";
        if (copy) copy.textContent = IS_NOTES ? "在笔记卡片右上角点一下书签，想再回来看的笔记就会留在这里。" : "在馆藏卡片右上角点一下书签，想再回来看的资料就会留在这里。";
      } else if (state.savedOnly) {
        if (heading) heading.textContent = "收藏里没有符合条件的资料";
        if (copy) copy.textContent = "换一个关键词，或放宽一点筛选条件，再翻一翻。";
      } else {
        if (heading) heading.textContent = "这一格暂时是空的";
        if (copy) copy.textContent = "换一个关键词，或放宽一点筛选条件，再翻一翻。";
      }
    }

    const loadWrap = $("#loadMoreWrap");
    const loadButton = $("#loadMore");
    const loadHint = $("#loadHint");
    if (loadWrap && loadButton && loadHint) {
      loadWrap.hidden = sorted.length === 0;
      const allShown = visible.length >= sorted.length;
      loadButton.hidden = allShown;
      loadHint.textContent = allShown ? "已显示全部 " + sorted.length + " " + unit : "已显示 " + visible.length + " / " + sorted.length + " " + unit;
    }
  }

  function resetPagingAndRender() {
    state.limit = PAGE_SIZE;
    renderLibrary();
  }

  function clearAllFilters() {
    state.module = "all";
    state.kind = "all";
    state.trackFilter = "all";
    state.course = null;
    state.q = "";
    state.savedOnly = false;
    state.sort = "catalogue";
    state.limit = PAGE_SIZE;
    const search = $("#searchInput");
    if (search) search.value = "";
    renderLibrary();
  }

  function scrollToLibrary() {
    const library = $("#library");
    if (!library) return;
    library.scrollIntoView({ behavior: REDUCED_MOTION ? "auto" : "smooth", block: "start" });
  }

  function openCollection(moduleId) {
    state.module = moduleId;
    state.kind = "all";
    state.trackFilter = "all";
    state.course = null;
    state.q = "";
    state.savedOnly = false;
    state.sort = "catalogue";
    state.limit = PAGE_SIZE;
    const search = $("#searchInput");
    if (search) search.value = "";
    renderLibrary();
    closeMobileMenu();
    scrollToLibrary();
  }

  function focusCourse(name) {
    if (!COURSES.some((course) => course.name === name)) return;
    state.module = "courses";
    state.kind = "all";
    state.trackFilter = "all";
    state.course = name;
    state.q = "";
    state.savedOnly = false;
    state.sort = "catalogue";
    state.limit = PAGE_SIZE;
    const search = $("#searchInput");
    if (search) search.value = "";
    renderLibrary();
    closeMobileMenu();
    scrollToLibrary();
  }

  function openTrack(trackId) {
    if (!TRACK_META[trackId]) return;
    state.courseTrack = trackId;
    state.trackFilter = trackId;
    state.module = "all";
    state.kind = "all";
    state.course = null;
    state.q = "";
    state.savedOnly = false;
    state.sort = "catalogue";
    state.limit = PAGE_SIZE;
    const search = $("#searchInput");
    if (search) search.value = "";
    renderCourseTabs();
    renderCourseGrid();
    renderLibrary();
    closeMobileMenu();
    scrollToLibrary();
  }

  function focusSearch() {
    const input = $("#searchInput");
    if (!input) return;
    scrollToLibrary();
    window.setTimeout(() => {
      input.focus({ preventScroll: true });
    }, REDUCED_MOTION ? 30 : 420);
  }

  function syncSearchPlaceholder() {
    const input = $("#searchInput");
    if (!input) return;
    const narrow = window.matchMedia("(max-width: 700px)").matches;
    if (IS_NOTES) {
      input.placeholder = narrow ? "搜索课程、笔记或关键词…" : "搜索课程、文件名或关键词，例如「档案管理」「数据」「笔记」";
    } else {
      input.placeholder = narrow ? "搜索课程、文件或关键词…" : "搜索课程、文件名或关键词，例如「电子文件」「保研」「笔记」";
    }
  }

  /* ─────────────────────────── bookmarking ─────────────────────────── */

  function syncSavedIndicators(id) {
    const isSaved = savedIds.has(id);
    $$('[data-save="' + id + '"]').forEach((btn) => {
      btn.classList.toggle("is-saved", isSaved);
      btn.setAttribute("aria-pressed", String(isSaved));
      const title = btn.closest(".resource-card") ? $(".resource-card__title", btn.closest(".resource-card")) : null;
      const label = title ? title.textContent : "";
      btn.setAttribute("aria-label", (isSaved ? "取消收藏" : "收藏") + "《" + label + "》");
      btn.setAttribute("title", isSaved ? "取消收藏" : "加入收藏");
    });
    const count = $("#savedCount");
    if (count) count.textContent = String(savedIds.size);
  }

  function toggleSaved(id) {
    if (!ITEM_MAP.has(id)) return;
    if (savedIds.has(id)) savedIds.delete(id); else savedIds.add(id);
    persistSaved();
    syncSavedIndicators(id);
    if (state.savedOnly) renderLibrary();
    const item = ITEM_MAP.get(id);
    showToast(savedIds.has(id) ? "已加入收藏" : "已取消收藏");
    return item;
  }

  /* ─────────────────────────── resource modal ──────────────────────── */

  const modal = $("#resourceModal");
  let activeId = null;
  let lastFocused = null;
  let previewMode = "cover";
  let toastTimer = null;

  function showToast(message) {
    const toast = $("#toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("is-visible");
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2400);
  }

  function descriptionFor(item) {
    const pages = item.pages && item.ext === "pdf" ? "，共 " + item.pages + " 页" : "";
    if (item.module === "courses") {
      const course = courseDisplay(item.collection);
      if (item.kind === "notes") return "「" + course + "」课程的个人学习笔记" + pages + "，按原始文件归档，可在线阅读或下载保存。";
      if (item.kind === "slides") return "「" + course + "」课程的课件讲义" + pages + "，按照原始章节顺序整理，方便课前预习与期末回看。";
      if (item.kind === "practice") return "「" + course + "」课程的作业、练习或考试复习资料" + pages + "，用于学完后的巩固与自测。";
      return "「" + course + "」课程的学习资料，按原始文件归档保存。";
    }
    const root = MODULE_MAP.get(item.module);
    const collection = item.collection || (root ? root.name : "");
    if (item.kind === "template") return "与「" + collection + "」相关的表格、模板或填写样例，方便按实际需要取用。";
    if (item.kind === "report") return "围绕「" + collection + "」整理的报告、名录或数据类参考资料，可在站内查看文件信息后按需下载。";
    if (item.kind === "practice") return "「" + collection + "」相关的练习与自测资料，可用于检验对知识点的掌握。";
    return "与「" + collection + "」相关的指南、规章或通知文件，便于随时查阅与核对。";
  }

  function metaRowsFor(item) {
    const mod = MODULE_MAP.get(item.module);
    let formatDetail = item.format;
    if (item.ext === "pdf" && item.pages) formatDetail += " · " + item.pages + " 页";
    else if (item.ext === "pptx" && item.pages) formatDetail += " · " + item.pages + " 页";
    const subject = item.module === "courses" ? courseDisplay(item.collection) : (item.collection + (item.subgroup ? " · " + item.subgroup : ""));
    return [
      ["所在馆藏", mod ? mod.name : item.module],
      ["课程 / 主题", subject],
      ["资源类型", item.kindLabel],
      ["文件格式", formatDetail],
      ["文件大小", formatBytes(item.size)],
      ["馆藏编号", "NO. " + item.id],
    ];
  }

  function noticeFor(item) {
    let out = "";
    const privacy = (item.flags || []).filter((flag) => flag.type === "privacy");
    const rights = (item.flags || []).filter((flag) => flag.type === "rights");
    if (privacy.length) {
      out += '<div class="notice notice--privacy">隐私提醒：' + esc(privacy.map((flag) => flag.note).join("；")) + "。此文件仅保留在完整内览版；公开发布前请将其移除，或先取得相关主体的同意。</div>";
    }
    if (rights.length) {
      out += '<div class="notice notice--rights">版权提示：本文件属于课堂讲义、试题或作业资料，版权归原作者或原机构所有。公开发布前请确认授权；仅限个人学习交流使用。</div>';
    }
    return out;
  }

  function actionsFor(item) {
    const url = fileUrl(item);
    const canOpen = item.formatGroup === "pdf" || item.formatGroup === "image" || item.formatGroup === "video";
    let html = "";
    if (canOpen) {
      const text = item.formatGroup === "pdf" ? "在线阅读原文" : item.formatGroup === "image" ? "查看原图" : "打开视频";
      html += '<a class="btn btn--primary btn--small" href="' + url + '" target="_blank" rel="noopener">' + text + SVG.external + "</a>";
      html += '<a class="btn btn--outline btn--small" href="' + url + '" download="' + attr(item.name) + '">' + SVG.download + "<span>下载文件</span></a>";
    } else {
      html += '<a class="btn btn--primary btn--small" href="' + url + '" download="' + attr(item.name) + '">' + SVG.download + "<span>下载并查看</span></a>";
      if (item.formatGroup === "ppt" && item.hasCover) {
        html += '<span class="modal-actions-note">当前为封面缩略预览</span>';
      }
    }
    return html;
  }

  function previewToolsFor(item) {
    if (item.ext !== "pdf") return "";
    return (
      '<button class="preview-tool' + (previewMode === "cover" ? " is-active" : "") + '" type="button" data-preview="cover" aria-pressed="' + (previewMode === "cover") + '">' + SVG.cover + '<span>封面</span></button>' +
      '<button class="preview-tool' + (previewMode === "reader" ? " is-active" : "") + '" type="button" data-preview="reader" aria-pressed="' + (previewMode === "reader") + '">' + SVG.reader + '<span>直接翻阅</span></button>'
    );
  }

  function stageCover(item) {
    if (item.formatGroup === "video") {
      return '<video class="modal-video" controls preload="metadata" src="' + fileUrl(item) + '">你的浏览器无法直接播放该视频，请使用下方按钮下载后查看。</video>';
    }
    if (item.hasCover) {
      const extra = item.formatGroup === "ppt" ? " modal-cover--thumb" : "";
      return '<img class="modal-cover' + extra + '" src="assets/covers/' + encodeURIComponent(item.id) + '.webp" alt="' + attr(item.title) + ' 封面预览">';
    }
    return generatedCover(item);
  }

  function previewFootFor(item) {
    let left = "";
    let right = "";
    if (item.formatGroup === "pdf") {
      left = item.pages ? "共 " + item.pages + " 页 · 原文件保持原样" : "PDF 文档 · 原文件保持原样";
      right = previewMode === "reader" ? "预览来自浏览器内置 PDF 阅读器" : "点击「直接翻阅」可在站内浏览";
    } else if (item.formatGroup === "ppt") {
      if (item.hasCover) {
        left = (item.pages ? "共 " + item.pages + " 页 · " : "") + "缩略图预览";
        right = "完整内容请下载后查看";
      } else {
        left = "PowerPoint 演示文稿 · 样式封面";
        right = "下载后用 PowerPoint 或兼容软件查看";
      }
    } else if (item.formatGroup === "word") {
      left = "Word 文档 · 站内不渲染正文";
      right = "请下载后用 Word 或兼容软件查看";
    } else if (item.formatGroup === "excel") {
      left = "Excel 表格 · 站内不渲染单元格";
      right = "请下载后用 Excel 或兼容软件查看";
    } else if (item.formatGroup === "image") {
      left = "图片文件 · 上方为压缩预览";
      right = "「查看原图」可打开原始清晰度";
    } else if (item.formatGroup === "video") {
      left = "MP4 视频 · 可在上方直接播放";
      right = "完整原文件可下载保存";
    } else if (item.formatGroup === "data") {
      left = "数据库文件 · 请用 SQL Server 等工具打开";
      right = "站内仅展示文件信息";
    } else {
      left = "原始文件 · 请在下载后打开";
      right = "";
    }
    return "<span>" + esc(left) + '</span><span class="preview-note">' + esc(right) + "</span>";
  }

  function setPreview(item, mode) {
    const stage = $("#modalStage");
    const tools = $("#modalPreviewTools");
    const foot = $("#modalPreviewFoot");
    if (!stage || !tools || !foot) return;
    previewMode = item.ext === "pdf" ? mode : "cover";
    stage.classList.toggle("is-reader", previewMode === "reader");
    if (previewMode === "reader" && item.ext === "pdf") {
      stage.innerHTML = '<iframe class="modal-iframe" title="' + attr(item.title) + ' PDF 阅读器" src="' + fileUrl(item) + '#view=FitH&amp;navpanes=0"></iframe>';
    } else {
      stage.innerHTML = stageCover(item);
    }
    tools.innerHTML = previewToolsFor(item);
    foot.innerHTML = previewFootFor(item);
  }

  function fillModal(item) {
    const mod = MODULE_MAP.get(item.module);
    $("#modalEyebrow").innerHTML = '<span class="modal__id">NO. ' + item.id + "</span><i></i><span>" + esc(mod ? mod.name : "") + "</span><i></i><span>" + esc(item.kindLabel) + "</span>";
    const title = $("#modalTitle");
    title.textContent = item.title;
    title.classList.toggle("is-long", item.title.length > 22);
    $("#modalDesc").textContent = descriptionFor(item);
    $("#modalTags").innerHTML = (item.tags || []).map((tag) => '<span class="modal__tag">' + esc(tag) + "</span>").join("");
    $("#modalMeta").innerHTML = metaRowsFor(item).map((row) => "<div><dt>" + esc(row[0]) + "</dt><dd>" + esc(row[1]) + "</dd></div>").join("");
    $("#modalNotices").innerHTML = noticeFor(item);
    $("#modalPath").textContent = (item.path || []).join(" / ");
    $("#modalActionsMain").innerHTML = actionsFor(item);
    const scroll = $("#modalScroll");
    if (scroll) scroll.scrollTop = 0;
    setPreview(item, "cover");
  }

  function setBackgroundInert(value) {
    [$(".site-header"), $("#main"), $(".site-footer")].forEach((el) => { if (el) el.inert = value; });
  }

  function openResource(id, trigger) {
    const item = ITEM_MAP.get(id);
    if (!item || !modal) return;
    activeId = id;
    lastFocused = trigger || document.activeElement;
    closeMobileMenu();
    fillModal(item);
    modal.hidden = false;
    document.documentElement.classList.add("modal-open");
    document.body.classList.add("modal-open");
    setBackgroundInert(true);
    const dialog = $(".modal__dialog", modal);
    if (dialog) dialog.focus({ preventScroll: true });
  }

  function closeModal() {
    if (!modal || modal.hidden) return;
    const closingId = activeId;
    modal.hidden = true;
    activeId = null;
    previewMode = "cover";
    document.documentElement.classList.remove("modal-open");
    document.body.classList.remove("modal-open");
    setBackgroundInert(false);
    const stage = $("#modalStage");
    if (stage) stage.innerHTML = "";
    let target = lastFocused && document.contains(lastFocused) ? lastFocused : null;
    if (!target && closingId) target = document.querySelector('[data-open="' + closingId + '"]');
    if (target && typeof target.focus === "function") target.focus({ preventScroll: true });
  }

  function focusableInModal() {
    if (!modal) return [];
    return $$('a[href], button:not([disabled]):not([hidden]), select, input, textarea, [tabindex]:not([tabindex="-1"])', modal).filter((el) => el.offsetParent !== null || el === document.activeElement);
  }

  function citationFor(item) {
    const mod = MODULE_MAP.get(item.module);
    const subject = item.module === "courses" ? courseDisplay(item.collection) : (item.collection + (item.subgroup ? "：" + item.subgroup : ""));
    return "《" + item.title + "》[" + item.format + "]．档案学全资源 2.0： " + (mod ? mod.name : "") + "／" + subject + "．馆藏编号 " + item.id + "．2026．";
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (err) { /* fall through to legacy path */ }
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      area.style.top = "0";
      document.body.appendChild(area);
      area.focus();
      area.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(area);
      return ok;
    } catch (err) { return false; }
  }

  /* ─────────────────────────── mobile menu ─────────────────────────── */

  function closeMobileMenu() {
    const nav = $("#mainNav");
    const toggle = $("#menuToggle");
    if (!nav || !toggle) return;
    nav.classList.remove("is-open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "打开导航菜单");
  }

  function toggleMobileMenu() {
    const nav = $("#mainNav");
    const toggle = $("#menuToggle");
    if (!nav || !toggle) return;
    const open = !nav.classList.contains("is-open");
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "关闭导航菜单" : "打开导航菜单");
  }

  /* ─────────────────────────── event wiring ────────────────────────── */

  function updateStats() {
    $$("[data-stat]").forEach((el) => {
      const key = el.dataset.stat;
      if (key === "items") el.textContent = String(ITEMS.length);
      if (key === "courses") el.textContent = String(COURSES.length);
      if (key === "modules") el.textContent = String(DATA.modules.length);
      if (key === "pages") el.textContent = String(ITEMS.reduce((sum, item) => sum + (item.pages || 0), 0));
    });
    $$("[data-edition-label]").forEach((el) => { el.textContent = DATA.editionLabel || "完整内览版"; });
    const desc = document.querySelector('meta[name="description"]');
    if (desc && DATA.edition === "public") {
      desc.setAttribute("content", "档案学全资源 2.0 作品集：4 大主题、23 门课程、207 份可公开展示的学习资料，把课程笔记、科研竞赛、升学就业与校园事务整理成一座可检索的档案馆。");
    }
  }

  function bindEvents() {
    /* Header scroll state and reading progress */
    const header = $("#siteHeader");
    const progress = $("#scrollProgress");
    let ticking = false;
    function onScroll() {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      if (header) header.classList.toggle("is-scrolled", y > 14);
      if (progress) {
        const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        progress.style.transform = "scaleX(" + Math.min(1, y / max).toFixed(4) + ")";
      }
      ticking = false;
    }
    window.addEventListener("scroll", () => {
      if (!ticking) { ticking = true; window.requestAnimationFrame(onScroll); }
    }, { passive: true });
    window.addEventListener("resize", () => { onScroll(); syncSearchPlaceholder(); }, { passive: true });
    onScroll();
    syncSearchPlaceholder();

    /* Mobile navigation */
    const menuToggle = $("#menuToggle");
    const mainNav = $("#mainNav");
    if (menuToggle) menuToggle.addEventListener("click", toggleMobileMenu);
    if (mainNav) {
      mainNav.addEventListener("click", (event) => {
        if (event.target.closest("a")) closeMobileMenu();
      });
    }
    document.addEventListener("click", (event) => {
      if (!mainNav || !mainNav.classList.contains("is-open")) return;
      if (event.target.closest("#mainNav") || event.target.closest("#menuToggle")) return;
      closeMobileMenu();
    });
    window.addEventListener("resize", () => { if (window.innerWidth > 980) closeMobileMenu(); }, { passive: true });

    /* Collections */
    const collectionGrid = $("#collectionGrid");
    if (collectionGrid) {
      collectionGrid.addEventListener("click", (event) => {
        const trackLink = event.target.closest("[data-track]");
        if (trackLink) {
          event.preventDefault();
          openTrack(trackLink.dataset.track);
          return;
        }
        const link = event.target.closest("[data-collection]");
        if (!link) return;
        event.preventDefault();
        openCollection(link.dataset.collection);
      });
    }

    /* Curriculum */
    const tabs = $("#courseTabs");
    if (tabs) {
      tabs.addEventListener("click", (event) => {
        const btn = event.target.closest("[data-course-track]");
        if (!btn) return;
        state.courseTrack = btn.dataset.courseTrack;
        if (IS_NOTES) state.trackFilter = state.courseTrack;
        renderCourseTabs();
        renderCourseGrid();
        if (IS_NOTES) renderLibrary();
        const newActive = $('[data-course-track="' + state.courseTrack + '"]', tabs);
        if (newActive) newActive.focus({ preventScroll: true });
      });
    }
    const courseGrid = $("#courseGrid");
    if (courseGrid) {
      courseGrid.addEventListener("click", (event) => {
        const card = event.target.closest("[data-course]");
        if (!card) return;
        event.preventDefault();
        focusCourse(card.dataset.course);
      });
    }

    /* Library filter chips */
    const moduleFilters = $("#moduleFilters");
    if (moduleFilters) {
      moduleFilters.addEventListener("click", (event) => {
        const trackBtn = event.target.closest("[data-track-filter]");
        if (trackBtn) {
          state.trackFilter = trackBtn.dataset.trackFilter;
          resetPagingAndRender();
          return;
        }
        const btn = event.target.closest("[data-module-filter]");
        if (!btn) return;
        state.module = btn.dataset.moduleFilter;
        state.course = null;
        resetPagingAndRender();
      });
    }
    const kindFilters = $("#kindFilters");
    if (kindFilters) {
      kindFilters.addEventListener("click", (event) => {
        const btn = event.target.closest("[data-kind-filter]");
        if (!btn) return;
        state.kind = btn.dataset.kindFilter;
        resetPagingAndRender();
      });
    }

    /* Search */
    const search = $("#searchInput");
    const searchClear = $("#searchClear");
    if (search) {
      search.addEventListener("input", () => {
        state.q = search.value.trim();
        state.limit = PAGE_SIZE;
        renderLibrary();
      });
      search.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && search.value) {
          event.preventDefault();
          search.value = "";
          state.q = "";
          resetPagingAndRender();
        }
      });
    }
    if (searchClear && search) {
      searchClear.addEventListener("click", () => {
        search.value = "";
        state.q = "";
        resetPagingAndRender();
        search.focus({ preventScroll: true });
      });
    }
    const navSearch = $("#navSearch");
    if (navSearch) navSearch.addEventListener("click", () => { closeMobileMenu(); focusSearch(); });

    const savedToggle = $("#savedToggle");
    if (savedToggle) {
      savedToggle.addEventListener("click", () => {
        state.savedOnly = !state.savedOnly;
        resetPagingAndRender();
      });
    }

    $$(".view-switch [data-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.view = btn.dataset.view;
        const grid = $("#resourceGrid");
        if (grid) grid.dataset.view = state.view;
        syncControls();
      });
    });

    const sort = $("#sortSelect");
    if (sort) sort.addEventListener("change", () => { state.sort = sort.value; resetPagingAndRender(); });

    const loadMore = $("#loadMore");
    if (loadMore) loadMore.addEventListener("click", () => { state.limit += PAGE_SIZE; renderLibrary(); });

    const activeFilters = $("#activeFilters");
    if (activeFilters) {
      activeFilters.addEventListener("click", (event) => {
        if (event.target.closest("[data-clear-course]")) {
          state.course = null;
          resetPagingAndRender();
        } else if (event.target.closest("[data-clear-all]")) {
          clearAllFilters();
        }
      });
    }
    const emptyReset = $("#emptyReset");
    if (emptyReset) emptyReset.addEventListener("click", clearAllFilters);

    /* Library card events (delegated so redraws keep them) */
    const grid = $("#resourceGrid");
    if (grid) {
      grid.addEventListener("click", (event) => {
        const save = event.target.closest("[data-save]");
        if (save) { event.preventDefault(); event.stopPropagation(); toggleSaved(save.dataset.save); return; }
        const open = event.target.closest("[data-open]");
        if (open) openResource(open.dataset.open, open);
      });
    }

    /* Modal */
    if (modal) {
      modal.addEventListener("click", (event) => {
        if (event.target.closest("[data-close-modal]")) { closeModal(); return; }
        const tool = event.target.closest("[data-preview]");
        if (tool && activeId) {
          const item = ITEM_MAP.get(activeId);
          if (item) setPreview(item, tool.dataset.preview);
        }
      });
    }
    const copyBtn = $("#copyCitation");
    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        if (!activeId) return;
        const item = ITEM_MAP.get(activeId);
        if (!item) return;
        const ok = await copyText(citationFor(item));
        showToast(ok ? "引文已复制到剪贴板" : "复制没有成功，请手动选择文字");
      });
    }

    /* Keyboard shortcuts */
    document.addEventListener("keydown", (event) => {
      if (modal && !modal.hidden) {
        if (event.key === "Escape") { event.preventDefault(); closeModal(); return; }
        if (event.key === "Tab") {
          const list = focusableInModal();
          if (!list.length) return;
          const first = list[0];
          const last = list[list.length - 1];
          if (!modal.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
          else if (event.shiftKey && (document.activeElement === first || document.activeElement === $(".modal__dialog", modal))) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }
        return;
      }
      const el = event.target;
      const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
      if (!typing && (event.key === "/" || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k"))) {
        event.preventDefault();
        focusSearch();
      }
      if (event.key === "Escape") {
        if (mainNav && mainNav.classList.contains("is-open")) closeMobileMenu();
      }
    });
  }

  /* ─────────────────────────────── boot ─────────────────────────────── */

  function boot() {
    updateStats();
    renderCollections();
    renderCourseTabs();
    renderCourseGrid();
    buildFilters();
    renderLibrary();
    bindEvents();
    document.documentElement.classList.add("app-ready");
  }

  boot();
})();
