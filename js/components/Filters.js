function selected(value, current) {
  return value === current ? "selected" : "";
}

export function renderFilters(filters, opportunities = []) {
  const regions = Array.from(new Set(opportunities.flatMap((item) => [item.region, item.country]).filter(Boolean))).sort();
  return `
    <form class="filter-panel" data-form="filters">
      <div class="filter-grid">
        <div class="form-row">
          <label for="filter-search">Search tenders</label>
          <input id="filter-search" name="search" data-filter="search" value="${filters.search}" placeholder="Buyer, title, region">
        </div>
        <div class="form-row">
          <label for="filter-region">Region</label>
          <select id="filter-region" name="region" data-filter="region">
            <option value="all">All regions</option>
            ${regions.map((region) => `<option value="${region}" ${selected(region, filters.region)}>${region}</option>`).join("")}
          </select>
        </div>
        <div class="form-row">
          <label for="filter-status">Status</label>
          <select id="filter-status" name="status" data-filter="status">
            <option value="all" ${selected("all", filters.status)}>All statuses</option>
            <option value="watching" ${selected("watching", filters.status)}>Watching</option>
            <option value="qualifying" ${selected("qualifying", filters.status)}>Qualifying</option>
            <option value="bid_ready" ${selected("bid_ready", filters.status)}>Bid ready</option>
            <option value="submitted" ${selected("submitted", filters.status)}>Submitted</option>
          </select>
        </div>
        <div class="form-row">
          <label for="filter-score">Minimum score</label>
          <select id="filter-score" name="minScore" data-filter="minScore">
            <option value="0" ${selected("0", filters.minScore)}>Any score</option>
            <option value="60" ${selected("60", filters.minScore)}>60+</option>
            <option value="75" ${selected("75", filters.minScore)}>75+</option>
            <option value="85" ${selected("85", filters.minScore)}>85+</option>
          </select>
        </div>
      </div>
    </form>
  `;
}
