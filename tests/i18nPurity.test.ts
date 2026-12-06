import { describe, expect, it } from "vitest";
import { DICTIONARIES } from "../src/ui/i18n";

describe("UI i18n strict language separation", () => {
  it("contains zero ASCII Latin words in Japanese UI dictionary", () => {
    const ja = DICTIONARIES.ja;
    const sampleStrings: string[] = [
      ja.appSubtitle,
      ja.reloadButton,
      ja.reloadingButton,
      ja.serverlessBadge,
      ja.liveBadge,
      ja.switchLocaleButton,
      ja.allProjectsLabel,
      ja.projectSelectorHeading,
      ja.yearSelectorHeading,
      ja.matrixHeading,
      ja.drilldownHeading,
      ja.calendarHeading,
      ja.legendLess,
      ja.legendMore,
      ja.legendReview,
      ja.legendBlocked,
      ja.lastYearOption,
      ja.emptyUnitsMessage,
      ja.loadingMessage,
      ja.errorMessage,
      ja.missingHeading,
      ja.sourceHeading,
      ja.openPreviewButton,
      ja.closeModalButton,
      ...Object.values(ja.statusLabels),
      ...Object.values(ja.metricLabels),
      ...ja.months,
      ...Object.values(ja.weekdays),
      ja.formatPriority(1),
      ja.formatYearLabel(2026),
      ja.formatUnitsSummary(5, 10),
      ja.formatSlotsSummary(2, 4),
      ja.formatContributionSummary(120, ja.lastYearOption),
      ja.formatDayTooltip("2026-12-07", 4, ja.metricLabels.code),
      ja.formatDayTooltip("2026-12-07", 0, ja.metricLabels.code)
    ];

    for (const s of sampleStrings) {
      expect(s, `Unexpected ASCII letters in ja string: "${s}"`).not.toMatch(
        /[A-Za-z]/
      );
    }
  });

  it("contains zero CJK characters in English UI dictionary", () => {
    const en = DICTIONARIES.en;
    const sampleStrings: string[] = [
      en.appSubtitle,
      en.reloadButton,
      en.reloadingButton,
      en.serverlessBadge,
      en.liveBadge,
      en.switchLocaleButton,
      en.allProjectsLabel,
      en.projectSelectorHeading,
      en.yearSelectorHeading,
      en.matrixHeading,
      en.drilldownHeading,
      en.calendarHeading,
      en.legendLess,
      en.legendMore,
      en.legendReview,
      en.legendBlocked,
      en.lastYearOption,
      en.emptyUnitsMessage,
      en.loadingMessage,
      en.errorMessage,
      en.missingHeading,
      en.sourceHeading,
      en.openPreviewButton,
      en.closeModalButton,
      ...Object.values(en.statusLabels),
      ...Object.values(en.metricLabels),
      ...en.months,
      ...Object.values(en.weekdays),
      en.formatPriority(1),
      en.formatYearLabel(2026),
      en.formatUnitsSummary(5, 10),
      en.formatSlotsSummary(2, 4),
      en.formatContributionSummary(120, en.lastYearOption),
      en.formatDayTooltip("2026-12-07", 4, en.metricLabels.code)
    ];

    for (const s of sampleStrings) {
      expect(s, `Unexpected CJK characters in en string: "${s}"`).not.toMatch(
        /[\u3040-\u30ff\u4e00-\u9faf]/
      );
    }
  });
});
