import { normalizeCourse } from "./reliability.js";
// Public read-only catalog helpers. Never include accounts, enrollments,
// schedules, eligibility decisions or database IDs in the bundled preview.
export const EMPTY_RESULT = Object.freeze({ items: [], total: 0, page: 1, totalPages: 1 });
export const CATALOG_VERSION = 1;
export const PUBLIC_CACHE_TTL = 5 * 60 * 1000;
const PUBLIC_TEXT_FIELDS = [
  "code", "semester", "department", "name_zh", "name_en", "category",
  "teacher_name", "teacher_en", "periods", "room",
  "syllabus_summary_zh", "syllabus_summary_en",
  "restriction_note_zh", "restriction_note_en", "exemption_note_zh", "exemption_note_en"
];

export function buildPublicCatalog(seed) {
  if (!Array.isArray(seed?.courses) || !seed.courses.length) throw new Error("Public course seed is missing");
  const courses = [];
  const seen = new Set();
  for (const item of seed.courses) {
    if (!item?.code || !item.semester || !item.name_zh || seen.has(String(item.code))) continue;
    const course = {};
    for (const key of PUBLIC_TEXT_FIELDS) {
      if (item[key] != null && String(item[key]).trim()) course[key] = String(item[key]);
    }
    course.credits = Number(item.credits) || 0;
    course.weekday = Number(item.weekday) || 0;
    // Not a server course ID: preview entries can never be submitted for enrollment.
    course.id = "preview:" + course.code;
    course.previewOnly = true;
    seen.add(course.code);
    courses.push(course);
  }
  if (!courses.length) throw new Error("Public course seed contains no usable records");
  const unique = (field) => [...new Set(courses.map(c => c[field]).filter(Boolean))].sort();
  return {
    version: CATALOG_VERSION,
    meta: {
      semesters: unique("semester").reverse(),
      departments: unique("department"),
      categories: unique("category"),
      // Program memberships are not present authoritatively in the seed file.
      programs: []
    },
    courses
  };
}

export function isPublicCatalog(catalog) {
  return catalog?.version === CATALOG_VERSION &&
    Array.isArray(catalog.courses) && catalog.courses.length > 0 &&
    Array.isArray(catalog.meta?.semesters) && Array.isArray(catalog.meta?.departments) &&
    Array.isArray(catalog.meta?.categories) && Array.isArray(catalog.meta?.programs);
}

export function queryPublicCatalog(catalog, filters) {
  if (!isPublicCatalog(catalog)) return null;
  const keyword = String(filters.keyword || "").trim().toLocaleLowerCase();
  const matches = (field, value) => !value || value === "ALL" || field === String(value);
  const rows = catalog.courses.filter(course =>
    matches(course.semester, filters.semester) &&
    matches(course.department, filters.department) &&
    matches(course.category, filters.category) &&
    (!keyword || ["name_zh", "name_en", "code", "teacher_name", "teacher_en"].some(key =>
      String(course[key] || "").toLocaleLowerCase().includes(keyword)))
  );
  const limit = 10;
  const totalPages = Math.max(1, Math.ceil(rows.length / limit));
  const page = Math.min(totalPages, Math.max(1, Math.floor(Number(filters.page)) || 1));
  return { items: rows.slice((page - 1) * limit, page * limit), total: rows.length, page, limit, totalPages };
}

export function buildCourseQuery(filters, authenticated) {
  const params = new URLSearchParams();
  for (const key of ["semester", "department", "category"]) {
    if (filters[key]) params.set(key, filters[key]);
  }
  if (authenticated) {
    if (filters.grade) params.set("grade", filters.grade);
    if (filters.tag && filters.tag !== "ALL") params.set("tag", filters.tag);
    if (filters.program && filters.program !== "ALL") params.set("program", filters.program);
    if (filters.weekday) params.set("weekday", filters.weekday);
    if (filters.periods?.length) {
      params.set("periods", filters.periods.join(","));
      params.set("matchMode", filters.matchMode || "strict");
    }
    if (filters.hideConflicts) params.set("hideConflicts", "true");
  }
  const keyword = String(filters.keyword || "").trim();
  if (keyword) params.set("keyword", keyword);
  params.set("page", String(Math.max(1, Math.floor(Number(filters.page)) || 1)));
  params.set("limit", "10");
  return params.toString();
}

export function hasAdvancedFilters(filters) {
  return !!(filters.grade || (filters.tag && filters.tag !== "ALL") || (filters.program && filters.program !== "ALL") || filters.weekday || filters.periods?.length || filters.hideConflicts);
}

export function validateCoursePage(data) {
  if (!Array.isArray(data?.items) || !Number.isInteger(data.total) ||
      data.total < 0 || !Number.isInteger(data.totalPages) || data.totalPages < 1 ||
      !Number.isInteger(data.page) || data.page < 1) {
    throw new Error("Invalid course response");
  }
  return { ...data, items: data.items.map(normalizeCourse) };
}

export function validateMeta(data) {
  if (!["semesters", "departments", "categories", "programs"].every(key => Array.isArray(data?.[key]))) {
    throw new Error("Invalid course response");
  }
  if (![data.semesters, data.departments, data.categories].every(arr => arr.every(v => typeof v === "string" && v.trim()))) throw new Error("Invalid course response");
  if (!data.programs.every(v => v && typeof v === "object" && typeof v.code === "string")) throw new Error("Invalid course response");
  return data;
}

// Only public queries can access the snapshot or anonymous in-memory cache.
// The same query key must also match the current session before live rows render.
export function visibleCoursePage({ key, request, authenticated, cached, preview, allowPublicPreview = false }) {
  const current = request?.key === key ? request : null;
  if (current?.status === "ready" && current.data) return { source: "live", data: current.data };
  if (!authenticated && cached) return { source: "cache", data: cached };
  if ((!authenticated || allowPublicPreview) && preview) return { source: "snapshot", data: preview };
  return { source: "none", data: EMPTY_RESULT };
}

export function createPublicCache(maxEntries = 20, ttlMs = PUBLIC_CACHE_TTL, now = Date.now) {
  const cache = new Map();
  return {
    get(key) {
      const entry = cache.get(key);
      if (!entry) return null;
      return now() - entry.at >= ttlMs ? null : entry.data;
    },
    set(key, data) {
      cache.delete(key);
      cache.set(key, { at: now(), data });
      while (cache.size > maxEntries) cache.delete(cache.keys().next().value);
    },
    clear() { cache.clear(); }
  };
}
