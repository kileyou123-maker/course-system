// Session-scoped async work: stale UI callbacks cannot act on a different account.
export function createSessionGate(readToken) {
  let current = null;
  let writer = null;
  return {
    get current() { return current; },
    activate(token) {
      current = token ? Object.freeze({ token }) : null;
      writer = null;
      return current;
    },
    valid(session) {
      return !!session && current === session && readToken() === session.token;
    },
    acquire(session) {
      if (!this.valid(session) || writer) return null;
      const lease = {};
      writer = lease;
      return {
        valid: () => this.valid(session) && writer === lease,
        release: () => { if (writer === lease) writer = null; }
      };
    }
  };
}

const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const text = value => typeof value === "string" || typeof value === "number" ? String(value) : "";
const number = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;

// Required identity fields must exist. Optional fields from legacy upstream may be null.
export function normalizeCourse(row) {
  if (!isRecord(row) || (typeof row.id !== "number" && typeof row.id !== "string") || !text(row.code).trim())
    throw new Error("Invalid course response");
  const result = { ...row };
  if (/^\d+$/.test(text(row.id)) && Number.isSafeInteger(Number(row.id))) result.id = Number(row.id);
  for (const key of ["code","semester","department","name_zh","name_en","category","teacher_name","teacher_en","periods","room","tags","syllabus_summary_zh","syllabus_summary_en","restriction_note_zh","restriction_note_en","exemption_note_zh","exemption_note_en"])
    result[key] = text(row[key]);
  result.credits = Math.max(0, number(row.credits));
  result.weekday = number(row.weekday);
  result.period_mask = number(row.period_mask);
  result.programs = Array.isArray(row.programs) ? row.programs.filter(isRecord).map(p => ({ ...p, code: text(p.code), name: text(p.name), name_en: text(p.name_en) })) : [];
  result.teacher = isRecord(row.teacher) ? Object.fromEntries(Object.entries(row.teacher).map(([k,v])=>[k,text(v)])) : null;
  result.eligibility = isRecord(row.eligibility) ? { ...row.eligibility, reason_zh: text(row.eligibility.reason_zh), reason_en: text(row.eligibility.reason_en) } : null;
  return result;
}

export function normalizeSchedule(data) {
  if (!Array.isArray(data?.items)) throw new Error("Invalid course response");
  return data.items.map(normalizeCourse);
}

export function normalizeCompletion(data) {
  const codes = Array.isArray(data?.completed_courses) ? [...new Set(data.completed_courses.map(text).filter(Boolean))] : [];
  const details = Array.isArray(data?.completed_course_details) ? data.completed_course_details.filter(isRecord).filter(x=>text(x.code).trim()).map(x=>normalizeCourse({...x,id:text(x.code)})) : [];
  return { codes, details };
}

export function normalizeAccount(user) {
  if (!isRecord(user) || !text(user.username).trim() || typeof user.role !== "string" || !user.role.trim())
    throw new Error("Invalid account response");
  const { codes, details } = normalizeCompletion(user);
  return { ...user, username: text(user.username), name: text(user.name) || text(user.username), department: text(user.department), grade: number(user.grade), completed_courses: codes, completed_course_details: details };
}

export function validateAdminCourse(row) {
  if (!isRecord(row)) throw new Error("Invalid course form");
  for (const key of ["code", "name_zh", "teacher_name"]) if (!text(row[key]).trim()) throw new Error("Course code, name and instructor are required");
  if (row.semester !== undefined && !/^\d{3}[12]$/.test(text(row.semester).trim())) throw new Error("Invalid semester");
  if (row.credits !== undefined && (row.credits === "" || !Number.isInteger(Number(row.credits)) || Number(row.credits)<0 || Number(row.credits)>30)) throw new Error("Invalid credits");
  for (const key of ["weekday","min_grade","grade"]) if (row[key] !== undefined && (row[key] === "" || !Number.isInteger(Number(row[key])) || Number(row[key])<1 || Number(row[key])>7)) throw new Error("Invalid weekday or grade");
  if (row.periods !== undefined) {
    const periods = text(row.periods).split(",").map(x=>x.trim());
    if (!periods.every(x=>/^(?:[1-9]|1[0-4])$/.test(x)) || new Set(periods).size !== periods.length) throw new Error("Invalid or duplicate periods");
  }
  return row;
}

export function parseImport(input) {
  let data;
  try { data = JSON.parse(input); } catch { throw new Error("Invalid JSON"); }
  const rows = Array.isArray(data) ? data : data?.courses;
  if (!Array.isArray(rows) || !rows.length) throw new Error("Import requires a nonempty course array");
  for (let i=0;i<rows.length;i++) {
    try { validateAdminCourse(rows[i]); }
    catch (error) { throw new Error("Import row " + (i+1) + ": " + error.message); }
  }
  return rows;
}
