# Requesting GitHub Copilot PR Code Reviews

Reference guide for triggering, automating, and configuring GitHub Copilot online code reviews on pull requests.

## Table of Contents

- [Prerequisites and Availability](#prerequisites-and-availability)
- [Requesting a Review via GitHub CLI (`gh`)](#requesting-a-review-via-github-cli-gh)
- [Requesting a Review via REST API](#requesting-a-review-via-rest-api)
- [Requesting and Re-requesting via GitHub.com UI](#requesting-and-re-requesting-via-githubcom-ui)
- [Automatic Reviews via Rulesets and Settings](#automatic-reviews-via-rulesets-and-settings)
- [Review Effort Levels and Approvals](#review-effort-levels-and-approvals)
- [Excluded Files and Limitations](#excluded-files-and-limitations)
- [Sources (fetched 2026-12-06)](#sources-fetched-2026-12-06)

## Prerequisites and Availability

Run a read-only environment check before requesting a review:

```bash
gh --version && gh auth status && gh repo view --json isFork,viewerPermission
```

- **Plans and licensing `[Vendor]`:** Available on paid Copilot plans (Copilot Pro, Copilot Pro+, Copilot Max, Copilot Business, Copilot Enterprise). Organization members without a Copilot license (including Copilot Free users) can use Copilot code review on GitHub.com only if an enterprise admin or organization owner enables both `AI credits paid usage` and `Allow members without a Copilot license to use Copilot code review in GitHub.com`.
- **Organization policy `[Vendor]`:** If Copilot is provided by an organization, the organization must enable the `Copilot code review` policy.
- **External license blocking `[Vendor]`:** Organization owners and repository admins can enable `Block reviews requested with an external Copilot license`, which blocks manual and API requests from external licenses (ruleset-triggered automatic reviews still run).
- **Personal repositories `[Vendor]`:** Only the repository owner or a direct collaborator can request a Copilot review.
- **GitHub Enterprise Server (GHES) `[Vendor]`:** `@copilot` reviewer assignment in `gh` CLI is not supported on GHES. Availability of the Copilot code review REST endpoint, UI, rulesets, and `X-GitHub-Api-Version: 2026-03-10` on GHES is `unverified`.

## Requesting a Review via GitHub CLI (`gh`)

Requires `gh` CLI v2.88.0+ authenticated to GitHub.com. Use `@copilot` **only** as a `--reviewer` or `--add-reviewer` value; never use `--assignee` or `@copilot` PR comments, which trigger Copilot cloud agent.

Confirm branch, base, and user approval before running write commands:

- **Create a PR non-interactively and request Copilot review (push the branch first so `gh` does not prompt to push or select a fork):**
  ```bash
  git push -u origin <HEAD-BRANCH> && gh pr create --base <BASE-BRANCH> --head <HEAD-BRANCH> --fill --reviewer @copilot
  ```
  (Or pass explicit `--title` and `--body` instead of `--fill`; add `--draft` if creating a draft PR.)
- **Request or re-request Copilot review on an existing PR:**
  ```bash
  gh pr edit <PR-NUMBER> --add-reviewer "@copilot"
  ```
- **Remove a Copilot review request:**
  ```bash
  gh pr edit <PR-NUMBER> --remove-reviewer "@copilot"
  ```

## Requesting a Review via REST API

Use the dedicated Copilot code review endpoint to request an initial review or a new review after a previous review completed, was dismissed, or was superseded `[Vendor]`:

```http
POST /repos/{owner}/{repo}/pulls/{pull_number}/copilot-code-review
```

- **Token requirements `[Vendor]`:** Fine-grained personal access tokens, GitHub App user access tokens, or GitHub App installation access tokens with `"Pull requests"` repository permissions (**write**). Note: `gh`'s default OAuth token is not listed among supported fine-grained token types, so `gh api` with default `gh` auth may fail (`unverified`); prefer `gh pr edit --add-reviewer "@copilot"` when using `gh` interactively.
- **Headers `[Vendor]`:** `Accept: application/vnd.github+json` and `X-GitHub-Api-Version: 2026-03-10`.
- **Optional JSON body `[Vendor]`:** `{"review_effort": "balanced"}` (omit to use the effective default; only effort levels available to the repository and actor are accepted).
- **Example via `gh api` (substitute `<PR-NUMBER>`; `gh` auto-fills `{owner}` and `{repo}` only):**
  ```bash
  gh api --method POST \
    -H "Accept: application/vnd.github+json" \
    -H "X-GitHub-Api-Version: 2026-03-10" \
    "/repos/{owner}/{repo}/pulls/<PR-NUMBER>/copilot-code-review" \
    -f review_effort="balanced"
  ```
- **Key actionable response codes `[Vendor]`:** `201 Created` (`state: "PENDING"`, existing human/team requests unchanged); `409 Conflict` (a Copilot review request is already pending); `422 Validation failed` (ineligible actor/repo, quota exhausted, or `INVALID_REVIEW_EFFORT`); `429 Too many requests` (`RATE_LIMITED`).

## Requesting and Re-requesting via GitHub.com UI

1. Open the pull request on GitHub.com.
2. In the right sidebar under **Reviewers**, request **Copilot** (UI button labels and typical `<30s` turnaround are `unverified` across UI updates).
3. To manually re-request a review after pushing new commits, use the re-request control next to **Copilot** in **Reviewers**. Copilot may repeat earlier comments even if they were resolved or downvoted `[Vendor]`.
4. Manual review requests on draft PRs and fork PRs depend on repository/organization access and external-license policies (`unverified` for all fork permutations).

## Automatic Reviews via Rulesets and Settings

By default, Copilot reviews a PR only when requested. Automatic reviews can be triggered by any of three independent sources (if multiple apply, Copilot still posts a single review) `[Vendor]`:

1. **User settings** (Copilot Pro/Pro+/Max/Business/Enterprise, excluding managed user accounts): **Copilot settings → Code review → Automatic Copilot code review**, with optional **Review new pushes** and **Review draft pull requests**. User settings cannot disable push or draft reviews enabled by an applicable ruleset.
2. **Repository branch rulesets:** **Settings → Rules → Rulesets → New branch ruleset**, set enforcement to **Active**, target branches, and enable **Automatically request Copilot code review** (plus optional **Review new pushes** and **Review draft pull requests**).
3. **Organization rulesets:** **Organization Settings → Repository → Rulesets → New branch ruleset** targeting repositories by pattern.

Without **Review new pushes**, automatic review runs only once (when a PR is opened as Open, or first switched from Draft to Open) `[Vendor]`.

## Review Effort Levels and Approvals

- **Effort levels `[Vendor]`:** `Lite` (fast standard review), `Balanced` (default; deeper reasoning), `Max` (public preview; multi-model), `Adaptive` (public preview; dynamic selection capped by repo/org/enterprise maximum).
- **Effort precedence (first match wins) `[Vendor]`:** Request-level effort → previous effort on the PR → requestor's default → repository default → organization/owner default → enterprise default → `Balanced`.
- **Approvals and security warning `[Vendor]`:** By default, Copilot leaves a `Comment` review (does not count toward required approvals). Admins can enable **Allow Copilot to approve pull requests** and **Allow Copilot approvals to count toward merge requirements** (optionally scoped by up to 15 file globs) under repository **Settings → Copilot → Code review**. Because PR authors control head-branch instruction files, keep approval counting disabled or restricted to narrow, low-risk globs and treat Copilot approvals as advisory. New commits dismiss Copilot's approval.

## Excluded Files and Limitations

- Copilot code review skips some dependency management files (such as `Gemfile.lock`), log files, and SVG files `[Vendor]`.
- Copilot does not reply to human replies on its review comments `[Vendor]`.
- Always validate Copilot feedback with human review `[Vendor]`.

## Sources (fetched 2026-12-06)

- `[Vendor]` Using GitHub Copilot code review: `https://docs.github.com/en/copilot/how-tos/use-copilot-agents/use-code-review`
- `[Vendor]` Configuring code review by GitHub Copilot: `https://docs.github.com/en/copilot/how-tos/copilot-on-github/set-up-copilot/configure-code-review`
- `[Vendor]` GitHub Copilot code review concepts: `https://docs.github.com/en/copilot/concepts/agent-capabilities/agent-powered-workflows-and-operations/code-review`
- `[Vendor]` REST API endpoints for Copilot code review (PR): `https://docs.github.com/en/rest/pulls/copilot-code-review`
