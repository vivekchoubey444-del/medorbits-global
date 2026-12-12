# =============================================================================
# MEDORBITS | ENTERPRISE DEPENDENCY & SUPPLY-CHAIN AUTOMATION POLICY
# =============================================================================
#
# File              : .github/dependabot.yml
# Project           : MedOrbits
# Policy ID         : MO-SEC-DEPENDABOT-001
# Revision          : 5.0.0
# Schema            : Dependabot v2
# Runtime           : Node.js >= 22
# Package Manager   : npm
# Timezone          : Asia/Kolkata
# Policy Owner      : @vivekchoubey444-del
#
# OBJECTIVES
#   - Automated dependency discovery and updates.
#   - Security vulnerability remediation.
#   - Controlled GitHub Actions updates.
#   - Docker and Compose dependency maintenance.
#   - Grouped routine updates.
#   - Individually reviewable major updates.
#   - Auditable pull-request automation.
#
# SECURITY MODEL
#   - No automatic merging.
#   - No unrestricted repository write access.
#   - No arbitrary file deletion.
#   - No automatic production publishing.
#   - Human review remains mandatory.
#
# =============================================================================

version: 2

updates:

  # ---------------------------------------------------------------------------
  # 01. ROOT NPM APPLICATION
  # ---------------------------------------------------------------------------

  - package-ecosystem: "npm"
    directory: "/"

    schedule:
      interval: "weekly"
      day: "monday"
      time: "04:00"
      timezone: "Asia/Kolkata"

    open-pull-requests-limit: 10

    versioning-strategy: "increase"
    rebase-strategy: "auto"

    labels:
      - "dependencies"
      - "npm"
      - "javascript"
      - "automated"
      - "security-review"
      - "medorbits"

    commit-message:
      prefix: "deps(root)"
      include: "scope"

    groups:

      root-production:
        applies-to: "version-updates"
        dependency-type: "production"
        update-types:
          - "minor"
          - "patch"

      root-development:
        applies-to: "version-updates"
        dependency-type: "development"
        update-types:
          - "minor"
          - "patch"

      root-security:
        applies-to: "security-updates"
        patterns:
          - "*"

  # ---------------------------------------------------------------------------
  # 02. API NPM APPLICATION
  # ---------------------------------------------------------------------------

  - package-ecosystem: "npm"
    directory: "/api"

    schedule:
      interval: "weekly"
      day: "monday"
      time: "04:30"
      timezone: "Asia/Kolkata"

    open-pull-requests-limit: 10

    versioning-strategy: "increase"
    rebase-strategy: "auto"

    labels:
      - "dependencies"
      - "npm"
      - "api"
      - "backend"
      - "automated"
      - "security-review"
      - "medorbits"

    commit-message:
      prefix: "deps(api)"
      include: "scope"

    groups:

      api-production:
        applies-to: "version-updates"
        dependency-type: "production"
        update-types:
          - "minor"
          - "patch"

      api-development:
        applies-to: "version-updates"
        dependency-type: "development"
        update-types:
          - "minor"
          - "patch"

      api-security:
        applies-to: "security-updates"
        patterns:
          - "*"

  # ---------------------------------------------------------------------------
  # 03. GITHUB ACTIONS
  # ---------------------------------------------------------------------------

  - package-ecosystem: "github-actions"
    directory: "/"

    schedule:
      interval: "weekly"
      day: "monday"
      time: "05:00"
      timezone: "Asia/Kolkata"

    open-pull-requests-limit: 8

    rebase-strategy: "auto"

    labels:
      - "dependencies"
      - "github-actions"
      - "ci-cd"
      - "automation"
      - "supply-chain"
      - "review-required"
      - "medorbits"

    commit-message:
      prefix: "ci"
      include: "scope"

    groups:

      actions-routine:
        applies-to: "version-updates"
        update-types:
          - "minor"
          - "patch"

      actions-security:
        applies-to: "security-updates"
        patterns:
          - "*"

  # ---------------------------------------------------------------------------
  # 04. DOCKER COMPOSE
  # ---------------------------------------------------------------------------

  - package-ecosystem: "docker-compose"
    directory: "/"

    schedule:
      interval: "weekly"
      day: "monday"
      time: "05:30"
      timezone: "Asia/Kolkata"

    open-pull-requests-limit: 5

    rebase-strategy: "auto"

    labels:
      - "dependencies"
      - "docker"
      - "docker-compose"
      - "infrastructure"
      - "automated"
      - "review-required"
      - "medorbits"

    commit-message:
      prefix: "docker-compose"
      include: "scope"

    groups:

      compose-routine:
        applies-to: "version-updates"
        update-types:
          - "minor"
          - "patch"

      compose-security:
        applies-to: "security-updates"
        patterns:
          - "*"

# =============================================================================
# 05. OPTIONAL DOCKERFILE MONITORING
# =============================================================================
#
# Enable only after verifying a Dockerfile exists in /deployment.
#
# - package-ecosystem: "docker"
#   directory: "/deployment"
#
#   schedule:
#     interval: "weekly"
#     day: "monday"
#     time: "06:00"
#     timezone: "Asia/Kolkata"
#
#   open-pull-requests-limit: 5
#
#   labels:
#     - "dependencies"
#     - "docker"
#     - "infrastructure"
#     - "automated"
#     - "medorbits"
#
#   commit-message:
#     prefix: "docker"
#     include: "scope"
#
#   groups:
#     docker-routine:
#       applies-to: "version-updates"
#       update-types:
#         - "minor"
#         - "patch"
#
#     docker-security:
#       applies-to: "security-updates"
#       patterns:
#         - "*"

# =============================================================================
# 06. AUTOMATION GOVERNANCE
# =============================================================================
#
# DEPENDABOT RESPONSIBILITIES
#
#   [x] Dependency discovery
#   [x] Version update pull requests
#   [x] Security update pull requests
#   [x] GitHub Actions dependency updates
#   [x] Docker Compose dependency updates
#   [x] Routine dependency grouping
#   [x] Major update separation
#
# SEPARATE GITHUB ACTIONS RESPONSIBILITIES
#
#   [ ] Approved file creation
#   [ ] Approved file modifications
#   [ ] Approved file removal
#   [ ] Automated documentation generation
#   [ ] Configuration synchronization
#   [ ] Code formatting and linting
#   [ ] Automated testing
#   [ ] Pull-request creation
#   [ ] Release and package publishing
#
# SECURITY REQUIREMENTS
#
#   - Use least-privilege GITHUB_TOKEN permissions.
#   - Restrict automated file changes to approved directories.
#   - Use pull requests for destructive changes.
#   - Require mandatory CI checks.
#   - Protect production branches.
#   - Never expose deployment secrets to untrusted pull requests.
#   - Keep release publishing in a separate protected workflow.
#
# =============================================================================
# 07. REQUIRED REPOSITORY SETTINGS
# =============================================================================
#
#   [ ] Dependency graph enabled.
#   [ ] Dependabot alerts enabled.
#   [ ] Dependabot security updates enabled.
#   [ ] Grouped security updates configured.
#   [ ] GitHub Actions PR creation permitted where required.
#   [ ] Required labels created.
#   [ ] Branch protection configured.
#   [ ] CODEOWNERS review enforced.
#   [ ] Node.js >= 22 enforced in CI.
#   [ ] Root npm manifest verified.
#   [ ] API npm manifest verified.
#   [ ] Root Compose manifest verified.
#
# =============================================================================
# 08. RENOVATE OVERLAP CONTROL
# =============================================================================
#
# Dependabot is the primary dependency update manager.
#
# Renovate must not duplicate the same ecosystem and directory updates
# unless an explicitly documented exception exists.
#
# =============================================================================
# 09. POLICY VERSION
# =============================================================================
#
# Policy ID : MO-SEC-DEPENDABOT-001
# Revision  : 5.0.0
# Schema    : 2
# Status    : ACTIVE AFTER REPOSITORY VALIDATION
#
# =============================================================================
# END OF CONFIGURATION
# =============================================================================
