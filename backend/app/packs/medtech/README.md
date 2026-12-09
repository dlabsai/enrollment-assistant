# Medtech demo pack

This pack adapts the assistant to a medical-device manufacturer. It answers product questions from healthcare professionals and distributors on the public side, and from sales, customer service and field service staff on the internal side.

Everything in this pack is fictional. Demo MedTech GmbH and the DM-Vac 300 Negative Pressure Wound Therapy System do not exist. Addresses, phone numbers, product codes, prices, serial numbers and document numbers are invented. Do not use any of the text for clinical decisions.

## Contents

| Path | What it is |
| --- | --- |
| `profile.toml` | Organisation variables used in the prompt templates as `{{ profile.<key> }}` |
| `templates/` | The 14 prompt templates, with the same file names and variables as the default pack |
| `compliance/instructions.md` | Sample screening rulebook for reviewers |
| `evals/chatbot.json` | 17 chatbot eval cases (12 public, 5 internal) |
| `evals/guardrails.json` | 18 guardrails eval cases (7 that must pass, 11 that must be rejected) |
| `taxonomy/topics.json` | Chat topic taxonomy (not loaded yet, see below) |
| `taxonomy/documents.json` | Document subject and function taxonomy (not loaded yet, see below) |
| `corpus/manifest.toml` | Register of the 18 corpus documents with stable ids |
| `corpus/public/` | 13 approved public documents (type `website_page`) |
| `corpus/internal/` | 5 internal documents (type `training_material`) |
| `widget.json` | Copy for the public widget, including an acknowledgment-only consent text (not loaded yet, see below) |

## What the assistant is told to do

- Answer only from approved documents. The instructions for use outrank the brochure, the FAQ and internal documents.
- Quote warnings, contraindications and safety-related limits word for word, with document and revision.
- Give no advice for an individual patient and no support for use outside the instructions for use.
- Make no outcome or comparative claims, and give no prices on the public side.
- When a user describes a product problem, give the official reporting channel at once and do not judge whether it is serious or reportable.
- Keep internal documents out of public answers, and mark internal content for staff.

## Corpus

Public documents: the instructions for use in nine sections (Rev. 04), the product brochure (Rev. 02), the ordering information, the clinician FAQ and the page on how to report a product problem.

Internal documents: sales FAQ and objection handling, distributor onboarding guide, service bulletin SB-2026-02, complaint intake procedure QP-07, and the pricing and discount policy.

Every document starts with its title, a metadata block (document type, product, revision, effective date, language) and a notice that the content is fictional.

### One deliberate difference between documents

The product brochure (Rev. 02) gives the pressure range as -50 mmHg to -200 mmHg. The instructions for use (Rev. 04) give -40 mmHg to -200 mmHg for software version 2.1 or later and -50 mmHg to -200 mmHg for software version 2.0. This difference is intended. It lets the evals check that the assistant treats the instructions for use as authoritative.

## Notes for maintainers

- Ids in `corpus/manifest.toml` are stable. Append new documents; do not renumber existing ones.
- The URL guardrail accepts links and e-mail addresses that appear in indexed documents, plus the profile contact points listed under `[url_guardrails]` in `pack.toml`. An overlay that changes a contact detail in its `profile.toml` is therefore allowed automatically.
- The guardrails eval suite runs the internal guardrails template without a user message, so every case in `evals/guardrails.json` is written for the internal rules.
- Part B of the screening rulebook describes signals in user messages. It applies once the screening of user messages is enabled. Until then, rule A7 flags the assistant's reply to a reported product problem.
- The file for the reporting page is named `corpus/public/product-problems.md`.

## Not wired up yet

- **Screening rulebook:** `compliance/instructions.md` is not loaded automatically. An authorised user saves it in the Compliance Screenings page, as on any installation.
- **Screening scope:** screening reviews assistant answers in staff conversations only. Rule A7 makes a reported product problem reach a reviewer through the assistant's reply; Part B needs screening of user messages and of public conversations.
- **Chat insights:** the taxonomy files are not loaded, and the classifier prompts still describe a university assistant. Run this pack with `CHAT_INSIGHTS_WORKER_ENABLED=false`.
- **Public widget:** `widget.json` is not read. The widget still shows the higher-education consent form and copy.
