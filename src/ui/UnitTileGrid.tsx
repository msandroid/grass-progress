import { useState } from "react";
import type { ProjectVisualSummary, StageSummary, UnitTile } from "../core/types";
import type { UiDictionary } from "./i18n";

interface UnitTileGridProps {
  projects: ProjectVisualSummary[];
  selectedProjectId: string;
  selectedStageId: string | null;
  dict: UiDictionary;
  onOpenPreview: (title: string, url: string) => void;
}

export function UnitTileGrid({
  projects,
  selectedProjectId,
  selectedStageId,
  dict,
  onOpenPreview
}: UnitTileGridProps) {
  const [inspectedUnit, setInspectedUnit] = useState<{
    projectName: string;
    stageLabel: string;
    unit: UnitTile;
  } | null>(null);

  const visibleProjects =
    selectedProjectId === "__all__"
      ? projects
      : projects.filter((p) => p.id === selectedProjectId);

  const stageBlocks: Array<{
    key: string;
    projectName: string;
    stage: StageSummary;
  }> = [];

  for (const proj of visibleProjects) {
    for (const stage of proj.stages) {
      if (selectedStageId && stage.id !== selectedStageId) continue;
      stageBlocks.push({
        key: `${proj.id}::${stage.id}`,
        projectName: proj.name,
        stage
      });
    }
  }

  const totalShownUnits = stageBlocks.reduce(
    (sum, b) => sum + b.stage.units.length,
    0
  );
  const totalDoneShown = stageBlocks.reduce(
    (sum, b) => sum + b.stage.doneUnits,
    0
  );

  return (
    <section className="gp-card">
      <div className="gp-card-header">
        <h2 className="gp-card-title">{dict.drilldownHeading}</h2>
        <span className="gp-card-meta">
          {dict.formatUnitsSummary(totalDoneShown, totalShownUnits)}
        </span>
      </div>

      {totalShownUnits === 0 ? (
        <div className="gp-card-meta">{dict.emptyUnitsMessage}</div>
      ) : (
        <div className="gp-unit-stages">
          {stageBlocks.map(({ key, projectName, stage }) => (
            <div key={key} className="gp-unit-stage-block">
              <div className="gp-unit-stage-header">
                <span>
                  {visibleProjects.length > 1
                    ? `${projectName} / ${stage.label}`
                    : stage.label}
                </span>
                <span>
                  {stage.doneUnits}/{stage.totalUnits}
                </span>
              </div>

              <div className="gp-tile-grid">
                {stage.units.map((unit) => {
                  const statusRing =
                    unit.status === "blocked"
                      ? "status-ring-blocked"
                      : unit.status === "review"
                        ? "status-ring-review"
                        : "";
                  const isInspected = inspectedUnit?.unit.id === unit.id &&
                    inspectedUnit?.stageLabel === stage.label;
                  const tooltip = `${unit.id}: ${unit.title} (${dict.statusLabels[unit.status]} ${unit.doneSlots}/${unit.totalSlots})`;

                  return (
                    <button
                      key={`${key}::${unit.id}`}
                      type="button"
                      title={tooltip}
                      aria-label={tooltip}
                      className={`gp-unit-tile grass-lv-${unit.level} ${statusRing} ${
                        isInspected ? "is-inspected" : ""
                      }`}
                      onClick={() =>
                        setInspectedUnit({
                          projectName,
                          stageLabel: stage.label,
                          unit
                        })
                      }
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {inspectedUnit && (
        <div className="gp-inspector">
          <div className="gp-inspector-top">
            <span className="gp-inspector-title">
              {inspectedUnit.unit.id}: {inspectedUnit.unit.title}
            </span>
            {inspectedUnit.unit.previewUrl && (
              <button
                type="button"
                className="gp-btn"
                onClick={() =>
                  onOpenPreview(
                    inspectedUnit.unit.title,
                    inspectedUnit.unit.previewUrl!
                  )
                }
              >
                {dict.openPreviewButton}
              </button>
            )}
          </div>

          <div className="gp-inspector-meta">
            <span>
              {inspectedUnit.projectName} / {inspectedUnit.stageLabel}
            </span>
            <span>{dict.statusLabels[inspectedUnit.unit.status]}</span>
            <span>
              {dict.formatSlotsSummary(
                inspectedUnit.unit.doneSlots,
                inspectedUnit.unit.totalSlots
              )}
            </span>
            {inspectedUnit.unit.sourceRef && (
              <span>
                {dict.sourceHeading}: {inspectedUnit.unit.sourceRef}
              </span>
            )}
          </div>

          {inspectedUnit.unit.missingItems &&
            inspectedUnit.unit.missingItems.length > 0 && (
              <div>
                <div className="gp-card-meta">{dict.missingHeading}:</div>
                <ul className="gp-missing-list">
                  {inspectedUnit.unit.missingItems.map((m, idx) => (
                    <li key={idx}>{m}</li>
                  ))}
                </ul>
              </div>
            )}
        </div>
      )}

      <div className="gp-legend-bar">
        <div className="gp-legend-group">
          <span className="gp-legend-swatch grass-lv-2 status-ring-review" />
          <span>{dict.legendReview}</span>
          <span
            className="gp-legend-swatch grass-lv-1 status-ring-blocked"
            style={{ marginLeft: 8 }}
          />
          <span>{dict.legendBlocked}</span>
        </div>

        <div className="gp-legend-group">
          <span>{dict.legendLess}</span>
          <span className="gp-legend-swatch grass-lv-0" />
          <span className="gp-legend-swatch grass-lv-1" />
          <span className="gp-legend-swatch grass-lv-2" />
          <span className="gp-legend-swatch grass-lv-3" />
          <span className="gp-legend-swatch grass-lv-4" />
          <span>{dict.legendMore}</span>
        </div>
      </div>
    </section>
  );
}
