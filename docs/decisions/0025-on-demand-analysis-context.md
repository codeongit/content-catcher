# ADR-0025：日常分析精简上下文，按需提供证据定位和反馈保存指令

- Status: Accepted
- Date: 2026-12-11
- Partially superseded by: [ADR-0026](0026-vault-topic-suggestions.md)（2026-12-17）更新收藏指令版本和保存后的只读范围。
- Partially supersedes: [ADR-0009](0009-conversational-feedback.md)、[ADR-0011](0011-evidence-index-and-analysis-contract.md)、[ADR-0014](0014-readable-evidence-references.md)、[ADR-0023](0023-core-logic-and-takeaways.md)、[ADR-0024](0024-structured-prompts-and-archive-summary.md) 中有关默认输入内容与分析提示版本的约定。

## Context

日常分析的目标是读完整篇文章，讲清作者的主张与关键依据。完整 Markdown 已随提示提供，逐段索引会重复摘录原文。清理计数主要服务抓取排查，反馈目录只在用户要保存修订记录时才有用途。收藏则依赖当前文章的分析提示版本。

## Decision

扩展 `0.8.14` 采用 `evidence-v15`。

- 日常分析输入保留一份原样 Markdown。抓取上下文记录 `promptVersion` 以及图片未转写、外链和引用研究未核验的限制，遇到高影响抓取异常才附具体提示。诊断保留分阶段清理计数。
- 只有已保存的非空偏好才写入 `analysis_settings`。只用抓取稿、区分作者主张与分析推断等证据要求继续由主提示表达。
- 需要导航或精确回查时，用户在“证据定位”内复制章节目录或查询原文片段。位置以同一份 Markdown 为准，包括开头元数据。弹窗有当前稿时直接使用，重开后可粘贴先前交给模型的稿件，查询过程只使用弹窗内文本。
- 保存反馈时，用户从“分析设置”复制独立指令并发到原对话。指令提供有效反馈目录及最小记录、写入失败处理等规则。`archive-v3` 继续从文章上下文读取实际分析版本。

## Consequences

日常输入的长度不再随正文块数额外累加索引。精确引用和反馈落盘各多一次显式复制。索引只能定位所用稿件，重抓后内容变化会影响行号。

## Verification

用合成 Markdown 检查默认输入、非空偏好、异常提示、章节目录、片段匹配、行号、设置数据转义和反馈目录边界。Chrome 的弹窗、剪贴板和重开后回查由人工维护者验证。
