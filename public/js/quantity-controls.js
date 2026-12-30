(function () {
  document.querySelectorAll('[data-quantity-control]').forEach(function (control) {
    var input = control.querySelector('input[type="number"]');
    if (!input) return;

    control.querySelectorAll('[data-qty-step]').forEach(function (button) {
      button.addEventListener('click', function () {
        if (input.disabled) return;

        var min = input.min === '' ? -Infinity : Number(input.min);
        var max = input.max === '' ? Infinity : Number(input.max);
        var current = input.value === '' ? (Number.isFinite(min) ? min : 0) : Number(input.value);
        var next = current + Number(button.getAttribute('data-qty-step'));
        input.value = String(Math.min(max, Math.max(min, next)));
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });
    });
  });
})();
