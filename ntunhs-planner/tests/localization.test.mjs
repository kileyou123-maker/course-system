import test from "node:test";
import assert from "node:assert/strict";
import {
  DEPARTMENTS, CATEGORIES, TAGS, departmentLabel, categoryLabel, tagLabel,
  roomLabel, titleLabel, teacherDetailLabel, courseName, programName, teacherName,
  noteLabel, summaryLabel, errorLabel
} from "../client/src/localization.js";

test("catalog metadata labels retain the original Chinese values and translate in English", () => {
  for (const key of Object.keys(DEPARTMENTS)) {
    const source = key + " (12345)";
    assert.equal(departmentLabel(source, true), source);
    assert.equal(departmentLabel(source, false), DEPARTMENTS[key] + " (12345)");
  }
  for (const [key, en] of Object.entries(CATEGORIES)) {
    assert.equal(categoryLabel(key, true), key);
    assert.equal(categoryLabel(key, false), en);
  }
  for (const [key, en] of Object.entries(TAGS)) {
    assert.equal(tagLabel(key, true), key);
    assert.equal(tagLabel(key, false), en);
  }
});
test("course, program, room and instructor displays use appropriate language", () => {
  const course = { name_zh: "程式設計", name_en: "Programming" };
  assert.equal(courseName(course, true), "程式設計");
  assert.equal(courseName(course, false), "Programming");
  assert.equal(courseName({ name_zh: "提示工程與商務應用", name_en: "提示工程與商務應用" }, false), "Prompt Engineering and Business Applications");
  assert.equal(programName({ name: "醫療資訊學程" }, false), "Medical Informatics Program");
  assert.equal(roomLabel("體育館", false), "Gymnasium");
  assert.equal(roomLabel("F601", false), "F601");
  assert.equal(teacherName("陳老師", "Teacher Chen", false), "Teacher Chen");
  assert.equal(teacherName("陳老師", "", false), "陳老師");
  assert.equal(titleLabel("副教授", false), "Associate Professor");
  assert.equal(teacherDetailLabel("資料科學實驗室", false), "Data Science Lab");
});
test("real English fields win; untranslated source data is visible without invented information", () => {
  assert.equal(summaryLabel("介紹企業的內涵、職能活動、公司治理、企業社會責任與六大管理領域。", "", false), "Introduces business concepts, functional activities, corporate governance, social responsibility and six management areas.");
  assert.equal(summaryLabel("未知摘要", "", false), "未知摘要 (Chinese only)");
  assert.equal(summaryLabel("未知摘要", "Provided summary", false), "Provided summary");
  assert.equal(noteLabel("大二以上可修習", "", false), "Open to students in year 2 or above.");
  assert.equal(noteLabel("未知限制", "", false), "未知限制 (Chinese only)");
  assert.equal(noteLabel("限制", "Official restriction", false), "Official restriction");
  assert.equal(noteLabel("限制", "Official restriction", true), "限制");
  assert.equal(summaryLabel("", "", false), "");
});
test("known API errors are localized and unknown Chinese errors remain visible", () => {
  assert.equal(errorLabel("帳號或密碼錯誤", false), "Incorrect username or password.");
  assert.equal(errorLabel("請先登入 / Sign in required", true), "請先登入");
  assert.equal(errorLabel("請先登入 / Sign in required", false), "Sign in required.");
  assert.equal(errorLabel("Failed to fetch", true), "網路連線失敗，請稍後再試。");
  assert.equal(errorLabel("Request failed (502)", true), "請求失敗（502）");
  assert.equal(errorLabel("不符修課資格：本課程僅限 3 年級以上學生修習", false), "Ineligible: year 3 or above required.");
  assert.match(errorLabel("其他錯誤", false), /Original message \(Chinese\): 其他錯誤/);
});
test("standardized historical restrictions translate only if every clause is understood", () => {
  const source = "修課限制：本系四技一般生三年級以上、外系二技一般生、本所（研究生下修，不計入畢業學分）";
  const translated = noteLabel(source, "", false);
  assert.match(translated, /four-year undergraduate students in this department, year 3 or above/);
  assert.match(translated, /do not count toward graduation credits/);
  assert.equal(noteLabel(source, "", true), source);
  const unknown = "修課限制：本系四技一般生、另須取得教師同意";
  assert.equal(noteLabel(unknown, "", false), unknown + " (Chinese only)");
});
