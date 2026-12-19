// Optional browser integration. No network, UI mutations or account access.
(async function () {
  'use strict';
  try {
    const context = document.modelContext || navigator.modelContext;
    if (!context || typeof context.registerTool !== 'function') return;
    const origin = 'https://www.homecareos.co.uk/';
    const features = {
      scheduling: ['Match uncovered visits by availability, continuity and travel time.', 'scheduling'],
      routes: ['Review travel time between calls and plan runs geographically.', 'route-planning'],
      compliance: ['Schedule audits, record incidents and track safeguarding concerns.', 'compliance'],
      recruitment: ['Track applicants, references and background checks.', 'recruitment'],
      staffing: ['Monitor training and DBS expiry dates.', 'staff-management'],
      finance: ['Separate paid and charged time for invoices and payroll exports.', 'finance'],
      records: ['Keep care plans, notes and observations together with an audit trail.', 'care-records'],
      eMAR: ['Record medication administration in the carer app, including offline.', 'mobile-app']
    };
    const nations = {
      England: 'Care Quality Commission (CQC)',
      Scotland: 'Care Inspectorate',
      Wales: 'Care Inspectorate Wales (CIW)',
      'Northern Ireland': 'Regulation and Quality Improvement Authority (RQIA)'
    };
    const guides = {
      "Birdie": "compare-birdie.html",
      "CarePlanner": "compare-careplanner.html",
      "Log my Care": "compare-logmycare.html",
      "Nourish": "compare-nourish.html",
      "Person Centred Software": "compare-pcs.html",
      "everyLIFE PASS": "compare-everylife.html",
      "Care Control": "compare-carecontrol.html",
      "CareCallAI": "compare-carecallai.html",
      "QuikPlan": "compare-quikplan.html",
      "OnePlan": "compare-oneplan.html",
      "Care Daily": "compare-caredaily.html",
      "Brevy Care": "compare-brevy.html",
      "CareLineLive": "carelinelive-alternatives.html"
    };

    async function lookup(name, description, key, catalogue, result) {
      try {
        await context.registerTool({
          name, description,
          annotations: { readOnlyHint: true, consequentialHint: false },
          inputSchema: {
            type: 'object',
            properties: { [key]: { type: 'string', enum: Object.keys(catalogue) } },
            required: [key], additionalProperties: false
          },
          execute(input) {
            if (!input || typeof input !== 'object' || Array.isArray(input) ||
                Object.keys(input).length !== 1 || !Object.hasOwn(input, key) ||
                typeof input[key] !== 'string' || !Object.hasOwn(catalogue, input[key])) {
              throw new TypeError('Supply one listed ' + key + '.');
            }
            return result(input[key], catalogue[input[key]]);
          }
        });
      } catch (error) {
        console.warn(name + ' unavailable', error?.name);
      }
    }

    const pricing = window.HomecareOSPricing;
    const registrations = [
      lookup('find_homecareos_feature', 'Find a HomecareOS capability and its public guide by topic.',
        'topic', features, (topic, [summary, slug]) => ({
          topic, summary, source: origin + 'features-' + slug + '.html'
        })),
      lookup('homecareos_compliance', 'Check HomecareOS framework coverage for a UK home care agency by nation.',
        'nation', nations, (nation, regulator) => ({
          nation, regulator, frameworkIncluded: true,
          support: 'Scheduled audits, self-assessments and incident records. Software cannot guarantee compliance.',
          source: origin + 'blog/home-care-compliance-four-uk-nations.html'
        })),
      lookup('compare_homecareos', 'Find the HomecareOS comparison or alternatives guide for a named provider.',
        'provider', guides, (provider, path) => ({
          provider, publisher: 'HomecareOS', source: origin + path,
          guidance: 'Confirm current pricing and terms directly with each provider.'
        }))
    ];
    if (!pricing) return Promise.all(registrations);
    // Keep the annual total in pence within the safe integer range.
    const maximum = Math.floor((Number.MAX_SAFE_INTEGER / 1200 - pricing.BASE) / pricing.EXTRA);
    registrations.push(context.registerTool({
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
    }));
    await Promise.all(registrations);
  } catch (error) {
    // Unsupported browser versions must not interrupt the public calculator.
    console.warn('HomecareOS pricing tool unavailable', error.name);
  }
})();
