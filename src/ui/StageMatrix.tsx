import type { ProjectVisualSummary } from "../core/types";
import type { UiDictionary } from "./i18n";

interface StageMatrixProps {
  projects: ProjectVisualSummary[];
  selectedProjectId: string;
  selectedStageId: string | null;
  dict: UiDictionary;
  onSelectProjectStage: (projectId: string, stageId: string | null) => void;
}

export function StageMatrix({
  projects,
  selectedProjectId,
  selectedStageId,
  dict,
  onSelectProjectStage
}: StageMatrixProps) {
  const totalDone = projects.reduce((acc, p) => acc + p.doneUnits, 0);
  const totalUnits = projects.reduce((acc, p) => acc + p.totalUnits, 0);

  return (
    <section className="gp-card">
      <div className="gp-card-header">
        <h2 className="gp-card-title">{dict.matrixHeading}</h2>
        <span className="gp-card-meta">
          {dict.formatUnitsSummary(totalDone, totalUnits)}
        </span>
      </div>

      <div className="gp-matrix-list">
        {projects.map((proj) => {
          const isSelectedProj = selectedProjectId === proj.id;
          const pct = Math.round(proj.overallRatio * 100);

          return (
            <div
              key={proj.id}
              className={`gp-matrix-row ${isSelectedProj ? "is-selected" : ""}`}
              onClick={() => onSelectProjectStage(proj.id, null)}
            >
              <div className="gp-proj-label">
                <span className="gp-prio-tag">
                  {dict.formatPriority(proj.priority)}
                </span>
                <span className="gp-proj-name" title={proj.name}>
                  {proj.name}
                </span>
              </div>

              <div className="gp-stage-cells">
                {proj.stages.map((st) => {
                  const isStageActive =
                    isSelectedProj && selectedStageId === st.id;
                  const ringClass =
                    st.blockedCount > 0
                      ? "status-ring-blocked"
                      : st.reviewCount > 0
                        ? "status-ring-review"
                        : "";

                  return (
                    <button
                      key={st.id}
                      type="button"
                      className={`gp-stage-pill ${isStageActive ? "is-active" : ""}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectProjectStage(
                          proj.id,
                          isStageActive ? null : st.id
                        );
                      }}
                    >
                      <span
                        className={`gp-stage-swatch grass-lv-${st.level} ${ringClass}`}
                      />
                      <span>{st.label}</span>
                      <span className="gp-stage-count">
                        {st.doneUnits}/{st.totalUnits}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="gp-proj-pct">{pct}%</div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
