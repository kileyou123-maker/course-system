import { useEffect, useMemo, useState, useRef, lazy, Suspense } from "react";
import { apiRequest, getStoredToken, setStoredToken } from "./api.js";
const MaterialWorkspace = lazy(() => import("./MaterialWorkspace.jsx"));
import { MESSAGES } from "./i18n.js";
import { courseName } from "./localization.js";
import { buildCourseQuery, queryPublicCatalog, isPublicCatalog, validateCoursePage, validateMeta, visibleCoursePage, createPublicCache, hasAdvancedFilters } from "./catalog.js";
import { createSessionGate, normalizeAccount, normalizeSchedule, normalizeCompletion, validateAdminCourse, parseImport } from "./reliability.js";
import catalogUrl from "./generated/public-catalog.json?url";

const INITIAL_META = { semesters: ["1151", "1142"], departments: [], categories: [], programs: [] };
let catalogPromise = null;
function loadPublicCatalog() {
  if (!catalogPromise) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    catalogPromise = fetch(catalogUrl, { credentials: "omit", signal: controller.signal })
      .then(res => {
        if (!res.ok) throw new Error("Could not load public catalog");
        return res.json();
      })
      .then(data => {
        if (!isPublicCatalog(data)) throw new Error("Invalid public catalog");
        return data;
      })
      .catch(err => { catalogPromise = null; throw err; })
      .finally(() => clearTimeout(timer));
  }
  return catalogPromise;
}

const PERIODS = Array.from({ length: 14 }, (_, i) => i + 1);
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

const normalizeCourseName = (name) =>
  String(name || "")
    .replace(/（.*?）|\(.*?\)/g, "")
    .trim()
    .toLowerCase();

const AI_PROGRAM_SET = new Set(
  [
    "統計學",
    "研究概論",
    "經濟學",
    "進階統計學應用",
    "健康照護資料分析與決策",
    "統計套裝軟體",
    "資料倉儲",
    "健康照護資料處理",
    "人工智慧",
    "LINUX系統實務",
    "管理數學",
    "資訊與法律",
    "提示工程與商務應用",
    "統計應用與資料分析",
    "程式設計邏輯",
    "品質分析統計應用",
    "SAS基礎資料處理",
    "行動軟體APP設計",
    "SAS應用資料處理",
    "商業智慧",
    "C#.NET程式開發與應用",
    "巨量資料分析工具與應用",
    "雲端運算研討",
    "健康照護物聯網導論",
    "Python程式設計",
    "產業經營績效之大數據分析",
    "機器學習程式設計",
  ].map(normalizeCourseName),
);

const MED_PROGRAM_SET = new Set(
  [
    "醫療資訊概論",
    "組織行為學",
    "健康經濟學",
    "健康保險學",
    "健康政策與策略",
    "健康照護管理學",
    "健康照護品質管理學",
    "健康照護行銷管理學",
    "健康照護財務管理學",
    "健康照護人力資源管理學",
    "專案管理",
    "醫院電腦化實務與應用",
    "健康照護資訊系統",
    "健康照護資料處理",
    "健康照護管理實習",
    "醫療機構見習",
    "科技策略",
    "SAS基礎資料處理",
    "SAS應用資料處理",
    "醫療機構管理實務",
  ].map(normalizeCourseName),
);

export default function App() {
  const [lang, setLang] = useState(() => {
    try { return localStorage.getItem("ntunhs_language") === "en" ? "en" : "zh"; }
    catch { return "zh"; }
  });
  useEffect(() => {
    try { localStorage.setItem("ntunhs_language", lang); }
    catch { /* Ignore storage errors */ }
  }, [lang]);
  const t = MESSAGES[lang];
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem("ntunhs_dark_mode") === "true";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    try {
      localStorage.setItem("ntunhs_dark_mode", String(darkMode));
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  const [activeTab, setActiveTab] = useState("search"); // search | mobile | admin | auth
  const [mobileView, setMobileView] = useState("search"); // search | schedule
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [toast, setToast] = useState(null);

  // Metadata
  const [liveMeta, setLiveMeta] = useState(null);
  const [publicCatalog, setPublicCatalog] = useState(null);
  const meta = liveMeta || publicCatalog?.meta || INITIAL_META;
  const metaRequest = useRef(null);
  const metaLoaded = useRef(false);
  const [sessionError, setSessionError] = useState("");
  const authSerial = useRef(0);
  const authController = useRef(null);
  const authPendingRef = useRef(false);
  const [authPending, setAuthPending] = useState(false);
  const sessionGate = useRef(null);
  if (!sessionGate.current) sessionGate.current = createSessionGate(getStoredToken);
  const session = sessionGate.current.current;
  const scheduleSerial = useRef(0);
  const [scheduleStatus, setScheduleStatus] = useState("idle");
  const [scheduleError, setScheduleError] = useState("");
  const [completionError, setCompletionError] = useState("");

  // Filters
  const [filters, setFilters] = useState({
    semester: "1151",
    department: "ALL",
    category: "ALL",
    grade: "",
    tag: "ALL",
    program: "ALL",
    weekday: "",
    periods: [],
    matchMode: "strict",
    keyword: "",
    hideConflicts: false,
    page: 1,
  });

  // Courses & Schedule
  const [courseRequest, setCourseRequest] = useState(null);
  const courseQuery = useMemo(() => buildCourseQuery(filters, !!user), [filters, user]);
  const courseScope = user ? `account:${user.id ?? user.username}:${authSerial.current}` : "guest";
  const courseKey = `${courseScope}?${courseQuery}`;
  const latestQuery = useRef(null);
  latestQuery.current = { key: courseKey, query: courseQuery, authenticated: !!user };
  const publicCache = useRef(null);
  if (!publicCache.current) publicCache.current = createPublicCache();
  const allowPublicPreview = !!user && !hasAdvancedFilters(filters);
  const previewPage = useMemo(() => (!user || allowPublicPreview) && publicCatalog ? queryPublicCatalog(publicCatalog, filters) : null, [user, allowPublicPreview, publicCatalog, filters]);
  const visiblePage = visibleCoursePage({
    key: courseKey, request: courseRequest, authenticated: !!user,
    cached: user ? null : publicCache.current.get(courseQuery), preview: previewPage, allowPublicPreview
  });
  const courseResult = visiblePage.data;
  const courseSource = visiblePage.source;
  const currentRequest = courseRequest?.key === courseKey ? courseRequest : null;
  const loadingCourses = !currentRequest || currentRequest.status === "loading";
  const courseError = currentRequest?.status === "error" ? currentRequest.error : "";
  const [allSchedule, setSchedule] = useState([]);
  const [planningSemester, setPlanningSemester] = useState("1151");
  const schedule = useMemo(
    () => allSchedule.filter((c) => String(c.semester) === planningSemester),
    [allSchedule, planningSemester],
  );
  const requestSerial = useRef(0);
  const activeCourseRequest = useRef(null);
  const debounceTimer = useRef(null);
  const toastTimer = useRef(null);
  const [busy, setBusy] = useState(false);
  const [completedCourses, setCompletedCourses] = useState([]);
  const [completedCourseDetails, setCompletedCourseDetails] = useState([]);

  // Modals
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [selectedTeacher, setSelectedTeacher] = useState(null);
  const [shareUrl, setShareUrl] = useState("");
  const [sharedView, setSharedView] = useState(null);

  // Auth form
  const [authMode, setAuthMode] = useState("login");
  const [showPassword, setShowPassword] = useState(false);
  const [authForm, setAuthForm] = useState({
    username: "",
    password: "",
    name: "",
    department: "資訊管理系 (22140)",
    grade: 3,
  });

  // Graduation progress manual adjustments & simulation toggle (default: completed courses only)
  const [includePlannedInGrad, setIncludePlannedInGrad] = useState(false);
  const [expandedBars, setExpandedBars] = useState({});
  const toggleBarExpand = (key) =>
    setExpandedBars((prev) => ({ ...prev, [key]: !prev[key] }));
  const [showGradSettings, setShowGradSettings] = useState(false);
  const [gradAssume, setGradAssume] = useState({
    extraProfElective: 0,
    extraGenElective: 0,
    extraCrossDept: 0,
  });

  // Admin form
  const [newCourse, setNewCourse] = useState({
    code: "",
    semester: "1151",
    department: "資訊管理系 (22140)",
    name_zh: "",
    name_en: "",
    credits: 2,
    category: "專業選修(系所)",
    teacher_name: "",
    weekday: 1,
    periods: "3,4",
    room: "F601",
    min_grade: 1,
  });
  const [importJson, setImportJson] = useState("");
  const [editingCourse, setEditingCourse] = useState(null);

  const showToast = (message, type = "info") => {
    setToast({ message, type });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 5500);
  };

  // Load shared schedule if ?share=token is present in URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shareToken = params.get("share");
    if (shareToken) {
      apiRequest(`/api/schedule/shared/${encodeURIComponent(shareToken)}`, { anonymous: true })
        .then((data) => setSharedView({ ...data, items: normalizeSchedule(data) }))
        .catch((err) => showToast(err.message, "error"));
    }
  }, []);

  // Static course data is served by Pages and does not wait for Render.
  const refreshPublicCatalog = () => loadPublicCatalog()
    .then(setPublicCatalog)
    .catch(() => {}); // The live API remains available if the static file fails.

  const refreshMeta = () => {
    if (metaLoaded.current || metaRequest.current) return metaRequest.current;
    metaRequest.current = apiRequest("/api/courses/meta", { anonymous: true, timeoutMs: 90000 })
      .then(validateMeta)
      .then(data => { metaLoaded.current = true; setLiveMeta(data); })
      .catch(() => {})
      .finally(() => { metaRequest.current = null; });
    return metaRequest.current;
  };

  // Invalidate all account-scoped work synchronously, before updating React.
  const resetAccountState = (token = "") => {
    sessionGate.current.activate(token);
    scheduleSerial.current += 1;
    requestSerial.current += 1;
    activeCourseRequest.current?.abort();
    setCourseRequest(null);
    setUser(null);
    setBusy(false);
    setSchedule([]);
    setScheduleStatus("idle");
    setScheduleError("");
    setCompletionError("");
    setCompletedCourses([]);
    setCompletedCourseDetails([]);
    setSelectedCourse(null);
    setSelectedTeacher(null);
    setShareUrl("");
    setEditingCourse(null);
    setImportJson("");
    setNewCourse({code:"",semester:"1151",department:"資訊管理系 (22140)",name_zh:"",name_en:"",credits:2,category:"專業選修(系所)",teacher_name:"",weekday:1,periods:"3,4",room:"F601",min_grade:1});
    setIncludePlannedInGrad(false);
    setShowGradSettings(false);
    setExpandedBars({});
    setGradAssume({extraProfElective: 0, extraGenElective: 0, extraCrossDept: 0});
    setPlanningSemester("1151");
    setShowPassword(false);
    setAuthForm(p => ({ ...p, password: "" }));
  };

  const acceptAccount = (token, account) => {
    resetAccountState(token);
    setUser(account);
    setCompletedCourses(account.completed_courses);
    setCompletedCourseDetails(account.completed_course_details);
    setSessionError("");
  };

  const clearAuthAttempt = () => {
    authSerial.current += 1;
    authController.current?.abort();
    authController.current = null;
    authPendingRef.current = false;
    setAuthPending(false);
    setAuthReady(true);
  };

  const expireSession = (expectedSession) => {
    if (!sessionGate.current.valid(expectedSession)) return;
    clearAuthAttempt();
    setStoredToken("");
    resetAccountState();
    handleResetFilters();
    setSessionError("Session expired; sign in again");
    setActiveTab("auth");
    window.location.hash = "/auth";
  };

  const restoreSession = async () => {
    if (authPendingRef.current) return;
    const serial = ++authSerial.current;
    authController.current?.abort();
    const token = getStoredToken();
    setSessionError("");
    if (!token) { setAuthReady(true); return; }
    const controller = new AbortController();
    authController.current = controller;
    setAuthReady(false);
    try {
      const data = await apiRequest("/api/auth/me", { timeoutMs: 105000, signal: controller.signal });
      if (serial !== authSerial.current || token !== getStoredToken()) return;
      acceptAccount(token, normalizeAccount(data?.user));
    } catch (err) {
      if (serial !== authSerial.current || token !== getStoredToken()) return;
      if ([401, 403, 404].includes(err.status)) {
        setStoredToken("");
        resetAccountState();
        setSessionError("Session expired; sign in again");
      } else setSessionError("Unable to verify saved session");
    } finally {
      if (serial === authSerial.current) {
        authController.current = null;
        setAuthReady(true);
      }
    }
  };

  useEffect(() => {
    refreshPublicCatalog();
    refreshMeta();
    restoreSession();
    const onStorage = event => {
      if (event.key !== "ntunhs_auth_token" && event.key !== null) return;
      clearAuthAttempt();
      resetAccountState();
      handleResetFilters();
      setActiveTab("search");
      window.location.hash = "/search";
      void restoreSession();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      authSerial.current += 1;
      authController.current?.abort();
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const refreshSchedule = async () => {
    if (!user || !sessionGate.current.valid(session)) return false;
    const serial = ++scheduleSerial.current;
    const isCurrent = () => sessionGate.current.valid(session) && serial === scheduleSerial.current;
    setScheduleStatus("loading");
    setScheduleError("");
    try {
      const data = await apiRequest("/api/schedule", { timeoutMs: 120000 });
      if (!isCurrent()) return false;
      setSchedule(normalizeSchedule(data));
      setScheduleStatus("ready");
      return true;
    } catch (err) {
      if (!isCurrent()) return false;
      if (err.status === 401) expireSession(session);
      else { setScheduleStatus("error"); setScheduleError(err.message || "Request failed"); }
      return false;
    }
  };

  useEffect(() => {
    if (user) void refreshSchedule();
  }, [user]);

  // Every private mutation is single-flight and scoped to the account that initiated it.
  const runWrite = async (action, { admin = false, needsSchedule = false } = {}) => {
    if (!user || !sessionGate.current.valid(session)) return false;
    if (admin && user.role !== "admin") return false;
    if (needsSchedule && scheduleStatus !== "ready") {
      showToast("Schedule not ready", "error");
      return false;
    }
    const lease = sessionGate.current.acquire(session);
    if (!lease) return false;
    setBusy(true);
    try {
      return await action(lease.valid);
    } catch (err) {
      if (lease.valid()) {
        if (err.status === 401) expireSession(session);
        else {
          if (needsSchedule && (!err.status || err.status >= 500)) {
            setScheduleStatus("error");
            setScheduleError("Write result uncertain; refresh before retrying");
          }
          showToast(err.message || "Request failed", "error");
        }
      }
      return false;
    } finally {
      if (lease.valid()) setBusy(false);
      lease.release();
    }
  };

  // Abort superseded reads and ignore responses from outdated filters/sessions.
  const fetchCourses = async () => {
    clearTimeout(debounceTimer.current);
    const { key, query, authenticated } = latestQuery.current;
    const token = authenticated ? getStoredToken() : "";
    const serial = ++requestSerial.current;
    activeCourseRequest.current?.abort();
    const controller = new AbortController();
    activeCourseRequest.current = controller;
    setCourseRequest({ key, status: "loading" });
    if (!metaLoaded.current) refreshMeta();
    refreshPublicCatalog();
    const isCurrent = () => serial === requestSerial.current &&
      latestQuery.current.key === key && !controller.signal.aborted &&
      (!authenticated || token === getStoredToken());
    try {
      if (authenticated && !token) throw new Error("Sign in required");
      const data = validateCoursePage(await apiRequest(`/api/courses?${query}`, {
        anonymous: !authenticated,
        signal: controller.signal,
        timeoutMs: authenticated ? 120000 : 105000
      }));
      if (!isCurrent()) return;
      if (!authenticated) publicCache.current.set(query, data);
      if (data.page > data.totalPages) {
        setFilters(prev => ({ ...prev, page: data.totalPages }));
      } else {
        setCourseRequest({ key, status: "ready", data });
      }
      if (!metaLoaded.current) refreshMeta();
    } catch (err) {
      if (isCurrent()) {
        if (authenticated && err.status === 401 && sessionGate.current.valid(session)) expireSession(session);
        else setCourseRequest({ key, status: "error", error: err?.message || "Request failed" });
      }
    }
  };

  useEffect(() => {
    // The derived view rejects mismatched keys immediately, even during debounce.
    debounceTimer.current = setTimeout(fetchCourses, 250);
    return () => {
      clearTimeout(debounceTimer.current);
      requestSerial.current += 1;
      activeCourseRequest.current?.abort();
    };
  }, [courseKey]);

  const togglePeriodFilter = (p) => {
    setFilters((prev) => {
      const exists = prev.periods.includes(p);
      const next = exists
        ? prev.periods.filter((x) => x !== p)
        : [...prev.periods, p].sort((a, b) => a - b);
      return { ...prev, periods: next, page: 1 };
    });
  };

  const handleEmptySlotClick = (weekday, period) => {
    setFilters((prev) => ({
      ...prev,
      semester: planningSemester,
      department: "ALL",
      category: "ALL",
      grade: "",
      tag: "ALL",
      program: "ALL",
      keyword: "",
      weekday: String(weekday),
      periods: [period],
      matchMode: "flexible",
      hideConflicts: true,
      page: 1,
    }));
    setActiveTab("search");
    showToast(
      lang === "zh"
        ? `已自動篩選 ${t.weekdays[weekday]} 第 ${period} 節可選課程`
        : `Filtered courses for ${t.weekdays[weekday]} Period ${period}`,
    );
  };

  const handleResetFilters = () => {
    setFilters({
      semester: "1151",
      department: "ALL",
      category: "ALL",
      grade: "",
      tag: "ALL",
      program: "ALL",
      weekday: "",
      periods: [],
      matchMode: "strict",
      keyword: "",
      hideConflicts: false,
      page: 1,
    });
  };

  const handleAddToSchedule = async (courseId) => {
    if (!user) { showToast(t.loginPrompt, "error"); setActiveTab("auth"); window.location.hash = "/auth"; return false; }
    const addingCourse = courseResult.items.find(c => c.id === courseId);
    if (courseSource !== "live" || !addingCourse || addingCourse.previewOnly) {
      showToast("Wait for live course data before making changes.", "error");
      return false;
    }
    return runWrite(async current => {
      if (allSchedule.some(c => c.id === courseId)) return true;
      if (allSchedule.filter(c => c.semester === addingCourse.semester).reduce((sum,c)=>sum+Number(c.credits),0)+Number(addingCourse.credits)>25) {
        showToast(lang === "zh" ? "這門課會使該學期預排超過25學分，請先調整課表。" : "This course would exceed the 25-credit semester limit.", "error");
        return false;
      }
      await apiRequest("/api/schedule", { method: "POST", body: JSON.stringify({courseId}) });
      if (!current()) return false;
      setPlanningSemester(String(addingCourse.semester));
      const refreshed = await refreshSchedule();
      if (!current()) return false;
      fetchCourses();
      showToast(refreshed ? (lang === "zh" ? "已加入預排課表" : "Added to planned schedule") : "Saved; schedule refresh failed", refreshed ? "success" : "info");
      return true;
    }, {needsSchedule:true});
  };
  const handleRemoveFromSchedule = async courseId => runWrite(async current => {
    if (!allSchedule.some(c => c.id === courseId)) return false;
    await apiRequest(`/api/schedule/${courseId}`, {method:"DELETE"});
    if (!current()) return false;
    const refreshed = await refreshSchedule();
    if (!current()) return false;
    fetchCourses();
    showToast(refreshed ? (lang === "zh" ? "已從預排課表移除" : "Removed from schedule") : "Saved; schedule refresh failed", refreshed ? "success" : "info");
    return true;
  }, {needsSchedule:true});

  const handleShareSchedule = async () => runWrite(async current => {
    const data = await apiRequest("/api/schedule/share", {method:"POST", body:JSON.stringify({semester:planningSemester})});
    if (!current()) return false;
    if (typeof data?.token !== "string" || !data.token) throw new Error("Invalid API response");
    setShareUrl(`${window.location.origin}${import.meta.env.BASE_URL}?share=${encodeURIComponent(data.token)}`);
    return true;
  }, {needsSchedule:true});

  const handleAuthSubmit = async e => {
    e.preventDefault();
    if (authPendingRef.current || !authReady || user) return {ok:false};
    const form = {...authForm, username:authForm.username.trim(), name:authForm.name.trim()};
    if (!form.username || !form.password) return {ok:false,error:"Username and password are required"};
    if (authMode === "register" && (form.username.length<3 || form.password.length<8 || !form.name || !form.department))
      return {ok:false,error:"Check registration fields"};
    authPendingRef.current = true;
    setAuthPending(true);
    const serial = ++authSerial.current;
    setSessionError("");
    try {
      const data = await apiRequest(authMode === "login" ? "/api/auth/login" : "/api/auth/register", {
        method:"POST", anonymous:true, body:JSON.stringify(form), timeoutMs:120000
      });
      if (serial !== authSerial.current) return {ok:false};
      if (typeof data?.token !== "string" || !data.token.trim()) throw new Error("Invalid account response");
      const account = normalizeAccount(data.user);
      setStoredToken(data.token);
      acceptAccount(data.token, account);
      setActiveTab("search");
      window.location.hash = "/search";
      showToast(lang === "zh" ? `歡迎，${account.name}` : `Welcome, ${account.name}`, "success");
      return {ok:true};
    } catch (err) {
      if (serial !== authSerial.current) return {ok:false};
      return {ok:false,error:err.message || "Request failed"};
    } finally {
      if (serial === authSerial.current) {
        authPendingRef.current = false;
        setAuthPending(false);
      }
    }
  };

  const handleLogout = () => {
    clearAuthAttempt();
    setStoredToken("");
    resetAccountState();
    setSessionError("");
    handleResetFilters();
    setActiveTab("search");
    window.location.hash = "/search";
    showToast(lang === "zh" ? "已登出系統" : "Signed out");
  };

  const invalidatePublicCatalogCache = () => {
    publicCache.current.clear();
    metaLoaded.current = false;
    refreshMeta();
  };

  const handleAdminCreate = async e => {
    e.preventDefault();
    return runWrite(async current => {
      validateAdminCourse(newCourse);
      await apiRequest("/api/courses", {method:"POST", body:JSON.stringify(newCourse)});
      if (!current()) return false;
      showToast(lang === "zh" ? "新增課程成功" : "Course created", "success");
      invalidatePublicCatalogCache();
      fetchCourses();
      setNewCourse(p => ({...p,code:"",name_zh:"",name_en:"",teacher_name:""}));
      return true;
    }, {admin:true});
  };
  const handleAdminDelete = async id => runWrite(async current => {
    await apiRequest(`/api/courses/${id}`, {method:"DELETE"});
    if (!current()) return false;
    showToast(lang === "zh" ? "已刪除課程" : "Course deleted", "success");
    invalidatePublicCatalogCache();
    fetchCourses();
    await refreshSchedule();
    return current();
  }, {admin:true});
  const handleAdminUpdate = async e => {
    e.preventDefault();
    if (!editingCourse) return false;
    return runWrite(async current => {
      validateAdminCourse(editingCourse);
      await apiRequest(`/api/courses/${editingCourse.id}`, {method:"PUT",body:JSON.stringify(editingCourse)});
      if (!current()) return false;
      showToast(lang === "zh" ? "更新課程成功" : "Course updated", "success");
      invalidatePublicCatalogCache();
      setEditingCourse(null);
      fetchCourses();
      await refreshSchedule();
      return current();
    }, {admin:true});
  };
  const handleAdminImport = async () => runWrite(async current => {
    const courses = parseImport(importJson);
    const res = await apiRequest("/api/courses/import",{method:"POST",body:JSON.stringify({courses})});
    if (!current()) return false;
    const inserted = Number(res?.inserted);
    if (!Number.isInteger(inserted) || inserted < 0 || inserted > courses.length) throw new Error("Invalid API response");
    showToast(lang === "zh" ? `匯入完成：成功 ${inserted} 筆；未新增 ${courses.length-inserted} 筆` : `Import complete: ${inserted} added; ${courses.length-inserted} not added`, "success");
    invalidatePublicCatalogCache();
    setImportJson("");
    fetchCourses();
    return true;
  }, {admin:true});

  const scheduledIds = useMemo(
    () => new Set(schedule.map((c) => c.id)),
    [schedule],
  );

  const completedCodeSet = useMemo(
    () => new Set(completedCourses.map(String)),
    [completedCourses],
  );

  const isCourseCompleted = (course) => {
    const code = String(course.code || "");
    const baseCode = code.split("_")[0];
    const subjCode = baseCode.length >= 9 ? baseCode.slice(5, 9) : "";
    return (
      completedCodeSet.has(code) ||
      completedCodeSet.has(baseCode) ||
      (subjCode && completedCodeSet.has(subjCode))
    );
  };

  const refreshCompletion = async () => runWrite(async current => {
    const data = await apiRequest("/api/auth/me");
    if (!current()) return false;
    const account = normalizeAccount(data?.user);
    if (account.username !== user.username) throw new Error("Invalid account response");
    setCompletedCourses(account.completed_courses);
    setCompletedCourseDetails(account.completed_course_details);
    setCompletionError("");
    fetchCourses();
    return true;
  });

  const handleToggleCompleted = async (course) => {
    if (!user || !getStoredToken()) { showToast(t.loginPrompt, "error"); return; }
    if (completionError) { showToast("Refresh completion notes before retrying", "error"); return false; }
    if (course.previewOnly || courseSource !== "live") { showToast(lang === "zh" ? "請等待即時課程資料更新後再操作。" : "Wait for live course data before making changes.", "error"); return; }
    const rawCode = String(course.code || "");
    const baseCode = rawCode.split("_")[0];
    const subjCode = baseCode.length >= 9 ? baseCode.slice(5, 9) : "";
    const codeToToggle = completedCodeSet.has(rawCode)
      ? rawCode
      : completedCodeSet.has(baseCode)
        ? baseCode
        : subjCode && completedCodeSet.has(subjCode)
          ? subjCode
          : rawCode;
    if (!codeToToggle) return;

    return runWrite(async current => {
      let res;
      try {
        res = await apiRequest("/api/auth/completed-courses/toggle",{method:"POST",body:JSON.stringify({courseCode:codeToToggle})});
        if (!current()) return false;
        if (!Array.isArray(res?.completed_courses) || typeof res.completed !== "boolean") throw new Error("Invalid API response");
      } catch (err) {
        if (current() && (!err.status || err.status >= 500)) setCompletionError("Refresh completion notes before retrying");
        throw err;
      }
      const {codes,details} = normalizeCompletion(res);
      setCompletedCourses(codes);
      setCompletedCourseDetails(details);
      fetchCourses();
      showToast(res.completed
        ? (lang === "zh" ? `已備註「${course.name_zh}」為已修過` : `Marked "${courseName(course,false)}" as completed`)
        : (lang === "zh" ? `已取消「${course.name_zh}」的已修過備註` : `Unmarked "${courseName(course,false)}"`));
      return true;
    });
  };

  const getScheduleConflict = (course) => {
    if (!course) return null;
    const coursePeriods = new Set(
      String(course.periods || "")
        .split(",")
        .map((s) => Number.parseInt(s.trim(), 10))
        .filter((n) => Number.isInteger(n)),
    );
    return (
      schedule.find((s) => {
        if (
          s.id === course.id ||
          s.semester !== course.semester ||
          s.weekday !== course.weekday
        )
          return false;
        if (
          s.period_mask &&
          course.period_mask &&
          (s.period_mask & course.period_mask) > 0
        ) {
          return true;
        }
        const sPeriods = String(s.periods || "")
          .split(",")
          .map((p) => Number.parseInt(p.trim(), 10));
        return sPeriods.some((p) => coursePeriods.has(p));
      }) || null
    );
  };

  const scheduleStats = useMemo(() => {
    let total = 0;
    let req = 0;
    let elec = 0;
    for (const c of schedule) {
      total += c.credits || 0;
      if (String(c.category).includes("必修")) req += c.credits || 0;
      else elec += c.credits || 0;
    }
    return { total, req, elec, left: Math.max(25 - total, 0) };
  }, [schedule]);

  const gradProgress = useMemo(() => {
    // 113 學年度資管系四技畢業門檻：總學分 128 = 通識必修 28 + 專業必修 62 + 選修 38 (專業選修>=19 + 一般選修19), 跨系/跨域 >=4
    const getEffectiveCredits = (c) => {
      const name = String(c.name_zh || "");
      const cat = String(c.category || "");
      // 體育必修與服務學習為 0 畢業學分
      if (
        (name.includes("體育-") || name === "基本運動素養") &&
        cat.includes("通識必修")
      )
        return 0;
      if (name === "服務學習") return 0;
      return Number(c.credits) || 0;
    };

    const classifyCourse = (c) => {
      const cr = getEffectiveCredits(c);
      const cat = String(c.category || "");
      const name = String(c.name_zh || "");
      const dept = String(c.department || "");
      const tags = String(c.tags || "");
      const isIM = dept.includes("22140");
      let bucket = "genElec";
      if (cat === "通識必修(通識)") bucket = "genReq";
      else if (cat === "專業必修(系所)" && isIM) bucket = "profReq";
      else if (cat === "專業選修(系所)" && isIM) bucket = "profElec";

      const isCross =
        bucket !== "genReq" &&
        bucket !== "profReq" &&
        (tags.includes("跨域") ||
          tags.includes("跨系") ||
          (!isIM && !cat.includes("通識") && !name.includes("國際禮儀")));

      return { cr, bucket, isCross };
    };

    let doneGenReq = 0;
    let doneProfReq = 0;
    let doneProfElec = Number(gradAssume.extraProfElective) || 0;
    let doneGenElec = Number(gradAssume.extraGenElective) || 0;
    let doneCross = Number(gradAssume.extraCrossDept) || 0;
    let doneAiProg = 0;
    let doneMedProg = 0;

    let planGenReq = 0;
    let planProfReq = 0;
    let planProfElec = 0;
    let planGenElec = 0;
    let planCross = 0;
    let planAiProg = 0;
    let planMedProg = 0;

    const lists = {
      all: [],
      genReq: [],
      profReq: [],
      profElec: [],
      genElec: [],
      cross: [],
      aiProg: [],
      medProg: [],
    };

    const pushCourse = (c, isPlanned) => {
      const { cr, bucket, isCross } = classifyCourse(c);
      const norm = normalizeCourseName(c.name_zh);
      const inAi = AI_PROGRAM_SET.has(norm);
      const inMed = MED_PROGRAM_SET.has(norm);
      const item = { code: c.code, name_zh: c.name_zh, name_en: c.name_en, credits: cr, isPlanned };

      lists.all.push(item);
      if (bucket === "genReq") lists.genReq.push(item);
      else if (bucket === "profReq") lists.profReq.push(item);
      else if (bucket === "profElec") lists.profElec.push(item);
      else lists.genElec.push(item);

      if (isCross) lists.cross.push(item);
      if (inAi) lists.aiProg.push(item);
      if (inMed) lists.medProg.push(item);

      return { cr, bucket, isCross, inAi, inMed };
    };

    for (const c of completedCourseDetails) {
      const { cr, bucket, isCross, inAi, inMed } = pushCourse(c, false);
      if (bucket === "genReq") doneGenReq += cr;
      else if (bucket === "profReq") doneProfReq += cr;
      else if (bucket === "profElec") doneProfElec += cr;
      else doneGenElec += cr;
      if (isCross) doneCross += cr;
      if (inAi) doneAiProg += cr;
      if (inMed) doneMedProg += cr;
    }

    for (const c of schedule) {
      if (isCourseCompleted(c)) continue;
      if (!includePlannedInGrad) {
        const { cr, bucket } = classifyCourse(c);
        if (bucket === "genReq") planGenReq += cr;
        else if (bucket === "profReq") planProfReq += cr;
        else if (bucket === "profElec") planProfElec += cr;
        else planGenElec += cr;
        continue;
      }
      const { cr, bucket, isCross, inAi, inMed } = pushCourse(c, true);
      if (bucket === "genReq") planGenReq += cr;
      else if (bucket === "profReq") planProfReq += cr;
      else if (bucket === "profElec") planProfElec += cr;
      else planGenElec += cr;
      if (isCross) planCross += cr;
      if (inAi) planAiProg += cr;
      if (inMed) planMedProg += cr;
    }

    const completedTotal =
      doneGenReq + doneProfReq + doneProfElec + doneGenElec;
    const plannedCredits =
      planGenReq + planProfReq + planProfElec + planGenElec;
    const genReq = doneGenReq + (includePlannedInGrad ? planGenReq : 0);
    const profReq = doneProfReq + (includePlannedInGrad ? planProfReq : 0);
    const profElec = doneProfElec + (includePlannedInGrad ? planProfElec : 0);
    const genElec = doneGenElec + (includePlannedInGrad ? planGenElec : 0);
    const totalElec = profElec + genElec;
    const cross = doneCross + (includePlannedInGrad ? planCross : 0);
    const aiProg = doneAiProg + (includePlannedInGrad ? planAiProg : 0);
    const medProg = doneMedProg + (includePlannedInGrad ? planMedProg : 0);
    const total = completedTotal + (includePlannedInGrad ? plannedCredits : 0);

    return {
      total,
      completedTotal,
      plannedCredits,
      genReq,
      profReq,
      profElec,
      genElec,
      totalElec,
      cross,
      aiProg,
      medProg,
      lists,
    };
  }, [
    completedCourseDetails,
    completedCourses,
    schedule,
    gradAssume,
    includePlannedInGrad,
  ]);

  const slotLookup = useMemo(() => {
    const map = {};
    for (const c of schedule) {
      const pList = String(c.periods || "")
        .split(",")
        .map((s) => Number.parseInt(s.trim(), 10));
      for (const p of pList) {
        map[`${c.weekday}-${p}`] = c;
      }
    }
    return map;
  }, [schedule]);

  return (
    <Suspense
      fallback={
        <div role="status" style={{ padding: 32 }}>
          {lang === "zh" ? "載入介面…" : "Loading workspace…"}
        </div>
      }
    >
      <MaterialWorkspace
        key={user ? `account:${authSerial.current}:${user.username}` : "guest"}
        controller={{
          lang,
          setLang,
          darkMode,
          setDarkMode,
          activeTab,
          setActiveTab,
          user,
          authReady,
          authPending,
          sessionError,
          restoreSession,
          toast,
          setToast,
          meta,
          filters,
          setFilters,
          courseResult,
          courseSource,
          loadingCourses,
          courseError,
          busy,
          planningSemester,
          setPlanningSemester,
          schedule,
          scheduleStatus,
          scheduleError,
          refreshSchedule,
          completionError,
          refreshCompletion,
          allSchedule,
          completedCourses,
          selectedCourse,
          setSelectedCourse,
          selectedTeacher,
          setSelectedTeacher,
          shareUrl,
          setShareUrl,
          sharedView,
          setSharedView,
          authMode,
          setAuthMode,
          showPassword,
          setShowPassword,
          authForm,
          setAuthForm,
          includePlannedInGrad,
          setIncludePlannedInGrad,
          expandedBars,
          toggleBarExpand,
          showGradSettings,
          setShowGradSettings,
          gradAssume,
          setGradAssume,
          newCourse,
          setNewCourse,
          importJson,
          setImportJson,
          editingCourse,
          setEditingCourse,
          showToast,
          fetchCourses,
          togglePeriodFilter,
          handleEmptySlotClick,
          handleResetFilters,
          handleAddToSchedule,
          handleRemoveFromSchedule,
          handleShareSchedule,
          handleAuthSubmit,
          handleLogout,
          handleAdminCreate,
          handleAdminDelete,
          handleAdminUpdate,
          handleAdminImport,
          scheduledIds,
          isCourseCompleted,
          handleToggleCompleted,
          getScheduleConflict,
          scheduleStats,
          gradProgress,
          slotLookup,
        }}
      />
    </Suspense>
  );
}

