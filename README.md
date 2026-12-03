# 言記 KotoMemo

现代日式极简风日语背单词 Web 应用（支持 PWA 离线安装），基于 **Vite + React + TypeScript + Tailwind CSS + Dexie (IndexedDB) + ts-fsrs** 构建。

## 核心特性

- **FSRS 间隔重复算法**：自动编排今日待复习与新词队列，支持四档记忆反馈（重来 / 困难 / 良好 / 简单）、实时下次复习间隔预测与多步撤销（Undo）。
- **日语专属排印与听读体验**：结构化 `<ruby>` 振假名三态切换（显示 / 隐藏悬停偷看 / 仅假名）、东京标准声调按拍折线图（`⓪①②③`）、高质量 `ja-JP` Web Speech TTS 朗读、闪卡 / 听音辨词 / 假名拼写三种训练模式及全键盘快捷键。
- **内置 50 词高质量词库与管理**：覆盖 JLPT N5–N3 常用词汇，支持模糊检索、分级/星标筛选、侧滑详情编辑抽屉、自定义加词，以及完整 **JSON 备份恢复**与 **CSV 批量导入**。
- **数据洞察与离线 PWA**：24 周 GitHub 风格学习热力图、词汇掌握度分布、近 14 天新学/复习趋势、JLPT 进度与未来 7 天到期预测；支持移动端单手底部 Tab Bar 与离线断网使用。

## 本地运行

```bash
npm install
npm run dev
```

## 生产构建

```bash
npm run build
npm run preview
```
