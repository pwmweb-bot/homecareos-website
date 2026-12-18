#!/usr/bin/env node
"use strict";

var fs = require("fs");
var path = require("path");
var pricing = require("../js/pricing.js");

var failed = 0;

function assert(cond, message) {
  if (!cond) {
    failed += 1;
    console.error("FAIL: " + message);
  }
}

var expected = {
  1: 99,
  5: 99,
  6: 109,
  10: 149,
  20: 249,
  30: 349,
  50: 549,
  100: 1049,
  200: 2049
};

Object.keys(expected).forEach(function (carers) {
  var monthly = pricing.monthlySoftwarePrice(carers);
  assert(monthly === expected[carers], carers + " carers should be £" + expected[carers] + ", got " + monthly);
  var withIgnored = pricing.quote({
    carers: carers,
    officeStaff: 40,
    serviceUsers: 500,
    support: true
  });
  assert(withIgnored.ok && withIgnored.monthly === expected[carers],
    "office staff, service users and support must not change the price for " + carers + " carers");
});

["", "   ", null, undefined].forEach(function (value) {
  var result = pricing.quote({ carers: value });
  assert(!result.ok && result.monthly === null, "blank input must not produce a price: " + JSON.stringify(value));
});

["-1", "-0", "6.5", "6.0", "1e2", "10 carers", "£10", "1.5", "0", "00"].forEach(function (value) {
  var result = pricing.quote({ carers: value });
  assert(!result.ok && result.monthly === null, "rejected input must not produce a price: " + value + " -> " + result.monthly);
});

assert(pricing.PRICE_LINE.indexOf("£99") === 5, "public price sentence must start with the price");
assert(pricing.PRICE_LINE === "From £99 a month, including 5 carers, then £10 a month for each additional carer.",
  "canonical price sentence drifted");
assert(!/free/i.test(pricing.PRICE_LINE + pricing.OFFICE_LINE), "pricing copy must not use the word free");

var support = pricing.quote({ carers: "10", support: true });
assert(support.separate.some(function (line) {
  return line.id === "support" && /quote required/i.test(line.status);
}), "support must stay a separate quote");
assert(support.separate.some(function (line) {
  return line.id === "phone" && /separately/i.test(line.status);
}), "phone usage must stay separate");
assert(support.separate.some(function (line) {
  return line.id === "bespoke" && /quote required/i.test(line.status);
}), "bespoke work must stay a quote");

assert(pricing.formatPounds(pricing.monthlySoftwarePrice(5) * 12 * 0.8) === "£950.40", "annual five-carer example");
var root = path.join(__dirname, "..");
var legacy = [
  [/(?:£|&pound;|&#163;)49\b|"price"\s*:\s*"?49\b/i, "outdated public base price"],
  [/5 free carers/i, "old five-carer offer"],
  [/five free carers/i, "old five-carer offer"],
  [/free for your first five/i, "old five-carer offer"],
  [/an cover finder/i, "cover finder typo"]
];

function walk(dir, found) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach(function (entry) {
    if (entry.name === "node_modules" || entry.name === ".git" || entry.name === "video" || entry.name === "lottie") return;
    var full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, found);
    else if (/\.(html|js|md|json|xml|txt)$/.test(entry.name)) found.push(full);
  });
}

var files = [];
walk(root, files);
files.forEach(function (file) {
  if (file === __filename) return;
  var text = fs.readFileSync(file, "utf8");
  legacy.forEach(function (rule) {
    if (rule[0].test(text)) {
      failed += 1;
      console.error("FAIL: " + path.relative(root, file) + " still contains " + rule[1]);
    }
  });
});

if (failed) {
  console.error(failed + " pricing check(s) failed");
  process.exit(1);
}
console.log("pricing checks passed (" + Object.keys(expected).length + " carer counts, rejected inputs, and legacy-offer scan)");
