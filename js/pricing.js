/* HomecareOS public software price. One source for the calculator,
   pricing tests, and the sentence used on public pages.

   Monthly software price for an active subscription with at least one
   carer who delivers visits:
     BASE + £10 × max(0, carers − 5)

   Office staff who do not deliver visits, and service users, do not
   change this figure. Telephone support, call minutes, text messages
   and bespoke work are not part of it.

   Annual billing, VAT, pro-rating, inactive accounts and a zero-carer
   subscription are not encoded here. Confirm those with billing before
   publishing an exception.
*/
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.HomecareOSPricing = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  // Only pages that explicitly opt into the new agency offer use £99.
  var BASE = typeof document !== "undefined" && document.currentScript &&
    document.currentScript.getAttribute("data-plan") === "new-agency" ? 99 : 49;
  var INCLUDED = 5;
  var EXTRA = 10;
  var PRICE_LINE = "From £" + BASE + " a month, including 5 carers, then £10 a month for each additional carer.";
  var OFFICE_LINE = "Office staff who do not deliver visits and service users are included at no extra charge.";

  function parseCarerCount(value) {
    if (value === null || value === undefined) return { ok: false, reason: "blank" };
    var text = String(value).trim();
    if (text === "") return { ok: false, reason: "blank" };
    if (!/^[0-9]+$/.test(text)) return { ok: false, reason: "invalid" };
    var carers = Number(text);
    if (!Number.isSafeInteger(carers) || carers < 1) return { ok: false, reason: "invalid" };
    return { ok: true, carers: carers };
  }

  function monthlySoftwarePrice(carers) {
    var parsed = parseCarerCount(carers);
    if (!parsed.ok) return null;
    var extra = parsed.carers > INCLUDED ? parsed.carers - INCLUDED : 0;
    return BASE + extra * EXTRA;
  }

  function separateLines(options) {
    var supportOn = !!(options && options.support);
    return [
      {
        id: "support",
        label: "Telephone support and training",
        status: supportOn ? "Quote required. Not included in the software price." : "Optional. Not included in the software price."
      },
      {
        id: "phone",
        label: "Call minutes and text messages",
        status: "Metered. Priced separately from the software price."
      },
      {
        id: "bespoke",
        label: "Bespoke work",
        status: "Quote required."
      }
    ];
  }

  function quote(options) {
    options = options || {};
    var parsed = parseCarerCount(options.carers);
    var separate = separateLines(options);
    if (!parsed.ok) {
      var message = parsed.reason === "blank"
        ? "Enter how many carers deliver visits. A blank field is not a price."
        : "Enter a whole number of carers who deliver visits. Negative numbers and fractions are not a price.";
      return {
        ok: false,
        carers: null,
        monthly: null,
        message: message,
        priceLine: PRICE_LINE,
        officeLine: OFFICE_LINE,
        separate: separate
      };
    }
    var monthly = monthlySoftwarePrice(parsed.carers);
    var extra = parsed.carers > INCLUDED ? parsed.carers - INCLUDED : 0;
    var breakdown = extra
      ? "£" + BASE + " for the first 5 carers, plus " + extra + " additional carer" + (extra === 1 ? "" : "s") + " at £10 each."
      : "£" + BASE + " a month includes up to 5 carers.";
    return {
      ok: true,
      carers: parsed.carers,
      monthly: monthly,
      message: breakdown,
      priceLine: PRICE_LINE,
      officeLine: OFFICE_LINE,
      separate: separate
    };
  }

  function formatPounds(amount) {
    if (typeof amount !== "number" || !isFinite(amount)) return "";
    var rounded = Math.round(amount * 100) / 100;
    var pounds = Math.round(rounded);
    if (Math.abs(rounded - pounds) < 0.001) return "£" + pounds.toLocaleString("en-GB");
    return "£" + rounded.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  return {
    BASE: BASE,
    INCLUDED: INCLUDED,
    EXTRA: EXTRA,
    PRICE_LINE: PRICE_LINE,
    OFFICE_LINE: OFFICE_LINE,
    parseCarerCount: parseCarerCount,
    monthlySoftwarePrice: monthlySoftwarePrice,
    quote: quote,
    formatPounds: formatPounds
  };
});
