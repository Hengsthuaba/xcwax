# Swix description text is the source of truth for wax ranges

Each swixsport.com product page gives a wax's temperature range in three places: the product name, the description text, and the structured page data. They sometimes disagree; on 2026-12-14 the structured data had V30's low limit as "10" (minus sign missing) and V05's high limit as −10 where the name says −12. We take ranges from the description text, because it's what Swix tells customers, and use the structured data only as a machine cross-check. Every disagreement is recorded in the product's `note` with the URL and settled by hand once; it doesn't make the value `unverified`. The same holds for snow types: a klister's suitable snow classes (wet, icy) come from its description text and store the sentence they're based on; a klister whose text names no snow type counts for both, and the UI says the tag rests on the temperature range alone.

## Considered Options

- Structured data wins: easiest to refresh by script, but trusts the field with the dropped minus sign.
- Any disagreement means `unverified` until confirmed from packaging: would leave core grip waxes unverified because of Swix's own typos.
