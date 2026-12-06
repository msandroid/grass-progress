import { useCallback, useEffect, useState } from "react";
import type {
  CalendarMetric,
  Locale,
  VisualProgressPayload
} from "../core/types";
import { ContributionGraph } from "./ContributionGraph";
import { DICTIONARIES } from "./i18n";
import { MediaLightbox } from "./MediaLightbox";
import { StageMatrix } from "./StageMatrix";
import { UnitTileGrid } from "./UnitTileGrid";

interface AppProps {
  initialPayload?: VisualProgressPayload;
  serverless?: boolean;
}

export function App({ initialPayload, serverless = false }: AppProps) {
  const [payload, setPayload] = useState<VisualProgressPayload | null>(
    initialPayload ?? null
  );
  const [locale, setLocale] = useState<Locale>(
    initialPayload?.defaultLocale ?? "ja"
  );
  const [loading, setLoading] = useState<boolean>(!initialPayload);
  const [error, setError] = useState<boolean>(false);

  const [selectedProjectId, setSelectedProjectId] = useState<string>("__all__");
  const [selectedStageId, setSelectedStageId] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<number | "rolling">(
    "rolling"
  );
  const [metric, setMetric] = useState<CalendarMetric>("all");
  const [previewMedia, setPreviewMedia] = useState<{
    title: string;
    url: string;
  } | null>(null);

  const dict = DICTIONARIES[locale];

  const fetchLatest = useCallback(async () => {
    if (serverless) return;
    setLoading(true);
    setError(false);
    try {
      const res = await fetch("/api/visual-progress", { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP error");
      const json = (await res.json()) as VisualProgressPayload;
      setPayload((prev) => {
        if (!prev) setLocale(json.defaultLocale);
        return json;
      });
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [serverless]);

  useEffect(() => {
    if (!initialPayload && !serverless) {
      void fetchLatest();
    }
  }, [initialPayload, serverless, fetchLatest]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = payload
      ? `${payload.workspaceName} - ${dict.appSubtitle}`
      : dict.appSubtitle;
  }, [locale, payload, dict]);

  if (!payload) {
    return (
      <main className="gp-shell">
        <div className="gp-card">
          {error ? dict.errorMessage : dict.loadingMessage}
        </div>
      </main>
    );
  }

  const activeCalendar =
    payload.calendarByProject[selectedProjectId] ??
    payload.calendarByProject.__all__ ??
    [];

  return (
    <main className="gp-shell">
      <header className="gp-topbar">
        <div className="gp-title-group">
          <h1 className="gp-title">{payload.workspaceName}</h1>
          <span className="gp-subtitle">{dict.appSubtitle}</span>
          <span className="gp-badge">
            {serverless ? dict.serverlessBadge : dict.liveBadge}
          </span>
        </div>

        <div className="gp-actions">
          {!serverless && (
            <button
              type="button"
              className="gp-btn"
              disabled={loading}
              onClick={() => void fetchLatest()}
            >
              {loading ? dict.reloadingButton : dict.reloadButton}
            </button>
          )}
          <button
            type="button"
            className="gp-btn"
            onClick={() => setLocale((prev) => (prev === "ja" ? "en" : "ja"))}
          >
            {dict.switchLocaleButton}
          </button>
        </div>
      </header>

      <div className="gp-layout">
        <div className="gp-main-stack">
          <StageMatrix
            projects={payload.projects}
            selectedProjectId={selectedProjectId}
            selectedStageId={selectedStageId}
            dict={dict}
            onSelectProjectStage={(projId, stageId) => {
              setSelectedProjectId(projId);
              setSelectedStageId(stageId);
            }}
          />

          <UnitTileGrid
            projects={payload.projects}
            selectedProjectId={selectedProjectId}
            selectedStageId={selectedStageId}
            dict={dict}
            onOpenPreview={(title, url) => setPreviewMedia({ title, url })}
          />

          <ContributionGraph
            days={activeCalendar}
            selectedYear={selectedYear}
            metric={metric}
            onChangeMetric={setMetric}
            dict={dict}
          />
        </div>

        <aside className="gp-rail">
          <div className="gp-rail-section">
            <div className="gp-rail-heading">{dict.projectSelectorHeading}</div>
            <button
              type="button"
              className={`gp-rail-pill ${
                selectedProjectId === "__all__" ? "is-active" : ""
              }`}
              onClick={() => {
                setSelectedProjectId("__all__");
                setSelectedStageId(null);
              }}
            >
              <span>{dict.allProjectsLabel}</span>
            </button>

            {payload.projects.map((proj) => (
              <button
                key={proj.id}
                type="button"
                className={`gp-rail-pill ${
                  selectedProjectId === proj.id ? "is-active" : ""
                }`}
                onClick={() => {
                  setSelectedProjectId(proj.id);
                  setSelectedStageId(null);
                }}
              >
                <span>{proj.name}</span>
                <span>{Math.round(proj.overallRatio * 100)}%</span>
              </button>
            ))}
          </div>

          <div className="gp-rail-section">
            <div className="gp-rail-heading">{dict.yearSelectorHeading}</div>
            <button
              type="button"
              className={`gp-rail-pill ${
                selectedYear === "rolling" ? "is-active" : ""
              }`}
              onClick={() => setSelectedYear("rolling")}
            >
              <span>{dict.lastYearOption}</span>
            </button>

            {payload.availableYears.map((yr) => (
              <button
                key={yr}
                type="button"
                className={`gp-rail-pill ${
                  selectedYear === yr ? "is-active" : ""
                }`}
                onClick={() => setSelectedYear(yr)}
              >
                <span>{dict.formatYearLabel(yr)}</span>
              </button>
            ))}
          </div>
        </aside>
      </div>

      <MediaLightbox
        media={previewMedia}
        dict={dict}
        onClose={() => setPreviewMedia(null)}
      />
    </main>
  );
}
