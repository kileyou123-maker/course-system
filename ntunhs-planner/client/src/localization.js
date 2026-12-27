// Localize display values only. The original API/filter values must stay unchanged.
const han = /[\p{Script=Han}]/u;
const own = (dictionary, value) => Object.hasOwn(dictionary, value) ? dictionary[value] : undefined;

export const DEPARTMENTS = {
  "資訊管理系": "Department of Information Management",
  "通識教育中心": "General Education Center",
  "健康事業管理系": "Department of Health Care Management",
  "護理系": "Department of Nursing",
  "生死與健康心理諮商系": "Department of Thanatology and Health Counseling",
  "休閒產業與健康促進系": "Department of Leisure Industry and Health Promotion",
  "高齡健康照護系": "Department of Gerontological Health Care",
  "運動保健系": "Department of Exercise and Health Science",
  "智慧健康照護跨領域學士學位學程": "Interdisciplinary Bachelor's Program in Smart Healthcare",
  "語言治療與聽力學系": "Department of Speech Language Pathology and Audiology",
  "嬰幼兒保育系": "Department of Infant and Child Care",
  "跨領域學位學程": "Interdisciplinary Degree Program",
  "教務處": "Office of Academic Affairs"
};
export const CATEGORIES = {
  "專業必修(系所)": "Major required",
  "專業選修(系所)": "Major elective",
  "通識必修(通識)": "General required",
  "通識選修(通識)": "General elective"
};
export const TAGS = {
  "跨域課程": "Interdisciplinary course",
  "跨系課程": "Cross-department course",
  "EMI全英語授課": "English-medium instruction (EMI)",
  "全英語授課": "Taught in English",
  "遠距教學課程": "Distance learning",
  "混合式遠距教學": "Blended distance learning",
  "跨校": "Inter-university",
  "程式設計課程": "Programming course"
};
const ROOMS = { "體育館": "Gymnasium", "體育室": "Physical Education Room", "未定": "To be determined" };
const TITLES = { "教授": "Professor", "副教授": "Associate Professor", "助理教授": "Assistant Professor", "講師": "Lecturer", "兼任講師": "Adjunct Lecturer", "終身特聘教授": "Lifetime Distinguished Professor" };
const COURSE_NAMES = {
  "國際醫療資訊標準:FHIR": "International Healthcare Information Standards: FHIR",
  "提示工程與商務應用": "Prompt Engineering and Business Applications",
  "週期化訓練理論與實務": "Periodized Training: Theory and Practice",
  "讀寫障礙導論": "Introduction to Dyslexia",
  "人工智慧概論": "Introduction to Artificial Intelligence"
};
const PROGRAMS = { "醫療資訊學程": "Medical Informatics Program", "人工智慧應用學程": "AI Application Program", "健康大數據學程": "Health Big Data Program" };
const TEACHER_DETAILS = {
  "系統分析與設計、醫療資訊標準(HL7/FHIR)、軟體工程": "Systems analysis and design, healthcare information standards (HL7/FHIR), software engineering",
  "醫療資訊系統實驗室": "Healthcare Information Systems Lab",
  "健康政策與策略、健康照護管理資訊": "Health policy and strategy, healthcare management information",
  "智慧健康管理實驗室": "Smart Health Management Lab",
  "軟體專案管理、人工智慧與語音訊號處理": "Software project management, AI and speech signal processing",
  "智慧計算實驗室": "Intelligent Computing Lab",
  "資訊法規、個人資料保護法與醫療隱私權": "Information law, personal data protection and medical privacy",
  "法規與倫理研究室": "Law and Ethics Research Lab",
  "網路程式設計、資訊安全、雲端架構": "Web programming, information security, cloud architecture",
  "網路與資安實驗室": "Networking and Information Security Lab",
  "數位信號處理、生物醫學資訊、健康管理雲端應用": "Digital signal processing, biomedical informatics, cloud applications for health management",
  "健康雲端數據模擬分析實驗室": "Health Cloud Data Simulation and Analysis Lab",
  "SAS統計分析、健康大數據探勘、資料庫系統": "SAS statistical analysis, healthcare big data mining, database systems",
  "資料科學實驗室": "Data Science Lab",
  "資訊科技創新應用、生成式AI應用開發": "Innovative IT applications, generative AI application development",
  "創新應用實驗室": "Innovation Applications Lab",
  "物件導向程式設計、AI程式開發、企業管理": "Object-oriented programming, AI software development, business management",
  "智慧系統實驗室": "Intelligent Systems Lab",
  "資訊管理、決策支援系統": "Information management, decision support systems",
  "決策支援實驗室": "Decision Support Lab"
};
const NOTES = {
  "本系四技一般生、外系四技一般生": "Regular four-year undergraduate students in this and other departments.",
  "本系四技一般生大一、外系四技一般生": "First-year regular four-year students in this department and regular four-year students in other departments.",
  "本系四技一般生大二以上、長照系": "Regular four-year students in this department in year 2 or above, and students in the long-term care department.",
  "本系四技一般生大二以上、外系四技一般生大二以上": "Regular four-year undergraduate students in year 2 or above, in this or other departments.",
  "全校四技、二技一般生皆可選修": "Open to regular students in all four-year and two-year undergraduate programs.",
  "本系四技一般生大二以上": "Regular four-year students in this department, year 2 or above.",
  "本系四技一般生大三以上": "Regular four-year students in this department, year 3 or above.",
  "不符修課資格：本課程僅限四年級學生修習": "Ineligible: only fourth-year students may take this course.",
  "第二、三階段開放跨系及重補修生選課": "Cross-department enrollment, repeats and make-up enrollment open in stages 2 and 3.",
  "大一必修，外系大二以上可跨班選修": "Required for first-year students; students from other departments in year 2 or above may enroll across classes.",
  "第二階段開放跨班選課": "Cross-class enrollment opens in stage 2.",
  "第二階段開放重補修及跨班選課": "Repeat, make-up and cross-class enrollment open in stage 2.",
  "全校各學制皆可選修": "Open to all university academic programs.",
  "需具備五十音基礎，開放外系選修 10 名": "Basic knowledge of Japanese kana is required; 10 places are open to students from other departments.",
  "限本系四技三年級以上修習": "Restricted to four-year undergraduate students in this department, year 3 or above.",
  "大二以上可修習": "Open to students in year 2 or above.",
  "建議具備基礎軟體開發經驗": "Basic software development experience is recommended.",
  "無特殊修課限制，開放跨系選修": "No special restrictions; open to cross-department electives.",
  "需先修過「程式設計」課程": "Programming must be completed before taking this course.",
  "無特殊限制": "No special restrictions.",
  "全校四技各年級皆可選修": "Open to all years of four-year undergraduate programs.",
  "依學院分班選課": "Enrollment is organized by college and class.",
  "限本系三年級以上": "Restricted to year 3 and above in this department.",
  "多益 (TOEIC) 達 600 分以上或全民英檢中級複試通過可申請抵免": "Students with TOEIC scores of at least 600 or who pass the GEPT intermediate second-stage test may apply for exemption.",
  "多益 (TOEIC) 達 650 分以上可依規定申請抵免": "Students with TOEIC scores of at least 650 may apply for exemption under the rules.",
  "多益 (TOEIC) 達 700 分以上可申請抵免": "Students with TOEIC scores of at least 700 may apply for exemption.",
  "持有 PMP 或 CAPM 國際證照者可申請學分抵免": "Students with PMP or CAPM certification may apply for credit exemption."
};

// Historical enrollment notes often contain comma-separated, standardized clauses.
// Translate only when each clause is recognized; mixed or bespoke rules retain
// their complete original wording instead of showing an incomplete translation.
const ENROLLMENT_CLAUSES = {
  "本系二技一般生": "regular two-year undergraduate students in this department",
  "本系四技一般生": "regular four-year undergraduate students in this department",
  "本系二技進修部": "two-year continuing education students in this department",
  "外系二技一般生": "regular two-year undergraduate students in other departments",
  "外系四技一般生": "regular four-year undergraduate students in other departments",
  "外系二技進修部": "two-year continuing education students in other departments",
  "本院四技一般生": "regular four-year undergraduate students in this college",
  "本所": "graduate students in this department",
  "外所": "graduate students in other departments",
  "本所(本國生)": "domestic graduate students in this department",
  "外所(本國生)": "domestic graduate students in other departments",
  "（研究生下修，不計入畢業學分）": "undergraduate courses taken by graduate students do not count toward graduation credits",
  "學士後": "post-baccalaureate students",
  "跨校": "inter-university enrollment",
  "跨域課程": "interdisciplinary course",
  "跨系課程": "cross-department course",
  "程式設計課程": "programming course",
  "模組課程": "module course",
  "學程課程": "program course",
  "實習課程": "internship course",
  "專題製作": "capstone project",
  "EMI全英語授課": "English-medium instruction (EMI)",
  "全英語授課": "taught in English",
  "不開放選課": "not open for enrollment",
  "本課程第二階段開放外系選課": "other departments may enroll in stage 2"
};
const gradeNumbers = { 一: 1, 二: 2, 三: 3, 四: 4 };
function translateEnrollmentNote(value) {
  if (!value?.startsWith("修課限制：")) return undefined;
  const source = value.slice("修課限制：".length).trim().replace(/[。]$/, "")
    .replace(/([^、])（研究生下修，不計入畢業學分）/g, "$1、（研究生下修，不計入畢業學分）");
  const clauses = source.split("、").map(clause => clause.trim());
  const english = clauses.map(clause => {
    const known = own(ENROLLMENT_CLAUSES, clause);
    if (known) return known;
    const grade = clause.match(/^(本系|外系)(四技|二技)(一般生|進修部)(?:大([一二三四])|([一二三四])年級)(以上)?(語言組|聽力組)?$/);
    if (!grade) return undefined;
    const [, dep, program, status, shortYear, longYear, above, group] = grade;
    const base = own(ENROLLMENT_CLAUSES, dep + program + status);
    if (!base) return undefined;
    return base + ", year " + gradeNumbers[shortYear || longYear] + (above ? " or above" : "") + (group ? (group === "語言組" ? ", speech-language track" : ", audiology track") : "");
  });
  return english.length && english.every(Boolean) ? "Enrollment restrictions: " + english.join("; ") + "." : undefined;
}

const ERRORS = [
  ["登入已失效，請重新登入。", "Session expired; sign in again"],
  ["伺服器回傳的帳號資料異常，請重試。", "Invalid account response"],
  ["請輸入帳號與密碼。", "Username and password are required"],
  ["請確認註冊資料：帳號至少 3 碼、密碼至少 8 碼並填寫姓名及系所。", "Check registration fields"],
  ["課表尚未同步，請先重新取得課表。", "Schedule not ready"],
  ["請等待即時課程資料更新後再操作。", "Wait for live course data before making changes."],
  ["操作已儲存，但課表同步失敗；請重試同步。", "Saved; schedule refresh failed"],
  ["操作結果尚未確認，請先重新同步再操作。", "Write result uncertain; refresh before retrying"],
  ["操作結果尚未確認，請先重新同步已修備註再操作。", "Refresh completion notes before retrying"],
  ["課程資料格式錯誤。", "Invalid course form"],
  ["課程代碼、中文課名與授課教師為必填。", "Course code, name and instructor are required"],
  ["學期格式錯誤（例如 1151）。", "Invalid semester"],
  ["學分必須為 0–30 的整數。", "Invalid credits"],
  ["星期及年級必須是 1–7 的整數。", "Invalid weekday or grade"],
  ["節次須為 1–14 且不可重複。", "Invalid or duplicate periods"],
  ["JSON 格式錯誤。", "Invalid JSON"],
  ["請輸入非空的課程陣列。", "Import requires a nonempty course array"],
  ["伺服器連線逾時，請稍後重試。", "Request timed out"],
  ["操作連線逾時，請先確認結果，不要直接重複提交。", "Write request timed out; verify its result before retrying"],
  ["暫時無法驗證先前的登入，請重試或重新登入。", "Unable to verify saved session"],
  ["伺服器回傳的資料格式異常。", "Invalid course response"],
  ["伺服器回傳的資料格式異常。", "Invalid API response"],
  ["登入狀態已變更，請重新登入。", "Session changed; sign in again"],
  ["請先登入。", "Sign in required"],
  ["請輸入帳號與密碼", "Enter your username and password."],
  ["帳號或密碼錯誤", "Incorrect username or password."],
  ["帳號至少 3 碼、密碼至少 8 碼且需填寫姓名", "Use a username of at least 3 characters, a password of at least 8 characters, and enter your name."],
  ["此帳號已被註冊", "This username is already registered."],
  ["請先登入系統 (Authentication required)", "Authentication required."],
  ["請先登入 / Sign in required", "Sign in required."],
  ["登入驗證失敗 / Unable to verify session", "Unable to verify your session."],
  ["需要管理員權限 / Administrator access required", "Administrator access required."],
  ["需要管理者權限 (Admin access required)", "Administrator access required."],
  ["找不到使用者", "User not found."],
  ["無效的課程 ID", "Invalid course ID."],
  ["找不到該課程", "Course not found."],
  ["找不到課程", "Course not found."],
  ["本學期預排學分不可超過 25 學分", "The semester plan cannot exceed 25 credits."],
  ["找不到分享的課表連結", "Shared schedule link not found."],
  ["請提供課程代碼 (courseCode)", "Provide a course code."],
  ["課程代碼、中文課名與授課教師為必填欄位", "Course code, Chinese course name and instructor are required."],
  ["課程代碼已存在", "Course code already exists."],
  ["請提供要匯入的課程陣列 (courses)", "Provide an array of courses to import."],
  ["服務暫時無法使用，請稍後重試。", "The service is temporarily unavailable. Try again later."],
  ["原系統暫時無法連線，請稍後重試。", "The upstream system is temporarily unavailable. Try again later."],
  ["跨來源請求遭拒", "Cross-origin request refused"],
  ["找不到 API 路徑", "Unknown API route"],
  ["上游系統重新導向異常", "Unexpected upstream redirect"],
  ["網路連線失敗，請稍後再試。", "Failed to fetch"],
  ["網路連線失敗，請稍後再試。", "NetworkError when attempting to fetch resource."]
];

export function localizeValue(value, zh, dictionary = {}) {
  if (value == null || value === "") return "";
  if (zh) return String(value);
  return own(dictionary, value) || (han.test(value) ? `${value} (Chinese only)` : String(value));
}
export function departmentLabel(value, zh) {
  if (zh || !value) return value || "";
  const match = String(value).match(/^(.*?)\s*(\(\d+\))?$/);
  const base = match?.[1]?.trim() || value;
  const english = own(DEPARTMENTS, base);
  return english ? `${english}${match?.[2] ? " " + match[2] : ""}` : localizeValue(value, false);
}
export const categoryLabel = (value, zh) => localizeValue(value, zh, CATEGORIES);
export const tagLabel = (value, zh) => localizeValue(value, zh, TAGS);
export const roomLabel = (value, zh) => localizeValue(value, zh, ROOMS);
export const titleLabel = (value, zh) => localizeValue(value, zh, TITLES);
export const teacherDetailLabel = (value, zh) => localizeValue(value, zh, TEACHER_DETAILS);

// Use provided translations first; if missing, preserve the original and make the
// fallback explicit rather than fabricating personal names or enrollment rules.
export function bilingualValue(original, english, zh, dictionary = {}) {
  if (zh) return original || english || "";
  if (english && !han.test(english)) return english;
  return localizeValue(original || english, false, dictionary);
}
export const courseName = (course, zh) => bilingualValue(course?.name_zh, course?.name_en, zh, COURSE_NAMES);
export const programName = (program, zh) => bilingualValue(program?.name, program?.name_en, zh, PROGRAMS);
export const teacherName = (original, english, zh) => zh ? original || english || "" : english && !han.test(english) ? english : original || english || "";
export function noteLabel(original, english, zh) {
  if (!zh && (!english || han.test(english))) {
    return own(NOTES, original) || translateEnrollmentNote(original) || bilingualValue(original, english, false, NOTES);
  }
  return bilingualValue(original, english, zh, NOTES);
}
const SUMMARIES = {
  "涵蓋軟體開發生命週期(SDLC)、需求訪談、UML活動圖/類別圖/物件圖實作與系統原型設計。": "Covers the software development life cycle (SDLC), requirements interviews, UML activity/class/object diagrams and system prototyping.",
  "探討台灣健保制度、數位健康政策與醫療機構策略規劃。": "Explores Taiwan's national health insurance, digital health policy and strategic planning in healthcare institutions.",
  "介紹專案範疇、時程、成本、風險與敏捷開發(Scrum)實務。": "Introduces project scope, schedules, cost, risk and agile development (Scrum).",
  "探討個資法、資通安全管理法、智慧財產權與醫療資料隱私規範。": "Explores personal data protection, cybersecurity management law, intellectual property and medical data privacy.",
  "前後端分離架構、RESTful API 設計、安全驗證與雲端部署實務。": "Frontend/backend separation, RESTful API design, secure authentication and cloud deployment.",
  "使用 SAS 進行健康醫療資料庫清理、轉換與基礎統計分析。": "Uses SAS to clean and transform healthcare databases and conduct basic statistical analysis.",
  "結合 AI 工具與設計思考，打造智慧健康創新應用原型。": "Combines AI tools and design thinking to prototype innovative smart health applications.",
  "整合四年所學完成跨領域實務專題開發與成果發表。": "Integrates four years of learning into an interdisciplinary practical project and presentation.",
  "物件導向程式設計與機器學習基礎模型實作。": "Object-oriented programming and practical work with foundational machine learning models.",
  "培養藝術鑑賞能力與當代視覺文化思辨。": "Develops art appreciation and critical thinking about contemporary visual culture.",
  "強化職場英文閱讀、簡報與跨文化溝通能力。": "Strengthens workplace English reading, presentations and intercultural communication.",
  "114學年度第2學期開課資料範例。": "Sample course record for academic year 114, semester 2.",
  "介紹企業的內涵、職能活動、公司治理、企業社會責任與六大管理領域。": "Introduces business concepts, functional activities, corporate governance, social responsibility and six management areas.",
  "教授程式設計概念、問題解決方法、程式流程圖與物件導向基礎實作。": "Teaches programming concepts, problem-solving, flowcharts and basic object-oriented practice.",
  "介紹極限與連續、導函數、指數對數函數、積分技巧與多變數函數。": "Introduces limits, continuity, derivatives, exponential and logarithmic functions, integration and multivariable functions.",
  "電子商務架構概論、經營模式、市場行銷與企業資源於電子商務之應用。": "Overview of e-commerce architecture, business models, marketing and enterprise resource applications.",
  "針對健康照護作業過程（掛號、體檢、居家個案管理）實作資料處理系統。": "Builds data processing systems for healthcare workflows including registration, examinations and home case management.",
  "以 C 語言進行邏輯思考訓練、條件與迴圈結構及檔案資料擷取分析。": "Uses C to practice logical thinking, conditions, loops and file data extraction and analysis.",
  "資料分析處理與多媒體製作整合應用，輔導取得資訊技能認證。": "Combines data analysis and multimedia production, preparing students for IT skills certification.",
  "介紹我國國防科技發展、現代防衛武器與國家安全議題。": "Introduces national defense technology development, modern defense systems and national security issues.",
  "簡介 R 語言基本語法，進行敘述統計、t檢定、ANOVA、迴歸分析與資料爬蟲。": "Introduces R syntax, descriptive statistics, t-tests, ANOVA, regression and web scraping.",
  "強化會計循環、財務報表編制、買賣業會計與財報分析能力。": "Strengthens accounting cycles, financial statement preparation, merchandising accounting and financial analysis.",
  "電子病歷、HL7、DICOM、醫療決策支援系統與遠距醫療實務。": "Electronic medical records, HL7, DICOM, clinical decision support and telemedicine practice.",
  "科學研究思維、研究步驟、問卷設計與研究文獻批判。": "Scientific research thinking, research procedures, questionnaire design and critical review of literature.",
  "策略性人力資源管理、招募甄選、績效管理與健康照護職場應用。": "Strategic human resource management, recruitment, performance management and healthcare workplace applications.",
  "探討台灣醫院資訊化現況、eHealth Care、電子病歷與遠距醫療應用。": "Explores hospital digitization in Taiwan, eHealth, electronic medical records and telemedicine.",
  "以醫院實務案例演練策略管理、品質管理、財務管理與危機應變。": "Practices strategic, quality and financial management and crisis response through hospital case studies.",
  "以古典與現代文學選讀培養閱讀、寫作與口語表達能力。": "Develops reading, writing and oral expression through classical and modern literature.",
  "培養電腦基礎概念、網路應用、資訊安全與智慧財產權素養。": "Develops computer, internet, information security and intellectual property literacy.",
  "探討中西方藝術演進與賞析，提升審美素養與文化視野。": "Explores Chinese and Western art history and appreciation to broaden aesthetic and cultural perspectives.",
  "探討世界古文明、中古至近代文明發展與全球視野。": "Explores ancient, medieval and modern civilizations from a global perspective.",
  "介紹法律理念、正義概念及日常常見法律與倫理議題。": "Introduces concepts of law and justice and everyday legal and ethical issues.",
  "闡述環境永續發展、環境倫理、減碳能源與生態保育。": "Covers sustainability, environmental ethics, low-carbon energy and ecological conservation.",
  "對生命、命運、道德、藝術與存在意義進行哲學反省與討論。": "Encourages philosophical reflection on life, fate, morality, art and the meaning of existence.",
  "介紹演繹法、歸納法、非形式謬誤與語言陷阱，培養邏輯思辨能力。": "Introduces deduction, induction, informal fallacies and linguistic pitfalls to develop logical reasoning.",
  "文法複習、英文閱讀技巧與一般英語文章理解。": "Grammar review, English reading skills and comprehension of general English texts.",
  "中級至中高級英文文法、閱讀策略與文章摘要訓練。": "Intermediate to upper-intermediate English grammar, reading strategies and summarization.",
  "全英語授課，強化職場英語常用字彙、商務對話與溝通技巧。": "Taught in English; develops workplace vocabulary, business conversation and communication skills.",
  "遠距教學課程，導讀國際新聞報導與健康醫療時事英語。": "Distance learning focused on international news and current healthcare topics in English.",
  "教授羽球基本技巧、戰術與競賽規則，培養終身運動習慣。": "Teaches basic badminton skills, tactics and rules to promote lifelong exercise.",
  "教導匹克球基本動作、比賽規則與策略，培養團隊合作精神。": "Teaches pickleball fundamentals, rules and strategy while developing teamwork.",
  "介紹國內外醫院體系、長期照護與三段五級健康照護體系沿革。": "Introduces hospital systems, long-term care and the development of the three-stage, five-level healthcare model.",
  "解析經濟學基本原則、供需原理與醫療健康經濟分析。": "Explains basic economic principles, supply and demand, and health economics.",
  "電子病歷發展趨勢、疾病分類系統、病歷隱私與資訊安全管理。": "Trends in electronic health records, disease classification, record privacy and security management.",
  "透過本土醫療與服務業個案探討 CRM 理論與實務應用。": "Explores CRM theory and practice using local healthcare and service industry cases.",
  "應用流行病學理論與方法分析疾病分佈、危險因子與健康現況。": "Applies epidemiological methods to analyze disease distribution, risk factors and health conditions.",
  "介紹人工智慧基礎概念與健康產業智慧應用實例。": "Introduces AI fundamentals and smart applications in healthcare.",
  "以實際案例教授 SPSS 資料鍵入、探索分析與統計檢定實作。": "Uses practical cases to teach SPSS data entry, exploratory analysis and statistical testing.",
  "以性別主流化為基礎，探討醫療環境與職場中的性別平等議題。": "Explores gender equality in healthcare and workplaces through gender mainstreaming.",
  "學習人體細胞、組織及各大器官系統構造與功能。": "Studies the structure and function of human cells, tissues and major organ systems.",
  "培養關懷內涵與人際溝通技巧，應用於自我與健康照護互動。": "Develops caring attitudes and interpersonal communication for self-care and healthcare interactions.",
  "透過情境演練與案例分析學習個人與臨床危機處置能力。": "Develops personal and clinical crisis response skills through simulations and case analysis.",
  "介紹動物輔助療法、園藝輔助療法、森林療癒與綠色處方箋設計。": "Introduces animal-assisted therapy, horticultural therapy, forest therapy and green prescription design.",
  "從社會認知、社會影響與人際關係切入生活與健康議題。": "Explores life and health through social cognition, social influence and interpersonal relationships.",
  "全英語授課，探討個人、家庭與社會環境對社區心理健康的影響。": "Taught in English; examines personal, family and social influences on community mental health.",
  "培養赴日旅遊與接待日本旅客之基礎日語聽說溝通能力。": "Develops basic Japanese listening and speaking for travel to Japan and hosting Japanese visitors.",
  "透過自我情緒覺察與案例討論，培養職場人際溝通與情緒調適技巧。": "Develops workplace communication and emotional regulation through self-awareness and case discussion.",
  "整合高齡行為趨勢、社會資源與健康促進活動規劃實務。": "Integrates older adult behavioral trends, community resources and health promotion activity planning.",
  "介紹園藝治療評估方法、設計與實作，促進高齡與失能者復健。": "Introduces horticultural therapy assessment, design and practice for older adults and people with disabilities.",
  "結合視覺心理與社區成人方案規劃，設計多元藝術輔療活動。": "Combines visual psychology and community adult program planning to design diverse art-assisted activities.",
  "探討音樂於情緒調節、認知促進與高齡照護教案實作。": "Explores music for emotion regulation, cognitive support and older adult care activity design.",
  "緊急救護系統、災難處置、傷病患疏散與急救技術演練。": "Emergency medical systems, disaster response, evacuation and first-aid practice.",
  "針對肌少症與銀髮常見退化疾病設計個別化安全運動處方。": "Designs individualized safe exercise plans for sarcopenia and common age-related degenerative conditions.",
  "全英語授課，學習運動產業行銷理論與專案企劃實務。": "Taught in English; covers sports industry marketing and practical project planning.",
  "介紹機器學習、深度學習演算法與智慧醫療跨領域應用。": "Introduces machine learning, deep learning algorithms and interdisciplinary smart healthcare applications.",
  "探索心理學研究方法、心理測驗與助人領域同理心發展。": "Explores psychological research methods, assessments and empathy in helping professions.",
  "分析個人溝通模式與親密關係，學習有效人際互動技巧。": "Analyzes communication patterns and intimate relationships to develop effective interpersonal skills."
};
export const summaryLabel = (original, english, zh) => bilingualValue(original, english, zh, SUMMARIES);

export function errorLabel(message, zh) {
  const value = String(message || "");
  if (!value) return "";
  const row = value.match(/^Import row (\d+): (.+)$/);
  if (row && zh) return `第 ${row[1]} 筆：${errorLabel(row[2],true)}`;
  const pair = ERRORS.find(([a, b]) => value === a || value === b);
  if (pair) return pair[zh ? 0 : 1].split(" / ")[0].replace(/ \((Authentication required|Admin access required)\)$/, "");
  const request = value.match(/^Request failed \((\d+)\)$/);
  if (request) return zh ? `請求失敗（${request[1]}）` : value;
  const grade = value.match(/^不符修課資格：本課程(?:僅)?限\s*(\d+)\s*年級以上(?:學生)?修習$/);
  if (grade && !zh) return `Ineligible: year ${grade[1]} or above required.`;
  const pre = value.match(/^不符修課資格：需先修畢先修科目 \(([^)]+)\)$/);
  if (pre && !zh) return `Ineligible: prerequisite (${pre[1]}) required.`;
  if (!zh) {
    const translated = own(NOTES, value) || translateEnrollmentNote(value);
    if (translated) return translated;
  }
  return zh ? value : han.test(value) ? `Request failed. Original message (Chinese): ${value}` : value;
}
