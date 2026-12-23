# Seed content format (Government Services and Facilities)

One YAML file per batch: `table:`, optional `sources:` (extra registry rows), `items:`. A table may span several files.

```yaml
table: services
sources:
  - {slug: some-slug, name: "...", publisher: "...", url: "https://...", license: "...", access_method: web, notes: "URL resolved on 2026-12-23."}
items:
  - slug: kebab-case            # unique in the table
    name: Display name
    category: Grouping label used as a filter
    summary: One or two plain-language sentences.
    topics: [records, privacy]  # topic slugs, see below
    details: {ordered mapping; values are a string or a list of strings}
    sources: [slug, ...]        # at least one, from ../sources.yaml or this file
    related: ["SUBJECT_TO regulation:foia", "MITIGATED_BY control:offline-backups"]
    last_verified: null         # ISO date ONLY if you opened the cited source; else null
```

Writing: American English, plain language first, original wording, no em-dash overuse, no marketing tone. Each string that contains `: ` or starts with a special character must be quoted. Never invent a statistic, URL, citation, date or holding. Workflows are generic: never imply one describes a named jurisdiction. No site plans, security positions, system inventories, exploit detail, polling-place or individual-level information, no legal advice, no partisan content.

## Topic slugs
jurisdictions institutions roles education elections heritage ownership operations accessibility maintenance energy workforce finance spending procurement grants service-performance digital-services data-governance records identity cloud building-technology responsible-ai privacy physical-safety continuity ecosystem

## Relationship types (source -> target)
AUTHORIZES FUNDS ADMINISTERS DELIVERS SUPPORTS OCCUPIES_TYPE MAINTAINS RECORDS MEASURED_BY SUBJECT_TO MITIGATED_BY EVIDENCED_BY PART_OF USES_CHANNEL TEACHES RELATED_TO (default; use a specific one when true)

## Key prefixes
service: archetype: control: regulation: case: course: term: topic: sector: source:
Concept kinds: unit: (GovernmentUnit) jurisdiction: role: (AgencyRole) program: channel: (DeliveryChannel) workforce: (WorkforceRole) recordclass: account: (BudgetAccount) award: (AwardCategory) tech: (TechnologyClass)

### Concept slugs (fixed)
unit: federal-government state-government county-government municipal-government township-government special-district independent-school-district dependent-agency tribal-government territorial-government interstate-compact
jurisdiction: federal state local tribal territorial district-of-columbia
role: authorizing-body funding-agency administering-agency delivery-office oversight-body records-officer privacy-officer accessibility-coordinator chief-information-security-officer property-manager contracting-officer grants-manager election-administrator continuity-coordinator communications-lead sector-risk-management-agency facility-security-committee
channel: online-portal telephone in-person-counter mail mobile-outreach accessible-format partner-site
workforce: frontline-service-staff case-reviewer records-analyst facilities-technician it-operations-staff educator interpreter-translator budget-analyst
recordclass: permanent-record temporary-record essential-record education-record request-log financial-record personnel-record
account: budget-authority obligation outlay unobligated-balance own-source-revenue intergovernmental-revenue
award: contract grant cooperative-agreement direct-payment loan subaward
tech: case-management-system records-repository identity-service public-website cloud-hosting building-automation access-control-system collaboration-suite ai-assistant
program: public-records-program benefits-program school-support-program grant-program preservation-program shared-services-program

### Regulation slugs (fixed)
foia privacy-act e-government-act federal-records-act fisma-2014 section-508 ada-title-ii ada-title-ii-web-rule ferpa hava nvra help-america-vote-access antiquities-act nhpa pra-paperwork evidence-act uniform-guidance-2cfr200 far single-audit-act anti-deficiency-act nsm-22 fcd-1 isc-risk-management nist-csf-2 nist-sp-800-53 nist-sp-800-63 nist-sp-800-34 nist-sp-800-61 nist-sp-800-82 nist-sp-800-161 nist-privacy-framework nist-ai-rmf fedramp-authorization-act federal-property-act state-public-records-laws plain-writing-act idea

### Control slugs (fixed; 52)
GOVERN: governance-roles risk-register policy-lifecycle legal-applicability-register service-inventory-ownership third-party-assurance secure-procurement responsible-ai-governance cloud-governance
IDENTIFY: asset-inventory data-inventory-classification business-impact-analysis essential-records-identification dependency-mapping privacy-impact-assessment accessibility-conformance-review facility-condition-assessment
PROTECT: identity-lifecycle least-privilege phishing-resistant-mfa accessible-authentication data-minimization encryption-in-transit-and-rest approval-separation secure-configuration vulnerability-and-patch-management offline-backups staff-training records-retention-scheduling records-integrity-checks accessible-content-publishing building-technology-maintenance building-network-separation visitor-management life-safety-maintenance secure-disposal payment-change-verification
DETECT: audit-logging anomaly-monitoring integrity-monitoring service-health-monitoring public-reporting-channel
RESPOND: incident-response-plan breach-notification-process public-communications-plan service-desk-continuity alternate-channel-activation manual-workaround-procedures
RECOVER: recovery-testing prioritized-restoration safe-reopening after-action-improvement

### Service slugs (fixed; 30)
public-records-request accessible-document-request archives-research-request open-data-publication public-meeting-notice business-license professional-license building-permit special-event-permit vital-records-certificate benefits-intake disability-accommodation-request language-access-support property-tax-billing revenue-administration payment-processing-refunds grant-application-administration procurement-solicitation vendor-registration student-enrollment student-support-services school-meals library-lending library-digital-access court-filing-administration jury-service-administration voter-information-publication visitor-information facility-maintenance-request nonemergency-311

### Archetype slugs (fixed; 24)
civic-center public-service-counter government-office-building leased-office-space shared-use-facility courthouse-administration city-hall-meeting-chamber elementary-secondary-school district-office higher-education-campus-building school-support-kitchen branch-library central-library archives-repository records-center museum visitor-center historic-monument-site election-office temporary-voting-location-generic call-center data-processing-room maintenance-depot mobile-service-unit

## Table-specific fields
| table | file(s) | extra top-level | `details` keys in order |
|---|---|---|---|
| services | services*.yaml | layers | definition, responsible_roles[], served_population, lifecycle[], inputs[], outputs[], funding[], ownership_and_operation, channels[], accommodations[], privacy_responsibilities, common_measures[], continuity_options[], limitations |
| archetypes | archetypes*.yaml | layers | definition, responsible_roles[], served_population, lifecycle[], inputs[], outputs[], funding[], ownership_and_operation, channels[], accommodations[], privacy_responsibilities, common_measures[], continuity_options[], limitations |
| concepts | concepts.yaml | kind | definition, distinguish_from, examples[], limitations |
| topics | topics.yaml | official_status, tool | key_questions[], what_to_know[] ("Heading :: paragraph"), common_confusions[], technical_notes, exclusions |
| security_controls | controls*.yaml | | csf_function, objective, owner_role, relevant_services[] (service slugs), implementation_checklist[], evidence[], review_frequency, effectiveness_measure, limitations, linked_exercise |
| regulatory_documents | regulations.yaml | issuing_authority, jurisdiction, doc_type (law/regulation/guidance/voluntary_standard/policy/program), publication_date, revision_date, effective_date, legal_status, official_url, versions[] {label,date,change_summary} | scope, applicability, does_not_apply_to, relevant_controls[] (control slugs) |
| incidents | cases.yaml | date, incident_category, investigation_status, official_url, lessons[] {lesson, kind: lesson/defensive_recommendation, evidence_status: verified/preliminary} | confirmed_impact[], findings[], proposed_remedies[], verified_corrective_actions[], unknowns[], control (one control slug) |
| learning_courses | courses*.yaml | level (beginner/intermediate/advanced), track, modules[] {slug,title,body[],key_terms[]{term,definition},see_also[] (app routes)}, quiz[] {q,options[],answer (0-based),explain} | reading_time, objectives[], worked_example, guided_activity, further_reading[] |
| glossary_terms | glossary.yaml | | definition, not_the_same_as, example |

`layers` (for the interactive conceptual model): mapping with exactly people, process, information, technology, building, governance; each a list of 2-3 short strings (under 12 words). Governance states what stays the same if the office moves.
App routes for see_also: /<topic slug>, /service-catalog/<slug>, /archetypes/<slug>, /controls/<slug>, /regulations/<slug>, /cases, /follow-a-request, /follow-a-dollar, /simulation-lab, /atlas, /glossary, /assessment, /continuity.
