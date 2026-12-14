# The Integration Hermald: data dictionary

The 2020 School Integration Inventory, cleaned. This is a separate dataset from the enrollment data in this repo. Nothing here is joined to the DESE enrollment files.

## Where it comes from

- **Publisher and title of the inventory: missing from the source file.** The CSV Lee shared doesn't name who built it. Fill this in once it's known; nothing here guesses at it.
- The inventory names its own sources in three columns, and the page keeps them:
  - Open federal court orders: ProPublica's 2014 survey of school desegregation orders (561 rows cite it).
  - Active voluntary agreements: U.S. Department of Education (201 rows).
  - Self-reported plans: the 2015-16 Civil Rights Data Collection (CRDC).
  - Enrollment and demographics: NCES, 2018-19 (27 rows say not available).
- Original file: `data/raw/school_integration_inventory_2020.csv` (907 rows, 45 columns). Cleaned by `scripts/clean_integration.py`.

## What a row is

One school district, charter, regional agency or district collaborative that had at least one of these in 2020:

| Kind | Column | Count |
|---|---|---|
| Open federal court order | `has_court_order` | 334 |
| Active voluntary agreement | `has_voluntary_agreement` | 248 |
| Desegregation order or plan reported to the 2015-16 CRDC | `crdc_self_report` | 329 |
| Voluntary integration policy | `has_policy` | 185 |

A place can have more than one. `primary_category` picks one per place, in that order, for coloring charts.

## Columns in `data/clean/integration/inventory.csv`

| Column | What it is |
|---|---|
| `id` | Row number in the original file |
| `name`, `city`, `state`, `website` | As listed |
| `type` | District, Charter, Regional agency or District collaborative |
| `has_policy`, `has_court_order`, `has_voluntary_agreement`, `crdc_self_report` | yes or no |
| `court_order_year` | Year the order was placed. Blank for the 23 orders listed as "Yes - N/A" |
| `court_order_note` | The original cell, untouched |
| `voluntary_agreement_date`, `voluntary_agreement_year` | When the agreement was resolved |
| `primary_category` | One kind per place, see above |
| `description` | The inventory's own text about the policy or legal instrument |
| `strategy_*` | yes or no for attendance zones, district-wide choice, magnet admissions, charter admissions, transfer policies, interdistrict effort. Policies only |
| `strategy_other` | The "Other" cell as written |
| `policy_year` | First four-digit year in "Year Implemented". Blank for 34 policies where the year isn't clear |
| `policy_year_note` | The original cell |
| `diversity_factors` | The original free text |
| `factor_income`, `factor_race`, `factor_language`, `factor_geography` | **Added by the cleaning script, not in the inventory.** Keyword flags on `diversity_factors`, policies only. Rough: check the text before quoting |
| `schools`, `students` | NCES 2018-19 |
| `pct_frl`, `pct_direct_certified`, `pct_black`, `pct_hispanic`, `pct_white`, `pct_american_indian`, `pct_asian`, `pct_pacific_islander`, `pct_two_or_more`, `pct_ell`, `pct_iep` | Percents, NCES 2018-19 |
| `locale_code`, `locale`, `locale_group` | NCES urban-centric locale; `locale_group` is City, Suburb, Town or Rural |
| `address`, `location_city`, `location_state`, `zip`, `latitude`, `longitude` | From the file; not used on the page |
| `enrollment_source`, `legal_source`, `policy_source` | The inventory's citations, as written |

## Things to know before you quote a number

- These are snapshots from different years: court orders as of ProPublica's 2014 survey, CRDC self-reports from 2015-16, enrollment from 2018-19, and the inventory itself from 2020. Some orders have closed since.
- "Who's enrolled" on the page weights each place's percents by its student count. Places with no enrollment data drop out of that chart.
- The `factor_*` flags are a keyword match, so "N/A: organized by grade level" counts as none and an unusual wording can be missed.
