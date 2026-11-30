---
name: OpenAI GPT-6 series prompting reference
source:
  - https://platform.openai.com/docs/models
  - https://platform.openai.com/docs/guides/prompting
  - https://platform.openai.com/docs/guides/reasoning
  - https://platform.openai.com/docs/api-reference/responses
  - https://platform.openai.com/docs/guides/structured-outputs
fetched: 2026-11-30
covers: OpenAI GPT-6 series models (gpt-6.2-astra, gpt-6.2-sol, gpt-6.1-sol, gpt-6.1-terra, gpt-6-luna), context and output limits, Responses API developer-first caching, static prefix and previous_response_id reasoning persistence, reasoning.effort, text.verbosity, ignored sampling params, literal execution behavior, safety thresholds, anti-patterns
---

# OpenAI GPT-6 Series (`Astra`, `Sol`, `Terra`, `Luna`)

Tags: `[Vendor]` = directly from OpenAI API documentation, system cards, and prompting guides above. `[General]` = cross-source synthesis (must be tested). `unverified` = vendor docs are silent or variant-specific details were not confirmed; nothing extrapolated from other models.

## 1. Lineup, Context Limits & `reasoning.effort` Defaults `[Vendor]`

All four GPT-6 tiers support a **`1,050,000`-token (`1.05M`) context window** (up to `~922,000` input tokens; some Codex/ChatGPT Work integrations default to `500,000`) and **`128,000` max output tokens**. `[Vendor]`

| Model ID | Tier & Workload Profile | `reasoning.effort` Support | Default Effort |
| :--- | :--- | :--- | :--- |
| **`gpt-6.2-astra`** | Flagship frontier reasoning, heavy coding, cybersecurity, deep research, and computer use | `low`, `medium`, `high`, `xhigh`, `max` (`none`/`minimal` unsupported) | `medium` |
| **`gpt-6.2-sol`** / **`gpt-6.1-sol`** | Cost-efficient everyday workhorse for coding, agent loops, and professional workflows | `low`, `medium`, `high`, `xhigh`, `max` (`none`/`minimal` phased out) | `medium` |
| **`gpt-6.1-terra`** | Balanced production, visual reasoning, document parsing, technical drawings, computer use, and natural writing | `low`, `medium`, `high` (`xhigh`/`max`/`none`: `unverified`) | `medium` |
| **`gpt-6-luna`** | Fastest, lowest-cost tier for high-volume structured extraction, classification, and transformation | `low`, `medium`, `high` (`none`/`xhigh`/`max`: `unverified`) | `unverified` |

## 2. GPT-6.2 Responses API, Caching & Prefix Continuity `[Vendor]`

- **Place reusable instructions in a leading `developer` message:** Starting with GPT-6.2, top-level `instructions` in the Responses API are appended *after* `input`. Put reusable system rules inside a `developer` message as the **first item in `input`** so they qualify for prompt caching, and reserve top-level `instructions` strictly for per-request guidance. `[Vendor]`
- **Keep conversation prefixes static (`previous_response_id`):** Starting with GPT-6.2, the Responses API automatically drops downstream reasoning items if it detects mid-conversation prefix edits (to prior history, `developer` messages, or tool calls), model downgrades, or user/org changes—degrading answer quality and increasing token spend. Keep prefixes append-only. `[Vendor]`
- **Decouple thinking depth from output length:**
  - **`reasoning.effort`** (`low`, `medium`, `high`, `xhigh`, `max`): Use `low` for fast tool loops, extraction, and classification; `medium` for everyday coding and reviews; `high`/`xhigh` for complex debugging, architecture, and multi-file refactors; `max` for intensive offline computer-use and research tasks. `[Vendor]`
  - **`text.verbosity`** (`low`, `medium` [default], `high`): Controls final visible prose length independently of `reasoning.effort`. `[Vendor]`
- **Sampling parameters unsupported:** `temperature`, `top_p`, and `top_k` are ignored, stripped, or rejected on GPT-6 reasoning configurations. Steer behavior via `reasoning.effort`, `text.verbosity`, and explicit constraints instead of low-temperature hacks. `[Vendor]`

## 3. Prompting Strategy, Literal Execution & Safety Thresholds `[Vendor]`

- **Concise & literal by default:** GPT-6.2 Astra and Sol default to concise, direct, task-oriented replies and make reasonable assumptions to keep execution moving rather than asking clarifying questions upfront. Prune redundant *"be concise"* rules from legacy prompts (which can make replies overly terse), and explicitly instruct the model to ask clarifying questions if ambiguity should pause execution. `[Vendor]`
- **Write like a structured brief:** Define **Goals, Context, Constraints, Format, and Checks** cleanly with XML tags (`<context>`, `<constraints>`) or Markdown headers. Drop ceremonial persona fluff and manual `"think step by step"` nudges, which interfere with native RL-trained reasoning. `[Vendor]`
- **Zero-shot first & Structured Outputs:** Start zero-shot; add few-shot examples only when enforcing rigid output schemas. Use `text.format` (`json_schema` / Structured Outputs) and Context-Free Grammars (CFG) for strict schema adherence. `[Vendor]`
- **Preparedness thresholds (GPT-6.2 Astra & Sol):** Both models cross *Critical* Cybersecurity and *High* Bio/Chem thresholds (`gpt-6.2-astra` also crosses *High* AI Self-Improvement), triggering strict default refusals on exploit-development or high-risk dual-use requests. `[Vendor]`

## 4. Starter Skeleton & Anti-Patterns `[Vendor]` `[General]`

- **GPT-6.2 Responses API starter skeleton** (uses a leading `developer` message in `input` for prompt caching, `reasoning.effort`, and `text.verbosity`): `[Vendor]` `[General]`
  ```python
  from openai import OpenAI

  client = OpenAI()

  response = client.responses.create(
      model="gpt-6.2-astra",
      input=[
          {
              "role": "developer",
              "content": (
                  "You are a precise software engineering assistant. "
                  "Ask clarifying questions before editing if requirements are ambiguous; "
                  "cite exact file paths and verify edge cases from context."
              ),
          },
          {
              "role": "user",
              "content": "<context>\n{{code_or_docs}}\n</context>\n\n{{concrete_task}}",
          },
      ],
      reasoning={"effort": "high"},
      text={"format": {"type": "text"}, "verbosity": "low"},
  )
  ```
- **Anti-patterns to avoid:**
  - **Putting reusable rules in top-level `instructions` on GPT-6.2:** Appended after `input` and misses prefix caching; put reusable rules in the first `developer` message. `[Vendor]`
  - **Mutating earlier turns or downgrading models mid-thread:** Drops downstream reasoning items on GPT-6.2+; keep prefixes append-only. `[Vendor]`
  - **Keeping legacy `"be concise"` or `"think step by step"` prompts:** Causes over-terse replies or bottlenecks native reasoning. `[Vendor]`
  - **Passing `temperature` / `top_p` to reasoning models:** Ignored or rejected; use `reasoning.effort` and `text.verbosity` instead. `[Vendor]`

## 5. Gaps / `unverified` `[Vendor]`

- Exact `none`, `xhigh`, and `max` `reasoning.effort` availability on `gpt-6-luna` and `gpt-6.1-terra`, exact `text.verbosity` defaults on `gpt-6-luna` / `gpt-6.1-terra`, and minimum token thresholds for automatic prompt caching across all GPT-6 tiers are `unverified`.
