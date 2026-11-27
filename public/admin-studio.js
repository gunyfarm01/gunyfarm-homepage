// Only enhances the admin catalogue; the complete list works without JavaScript.
const tools = document.querySelector('[data-catalog-tools]');
if (tools) {
  const search = document.getElementById('admin-product-search');
  const status = document.getElementById('admin-product-status');
  const count = document.getElementById('admin-product-count');
  const empty = document.querySelector('[data-catalog-empty]');
  const rows = [...document.querySelectorAll('[data-admin-product]')];
  const filter = () => {
    const words = search.value.trim().toLocaleLowerCase('ko-KR').split(/\s+/).filter(Boolean);
    let visible = 0;
    for (const row of rows) {
      row.hidden = !words.every(word => row.dataset.search.toLocaleLowerCase('ko-KR').includes(word)) || (status.value !== 'all' && row.dataset.status !== status.value);
      if (!row.hidden) visible++;
    }
    count.textContent = `${rows.length}개 중 ${visible}개 상품`;
    empty.hidden = visible > 0 || rows.length === 0;
  };
  search.addEventListener('input', filter);
  status.addEventListener('change', filter);
  tools.hidden = false;
}
