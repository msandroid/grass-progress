import type { CalendarMetric, Locale, TileStatus } from "../core/types";

export interface UiDictionary {
  appSubtitle: string;
  reloadButton: string;
  reloadingButton: string;
  serverlessBadge: string;
  liveBadge: string;
  switchLocaleButton: string;
  allProjectsLabel: string;
  projectSelectorHeading: string;
  yearSelectorHeading: string;
  matrixHeading: string;
  drilldownHeading: string;
  calendarHeading: string;
  legendLess: string;
  legendMore: string;
  legendReview: string;
  legendBlocked: string;
  lastYearOption: string;
  emptyUnitsMessage: string;
  loadingMessage: string;
  errorMessage: string;
  missingHeading: string;
  sourceHeading: string;
  openPreviewButton: string;
  closeModalButton: string;
  statusLabels: Record<TileStatus, string>;
  metricLabels: Record<CalendarMetric, string>;
  months: readonly [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string
  ];
  weekdays: {
    mon: string;
    wed: string;
    fri: string;
  };
  formatPriority: (priority: number) => string;
  formatYearLabel: (year: number) => string;
  formatUnitsSummary: (done: number, total: number) => string;
  formatSlotsSummary: (done: number, total: number) => string;
  formatContributionSummary: (count: number, periodLabel: string) => string;
  formatDayTooltip: (date: string, count: number, metricLabel: string) => string;
}

export const DICTIONARIES: Record<Locale, UiDictionary> = {
  ja: {
    appSubtitle: "視覚的進捗コックピット",
    reloadButton: "最新状態を取得",
    reloadingButton: "読込中...",
    serverlessBadge: "単体ファイル表示",
    liveBadge: "自動同期中",
    switchLocaleButton: "英語表示へ切替",
    allProjectsLabel: "全プロジェクト統合",
    projectSelectorHeading: "対象プロジェクト",
    yearSelectorHeading: "表示期間",
    matrixHeading: "工程別 達成ヒートマップ",
    drilldownHeading: "タスク単位 充足マップ",
    calendarHeading: "年間アクティビティ推移",
    legendLess: "少",
    legendMore: "多",
    legendReview: "確認待ち",
    legendBlocked: "停止",
    lastYearOption: "直近1年間",
    emptyUnitsMessage: "表示対象のタスク項目はありません",
    loadingMessage: "進捗データを読み込んでいます...",
    errorMessage: "進捗データの取得に失敗しました",
    missingHeading: "未完了の内訳",
    sourceHeading: "定義箇所",
    openPreviewButton: "プレビューを拡大表示",
    closeModalButton: "閉じる",
    statusLabels: {
      empty: "未着手",
      partial: "進行中",
      done: "完了",
      review: "確認待ち",
      blocked: "停止"
    },
    metricLabels: {
      all: "すべて",
      code: "コード",
      assets: "アセット",
      tasks: "タスク"
    },
    months: [
      "1月",
      "2月",
      "3月",
      "4月",
      "5月",
      "6月",
      "7月",
      "8月",
      "9月",
      "10月",
      "11月",
      "12月"
    ],
    weekdays: {
      mon: "月",
      wed: "水",
      fri: "金"
    },
    formatPriority: (p) => `優先${p}`,
    formatYearLabel: (y) => `${y}年`,
    formatUnitsSummary: (done, total) => `${done} / ${total} 件完了`,
    formatSlotsSummary: (done, total) => `充足 ${done} / ${total}`,
    formatContributionSummary: (count, periodLabel) =>
      `${periodLabel}のアクティビティ計 ${count.toLocaleString("ja-JP")} 件`,
    formatDayTooltip: (date, count, metricLabel) =>
      count > 0
        ? `${date}（${metricLabel}）: ${count} 件の更新`
        : `${date}（${metricLabel}）: 更新なし`
  },
  en: {
    appSubtitle: "Visual Progress Cockpit",
    reloadButton: "Refresh",
    reloadingButton: "Loading...",
    serverlessBadge: "Standalone File",
    liveBadge: "Live Sync",
    switchLocaleButton: "Switch to Japanese",
    allProjectsLabel: "All Projects",
    projectSelectorHeading: "Projects",
    yearSelectorHeading: "Period",
    matrixHeading: "Stage Completion Matrix",
    drilldownHeading: "Task Unit Completion Grid",
    calendarHeading: "Contribution Activity",
    legendLess: "Less",
    legendMore: "More",
    legendReview: "In Review",
    legendBlocked: "Blocked",
    lastYearOption: "Last 12 months",
    emptyUnitsMessage: "No tracked task units in this selection",
    loadingMessage: "Loading visual progress data...",
    errorMessage: "Failed to load visual progress data",
    missingHeading: "Remaining Items",
    sourceHeading: "Source Reference",
    openPreviewButton: "Open Preview",
    closeModalButton: "Close",
    statusLabels: {
      empty: "Not Started",
      partial: "In Progress",
      done: "Complete",
      review: "In Review",
      blocked: "Blocked"
    },
    metricLabels: {
      all: "All",
      code: "Code",
      assets: "Assets",
      tasks: "Tasks"
    },
    months: [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec"
    ],
    weekdays: {
      mon: "Mon",
      wed: "Wed",
      fri: "Fri"
    },
    formatPriority: (p) => `P${p}`,
    formatYearLabel: (y) => `${y}`,
    formatUnitsSummary: (done, total) => `${done} / ${total} completed`,
    formatSlotsSummary: (done, total) => `Slots ${done} / ${total}`,
    formatContributionSummary: (count, periodLabel) =>
      `${count.toLocaleString("en-US")} contributions in ${periodLabel}`,
    formatDayTooltip: (date, count, metricLabel) =>
      count > 0
        ? `${count} ${metricLabel.toLowerCase()} updates on ${date}`
        : `No ${metricLabel.toLowerCase()} updates on ${date}`
  }
};
