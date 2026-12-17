import { buildEvidenceLookup, buildModelInput } from "./analysis-prompt.js";
import { buildArchivePrompt } from "./archive-prompt.js";
import { buildFeedbackPrompt } from "./feedback-prompt.js";
import { DEFAULT_ANALYSIS_SETTINGS, loadAnalysisSettings, saveAnalysisSettings } from "./analysis-settings.js";

const $ = (selector) => document.querySelector(selector);
const views = { idle: $("#idle"), loading: $("#loading"), error: $("#error"), result: $("#result") };
let article = null;
let activeView = "markdown";
let activeSettings = { ...DEFAULT_ANALYSIS_SETTINGS };

function renderSettings() {
  $("#analysisPreferences").value = activeSettings.preferences;
  $("#feedbackOutputRoot").value = activeSettings.feedbackOutputRoot;
  $("#archiveOutputRoot").value = activeSettings.archiveOutputRoot;
  $("#knowledgeBaseRoot").value = activeSettings.knowledgeBaseRoot;
  $("#topicReviewHint").classList.toggle("hidden", !activeSettings.knowledgeBaseRoot);
}

function showStatus(selector, message, isError = false) {
  const status = $(selector);
  status.textContent = message;
  status.classList.remove("hidden");
  status.classList.toggle("settingsError", isError);
}

function showArchiveStatus(message, isError = false) {
  const status = $("#archiveStatus");
  status.textContent = message;
  status.classList.remove("hidden");
  status.classList.toggle("archiveError", isError);
}

function saveSettings(candidate, successMessage) {
  try {
    activeSettings = saveAnalysisSettings(window.localStorage, candidate);
    renderSettings();
    showStatus("#settingsStatus", successMessage);
  } catch (error) {
    showStatus("#settingsStatus", `设置保存失败：${error?.message || String(error)}。继续使用上次有效设置。`, true);
  }
}

try {
  activeSettings = loadAnalysisSettings(window.localStorage);
} catch (error) {
  showStatus("#settingsStatus", `分析设置读取失败，已使用默认设置：${error?.message || String(error)}`, true);
}
renderSettings();

function show(name) {
  Object.entries(views).forEach(([key, node]) => node.classList.toggle("hidden", key !== name));
  $("#evidenceLookup").classList.toggle("hidden", name === "loading");
  $("#evidenceSourceFields").classList.toggle("hidden", name === "result");
  $("#evidenceArticle").classList.toggle("hidden", name !== "result");
  $("#evidenceStatus").classList.add("hidden");
}

function safeFilename(value) {
  return (value || "article").replace(/[\\/:*?"<>|]/g, "-").replace(/\s+/g, " ").trim().slice(0, 80) || "article";
}

function render() {
  if (article) $("#preview").value = activeView === "markdown" ? article.markdown : article.text;
}

function renderReadiness() {
  const readiness = article?.analysisReadiness || { status: "ready", issues: [] };
  const needsReview = readiness.status === "review";
  $("#readiness").classList.toggle("ready", !needsReview);
  $("#readiness").classList.toggle("review", needsReview);
  $("#readinessIcon").textContent = needsReview ? "!" : "✓";
  $("#readinessTitle").textContent = needsReview ? "建议检查抓取内容" : "正文抓取正常";
  const list = $("#readinessIssues");
  list.replaceChildren(...readiness.issues.map((issue) => {
    const item = document.createElement("li");
    item.textContent = issue.message;
    return item;
  }));
  list.classList.toggle("hidden", !readiness.issues.length);
}

function showCopied(button, idleLabel) {
  button.textContent = "已复制";
  setTimeout(() => { button.textContent = idleLabel; }, 1200);
}

async function copyFollowup(statusSelector, label, buildContent) {
  try {
    const content = buildContent();
    await navigator.clipboard.writeText(content);
    showStatus(statusSelector, `${label}已复制。`);
  } catch (error) {
    showStatus(statusSelector, `${label}复制失败：${error?.message || String(error)}`, true);
  }
}

async function extract() {
  article = null;
  show("loading");
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !/^https?:/i.test(tab.url || "")) throw new Error("请在普通网页中使用此扩展。");
    const results = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["extractor.js"] });
    const parsed = results?.[0]?.result;
    if (!parsed?.ok) throw new Error(parsed?.error || "没有识别到正文。");
    article = parsed.article;
    activeView = "markdown";
    $("#title").textContent = article.title || "未命名文章";
    $("#evidenceArticle").textContent = `使用本次抓取稿《${$("#title").textContent}》。`;
    $("#author").textContent = article.author || article.siteName || "未知作者";
    $("#stats").textContent = `${article.characterCount.toLocaleString()} 字 · ${article.imageCount} 图`;
    $("#source").href = article.url;
    document.querySelectorAll(".tab").forEach((node) => node.classList.toggle("active", node.dataset.view === activeView));
    render();
    renderReadiness();
    show("result");
  } catch (error) {
    $("#errorMessage").textContent = error?.message || String(error);
    show("error");
  }
}

$("#extract").addEventListener("click", extract);
$("#retry").addEventListener("click", extract);
$("#again").addEventListener("click", extract);
document.querySelectorAll(".tab").forEach((node) => node.addEventListener("click", () => {
  activeView = node.dataset.view;
  document.querySelectorAll(".tab").forEach((item) => item.classList.toggle("active", item === node));
  render();
}));
$("#copy").addEventListener("click", async () => {
  if (!article) return;
  await navigator.clipboard.writeText(activeView === "markdown" ? article.markdown : article.text);
  showCopied($("#copy"), "复制");
});
$("#copyForAi").addEventListener("click", async () => {
  if (!article) return;
  await navigator.clipboard.writeText(buildModelInput(article, activeSettings));
  showCopied($("#copyForAi"), "复制给模型");
});
$("#copyFeedbackPrompt").addEventListener("click", () => {
  return copyFollowup("#feedbackStatus", "反馈保存指令", () => {
    return buildFeedbackPrompt({ feedbackOutputRoot: activeSettings.feedbackOutputRoot });
  });
});
$("#evidenceQuery").addEventListener("input", () => {
  $("#copyEvidence").textContent = $("#evidenceQuery").value.trim() ? "复制匹配段落位置" : "复制章节目录";
  $("#evidenceStatus").classList.add("hidden");
});
$("#evidenceSource").addEventListener("input", () => $("#evidenceStatus").classList.add("hidden"));
$("#copyEvidence").addEventListener("click", () => {
  const query = $("#evidenceQuery").value.trim();
  return copyFollowup("#evidenceStatus", query ? "段落位置" : "章节目录", () => {
    const markdown = article ? article.markdown : $("#evidenceSource").value;
    if (!markdown.trim()) throw new Error("请先粘贴原样抓取稿。");
    return buildEvidenceLookup(markdown, query);
  });
});
$("#copyArchivePrompt").addEventListener("click", async () => {
  const button = $("#copyArchivePrompt");
  try {
    const { archiveOutputRoot, knowledgeBaseRoot } = activeSettings;
    await navigator.clipboard.writeText(buildArchivePrompt({ archiveOutputRoot, knowledgeBaseRoot }));
    showCopied(button, "复制收藏指令");
    showArchiveStatus("收藏指令已复制。");
  } catch (error) {
    button.textContent = "复制收藏指令";
    showArchiveStatus(`收藏指令复制失败：${error?.message || String(error)}`, true);
  }
});
$("#saveSettings").addEventListener("click", () => {
  saveSettings({
    preferences: $("#analysisPreferences").value,
    feedbackOutputRoot: $("#feedbackOutputRoot").value,
    archiveOutputRoot: $("#archiveOutputRoot").value,
    knowledgeBaseRoot: $("#knowledgeBaseRoot").value
  }, "设置已保存，后续复制时生效。");
});
$("#resetSettings").addEventListener("click", () => {
  saveSettings(DEFAULT_ANALYSIS_SETTINGS, "已恢复默认设置。");
});
$("#download").addEventListener("click", async () => {
  if (!article) return;
  const url = URL.createObjectURL(new Blob([article.markdown], { type: "text/markdown;charset=utf-8" }));
  await chrome.downloads.download({ url, filename: `${safeFilename(article.title)}.md`, saveAs: true });
  setTimeout(() => URL.revokeObjectURL(url), 10000);
});
$("#diagnostic").addEventListener("click", async () => {
  if (!article?.diagnostic) return;
  const payload = JSON.stringify(article.diagnostic, null, 2);
  const url = URL.createObjectURL(new Blob([payload], { type: "application/json;charset=utf-8" }));
  await chrome.downloads.download({
    url,
    filename: `content-catcher-diagnostic-${article.diagnostic.site}.json`,
    saveAs: true
  });
  setTimeout(() => URL.revokeObjectURL(url), 10000);
});
