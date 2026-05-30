export function renderKpiCard({ label, value, delta, tone = "" }) {
  const textValue = String(value ?? "");
  const numericValue = typeof value === "number" || /^-?\d+(\.\d+)?$/.test(textValue.trim())
    ? Number(value)
    : null;
  const countAttr = numericValue === null ? "" : ` data-count-to="${numericValue}"`;
  return `
    <article class="kpi-card ${tone}">
      <span>${label}</span>
      <strong${countAttr}>${textValue}</strong>
      ${delta ? `<small>${delta}</small>` : ""}
    </article>
  `;
}
