// Progressive enhancement: the ordinary form still handles cart and checkout.
const form = document.querySelector('#product-purchase-form');
if (form) {
 const option = form.querySelector('#product-option');
 const quantity = form.querySelector('#product-quantity');
 const total = form.querySelector('#product-total');
 const stock = form.querySelector('#product-stock');
 const steps = [...form.querySelectorAll('[data-quantity-step]')];
 const money = value => Number(value).toLocaleString('ko-KR') + '원';
 const limit = () => Math.max(1, Math.min(100, Number(option.selectedOptions[0]?.dataset.stock) || 0));
 function update(normalize = false) {
  const selected = option.selectedOptions[0];
  const unavailable = option.disabled || !selected || selected.disabled;
  const maximum = limit();
  quantity.max = String(maximum);
  if (normalize && !unavailable) quantity.value = String(Math.max(1, Math.min(maximum, Math.floor(Number(quantity.value)) || 1)));
  const value = Number(quantity.value);
  const valid = !unavailable && quantity.value !== '' && Number.isInteger(value) && value >= 1 && value <= maximum;
  total.textContent = unavailable ? '품절' : valid ? money(Number(selected.dataset.price) * value) : '수량을 확인해주세요';
  stock.textContent = unavailable ? '재입고를 기다리고 있어요' : '재고 ' + selected.dataset.stock + '개';
  for (const button of steps) {
   button.hidden = false;
   button.disabled = unavailable || (Number(button.dataset.quantityStep) < 0 ? value <= 1 : value >= maximum);
  }
 }
 for (const button of steps) button.addEventListener('click', () => {
  quantity.value = String((Number(quantity.value) || 1) + Number(button.dataset.quantityStep));
  update(true);
 });
 option.addEventListener('change', () => update(true));
 quantity.addEventListener('input', () => update());
 quantity.addEventListener('blur', () => update(true));
 window.addEventListener('pageshow', () => update());
 form.querySelector('[data-product-tally]').hidden = false;
 update();
}
