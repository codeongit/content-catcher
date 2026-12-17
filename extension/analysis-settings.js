export const ANALYSIS_SETTINGS_KEY = "content-catcher.analysis-settings.v1";
export const DEFAULT_ANALYSIS_SETTINGS = Object.freeze({
  preferences: "",
  feedbackOutputRoot: "/Users/chenghao/Documents/Code/content-catcher/.content-catcher/runs",
  archiveOutputRoot: "/Users/chenghao/Documents/Obsidian Vault/文章收藏",
  knowledgeBaseRoot: ""
});

function normalizeAbsolutePath(value, label) {
  if (typeof value !== "string" || /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(value)) {
    throw new Error(`${label}不能包含换行或控制字符。`);
  }
  const normalized = value.trim();
  const absolute = normalized.startsWith("/")
    || /^[a-z]:[\\/]/i.test(normalized)
    || /^\\\\[^\\/]+[\\/][^\\/]+(?:[\\/]|$)/.test(normalized);
  if (!absolute) throw new Error(`${label}必须是 POSIX 或 Windows 绝对目录。`);
  return normalized;
}

function normalizeKnowledgeBaseRoot(value) {
  if (typeof value === "string" && /^\p{Zs}*$/u.test(value)) return "";
  const root = normalizeAbsolutePath(value, "知识库根目录");
  const parts = root.split(/[\\/]+/).filter(Boolean);
  // A vault is a folder, not a disk root, a UNC share root or a device namespace.
  const isShare = /^(\\\\|\/\/)/.test(root);
  const prefixLength = isShare ? 2 : Number(/^[a-z]:/i.test(root));
  if (parts.length <= prefixLength || parts.some(part => part === "." || part === "..")
      || (isShare && parts[0] === "?")) {
    throw new Error("知识库根目录需要指向具体文件夹，请填写不含「.」或「..」路径段的绝对路径");
  }
  return root;
}

export function normalizeAnalysisSettings(options = {}) {
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw new Error("分析设置格式无效。");
  }
  const preferences = options.preferences ?? DEFAULT_ANALYSIS_SETTINGS.preferences;
  if (typeof preferences !== "string") throw new Error("分析偏好必须是文字。");
  const feedbackOutputRoot = normalizeAbsolutePath(
    options.feedbackOutputRoot ?? DEFAULT_ANALYSIS_SETTINGS.feedbackOutputRoot,
    "反馈保存目录"
  );
  const archiveOutputRoot = normalizeAbsolutePath(
    options.archiveOutputRoot ?? DEFAULT_ANALYSIS_SETTINGS.archiveOutputRoot,
    "Obsidian 收藏目录"
  );
  const knowledgeBaseRoot = normalizeKnowledgeBaseRoot(
    options.knowledgeBaseRoot ?? DEFAULT_ANALYSIS_SETTINGS.knowledgeBaseRoot
  );
  return { preferences: preferences.trim(), feedbackOutputRoot, archiveOutputRoot, knowledgeBaseRoot };
}

export function loadAnalysisSettings(storage) {
  const saved = storage.getItem(ANALYSIS_SETTINGS_KEY);
  return saved === null ? { ...DEFAULT_ANALYSIS_SETTINGS } : normalizeAnalysisSettings(JSON.parse(saved));
}

export function saveAnalysisSettings(storage, candidate) {
  const settings = normalizeAnalysisSettings(candidate);
  storage.setItem(ANALYSIS_SETTINGS_KEY, JSON.stringify(settings));
  return settings;
}
