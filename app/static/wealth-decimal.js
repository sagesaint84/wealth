(() => {
  'use strict';

  // Add exact decimal strings at a common scale within each currency.
  function exactAmounts(values,currency,formatMoney) {
    if (values.some(v => typeof v !== 'string' || !/^\d{1,40}(?:\.\d{1,36})?$/.test(v))) return null;
    const parts = values.map(v => v.split('.'));
    const scale = parts.reduce((n,[,fraction='']) => Math.max(n,fraction.length),0);
    const units = parts.map(([whole,fraction='']) => BigInt(whole + fraction.padEnd(scale,'0')));
    const format = value => {
      const digits = value.toString().padStart(scale+1,'0');
      return formatMoney(scale ? digits.slice(0,-scale) + '.' + digits.slice(-scale) : digits,currency);
    };
    const whole = value => (value + 10n ** BigInt(scale) / 2n) / (10n ** BigInt(scale));
    const fixed = (value, places) => {
      const shift = scale - places;
      const rounded = shift > 0 ? (value + 10n ** BigInt(shift) / 2n) / 10n ** BigInt(shift) :
        value * 10n ** BigInt(-shift);
      const digits = rounded.toString().padStart(places+1,'0');
      return places ? digits.slice(0,-places) + '.' + digits.slice(-places) : digits;
    };
    return {units,total:units.reduce((a,b) => a+b,0n),format,whole,fixed};
  }

  // Keep decimal multiplication exact until the displayed KRW amount is rounded.
  function krwAmount(amount,rate) {
    const decimal = value => {
      const s = String(value ?? '');
      if (!/^\d{1,20}(?:\.\d{1,18})?$/.test(s)) return null;
      const [a,b=''] = s.split('.');
      return [BigInt(a+b),b.length];
    };
    const a = decimal(amount), b = decimal(rate);
    if (!a || !b || b[0] <= 0n) return null;
    const scale = a[1]+b[1], digits = (a[0]*b[0]).toString().padStart(scale+1,'0');
    return scale ? digits.slice(0,-scale)+'.'+digits.slice(-scale) : digits;
  }
  window.WealthDecimal = Object.freeze({ exactAmounts, krwAmount });
})();
