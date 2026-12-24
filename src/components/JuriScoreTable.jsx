import { Fragment, memo, useCallback, useMemo } from "react";
import { buildScoringItemNumbers } from "../utils/scoring-preview.js";

const JuriScoreItemRow = memo(function JuriScoreItemRow({
  field,
  index,
  value,
  reason,
  scoreColumnCount,
  readOnly,
  fieldRefs,
  onZero,
  onSelect
}) {
  const zeroSelected = String(value) === "0";
  const note = value === "" ? "—" : String(value);
  const refRow = useCallback((node) => {
    if (fieldRefs?.current) fieldRefs.current[field.id] = node;
  }, [field.id, fieldRefs]);
  return <tr className="juri-score-item-row" ref={refRow} tabIndex={readOnly ? undefined : -1}>
    <td className="juri-score-sticky-number">{index + 1}</td>
    <td className="juri-score-sticky-item"><strong title={field.name}>{field.name}</strong></td>
    <td className="juri-score-zero-cell">
      {readOnly
        ? <span role="radio" aria-checked={zeroSelected} aria-disabled="true" className={`juri-score-static-choice${zeroSelected ? " is-selected" : ""}`}>0</span>
        : <button type="button" role="radio" aria-checked={zeroSelected} aria-label={`Nilai 0 untuk ${field.name}`} className={zeroSelected ? "is-selected" : ""} onClick={() => onZero(field)}>0</button>}
    </td>
    {Array.from({ length: scoreColumnCount }, (_, optionIndex) => {
      const option = field.scoreColumns[optionIndex];
      if (!option) return <td className="juri-score-empty-cell" key={`${field.id}:empty:${optionIndex}`} />;
      const selected = String(option.value) === String(value);
      return <td key={`${field.id}:${option.value}`} style={option.color ? { backgroundColor: option.color } : undefined}>
        {readOnly
          ? <span role="radio" aria-checked={selected} aria-disabled="true" className={`juri-score-static-choice${selected ? " is-selected" : ""}`}>{option.value}</span>
          : <button type="button" role="radio" aria-checked={selected} aria-label={`${option.levelName}, nilai ${option.value}, item ${field.name}`} title={`${option.levelName} · ${option.value}`} className={selected ? "is-selected" : ""} onClick={() => onSelect(field, option)}>{option.value}</button>}
      </td>;
    })}
    <td className="juri-score-reason-cell" title={reason || undefined}>{note}</td>
  </tr>;
});

function JuriScoreTable({
  categories,
  scoreColumnCount,
  scoreColumnLabels,
  values,
  reasons,
  onSelect,
  onZero,
  fieldRefs,
  readOnly = false,
  cardLayout = false,
  showSubtotals = false,
  subtotalLabel,
  forceDesktopTable = false,
  firstItemNumber = 1
}) {
  const cleanCategoryName = useCallback((name) => String(name || "").replace(/^unsur\s+/i, "").trim(), []);
  const formatter = useMemo(() => new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }), []);
  const subtotals = useMemo(() => new Map(categories.map((category) => [
    category.id || category.name,
    category.fields.reduce((sum, field) => sum + (Number(values[field.id]) || 0) * (Number(field.weight) || 0), 0)
  ])), [categories, values]);
  const formatScore = useCallback((value) => formatter.format(value), [formatter]);
  const subtotalText = useCallback((category) => (
    typeof subtotalLabel === "function"
      ? subtotalLabel(category)
      : subtotalLabel || `Subtotal ${cleanCategoryName(category.name)}`
  ), [cleanCategoryName, subtotalLabel]);
  const itemNumbers = useMemo(() => buildScoringItemNumbers(categories, firstItemNumber), [categories, firstItemNumber]);
  if (cardLayout && !forceDesktopTable) {
    return <div className="juri-score-table-shell"><div className="juri-score-cards">
      {categories.map((category, categoryIndex) => <section className="juri-score-category-card hud-card" key={category.id || category.name}>
        <h3>{cleanCategoryName(category.name)}</h3>
        <div className="juri-score-category-fields">
          {category.fields.map((field, index) => {
            const itemNumber = itemNumbers[categoryIndex][index];
            const currentValue = values[field.id] ?? "";
            const zeroSelected = String(currentValue) === "0";
            return <article
              className="juri-score-aspect-card hud-card"
              key={field.id}
              ref={(node) => {
                if (fieldRefs?.current) fieldRefs.current[field.id] = node;
              }}
              tabIndex={readOnly ? undefined : -1}
            >
              <div className="juri-score-aspect-heading">
                <span>{itemNumber}</span>
                <div><strong title={field.name}>{field.name}</strong></div>
              </div>
              <div className="juri-score-aspect-options">
                {readOnly
                  ? <span role="radio" aria-checked={zeroSelected} aria-disabled="true" className={`juri-score-card-choice font-mono tabular-nums${zeroSelected ? " is-selected" : ""}`}>0</span>
                  : <button type="button" role="radio" aria-checked={zeroSelected} aria-label={`Nilai 0 untuk ${field.name}`} className={`juri-score-card-choice font-mono tabular-nums${zeroSelected ? " is-selected" : ""}`} onClick={() => onZero(field)}>0</button>}
                {field.scoreColumns.filter(Boolean).map((option, optionIndex) => {
                  const selected = String(option.value) === String(currentValue);
                  return <Fragment key={`${field.id}:${option.value}:${optionIndex}`}>
                    {readOnly
                      ? <span role="radio" aria-checked={selected} aria-disabled="true" className={`juri-score-card-choice font-mono tabular-nums${selected ? " is-selected" : ""}`}>{option.value}</span>
                      : <button type="button" role="radio" aria-checked={selected} aria-label={`${option.levelName}, nilai ${option.value}, item ${field.name}`} title={`${option.levelName} · ${option.value}`} className={`juri-score-card-choice font-mono tabular-nums${selected ? " is-selected" : ""}`} onClick={() => onSelect(field, option)}>{option.value}</button>}
                  </Fragment>;
                })}
              </div>
              {zeroSelected && <p className="juri-score-aspect-reason">{reasons[field.id] || "Pilih alasan nilai 0."}</p>}
            </article>;
          })}
        </div>
        {showSubtotals && <p className="juri-score-card-subtotal">
          {subtotalText(category)}: <strong className="font-mono tabular-nums">
            {formatScore(subtotals.get(category.id || category.name) || 0)}
          </strong>
        </p>}
      </section>)}
    </div></div>;
  }

  const shellClassName = forceDesktopTable
    ? "juri-score-table-shell juri-score-table-shell--desktop-fixed"
    : "juri-score-table-shell";
  const wrapClassName = forceDesktopTable
    ? "juri-score-table-scroll juri-score-table-wrap--desktop-fixed !overflow-x-auto !rounded-2xl"
    : "juri-score-table-scroll !overflow-x-auto !rounded-2xl";
  const tableClassName = forceDesktopTable
    ? "juri-score-table juri-score-table--desktop-fixed"
    : "juri-score-table";
  return <div className={shellClassName}><div className="juri-score-table-container">
    {forceDesktopTable && <p className="juri-score-table-hint juri-score-table-hint--desktop-fixed">Geser tabel ke samping untuk melihat seluruh nilai</p>}
    <div className={wrapClassName} role="region" aria-label="Tabel penilaian, geser horizontal untuk melihat semua kolom" tabIndex={0}><table className={tableClassName}>
    <colgroup>
      <col className="juri-score-number-column" />
      <col className="juri-score-item-column" />
      <col className="juri-score-zero-column" />
      {scoreColumnLabels.map((column, index) => <col className="juri-score-value-column" key={`${column.name}-${index}`} />)}
      <col className="juri-score-note-column" />
    </colgroup>
    <thead>
      <tr><th className="juri-score-sticky-number" rowSpan={2}>NO</th><th className="juri-score-sticky-item" rowSpan={2}>GERAKAN</th><th></th><th colSpan={scoreColumnCount}>NILAI</th><th rowSpan={2}>KET</th></tr>
      <tr><th className="juri-score-zero-heading">0</th>{scoreColumnLabels.map((column, index) => (
        <th key={index} style={column.color ? { backgroundColor: column.color, color: "#172334" } : undefined}>{column.name}</th>
      ))}</tr>
    </thead>
    <tbody>{categories.map((category, categoryIndex) => <Fragment key={category.id || category.name}>
      <tr className="juri-score-category-row"><th colSpan={scoreColumnCount + 4}>{cleanCategoryName(category.name)}</th></tr>
      {category.fields.map((field, index) => <JuriScoreItemRow
        key={field.id}
        field={field}
        index={itemNumbers[categoryIndex][index] - 1}
        value={values[field.id] ?? ""}
        reason={reasons[field.id]}
        scoreColumnCount={scoreColumnCount}
        readOnly={readOnly}
        fieldRefs={fieldRefs}
        onZero={onZero}
        onSelect={onSelect}
      />)}
      {showSubtotals && <tr className="juri-score-category-total-row">
        <th colSpan={scoreColumnCount + 2} scope="row">{subtotalText(category)}</th>
        <td colSpan={2} className="font-mono tabular-nums">{formatScore(subtotals.get(category.id || category.name) || 0)}</td>
      </tr>}
    </Fragment>)}</tbody>
  </table></div>
    {!forceDesktopTable && <p className="juri-score-table-hint" aria-hidden="true">Geser tabel ke samping untuk melihat semua nilai <span>→</span></p>}
  </div></div>;
}

export default memo(JuriScoreTable);
