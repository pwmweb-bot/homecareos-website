// Optional browser integration. No network, UI mutations or account access.
(async function () {
  'use strict';
  try {
    const context = document.modelContext || navigator.modelContext;
    if (!context || typeof context.registerTool !== 'function') return;
    const pricing = window.HomecareOSPricing;
    if (!pricing) return;
    // Keep the annual total in pence within the safe integer range.
    const maximum = Math.floor((Number.MAX_SAFE_INTEGER / 1200 - pricing.BASE) / pricing.EXTRA);
    await context.registerTool({
      name: 'quote_homecareos',
      description: 'Estimate the new UK agency software subscription in GBP, monthly and annually, before VAT. Count only carers who deliver visits. Does not create a subscription.',
      annotations: { readOnlyHint: true, consequentialHint: false },
      inputSchema: {
        type: 'object',
        properties: {
          carers: { type: 'integer', minimum: 1, maximum, description: 'Number of carers who deliver visits, excluding office-only staff.' }
        },
        required: ['carers'],
        additionalProperties: false
      },
      execute(input) {
        if (!input || Object.keys(input).length !== 1 || !Number.isSafeInteger(input.carers) ||
            input.carers < 1 || input.carers > maximum) {
          throw new TypeError('Supply only a positive whole number of carers within the supported range.');
        }
        const quote = pricing.quote({carers: input.carers});
        return {
          plan: 'New agency software', carers: quote.carers, currency: 'GBP',
          monthly: quote.monthly, annualPaidUpfront: pricing.annualPrice(quote.monthly),
          annualDiscountPercent: pricing.ANNUAL_DISCOUNT,
          breakdown: quote.message, included: quote.officeLine,
          separate: quote.separate.map(line => line.label),
          exclusions: 'Excludes VAT and pro-rating. Existing customer rates may differ.',
          source: 'https://www.homecareos.co.uk/pricing.html'
        };
      }
    });
  } catch (error) {
    // Unsupported browser versions must not interrupt the public calculator.
    console.warn('HomecareOS pricing tool unavailable', error.name);
  }
})();
