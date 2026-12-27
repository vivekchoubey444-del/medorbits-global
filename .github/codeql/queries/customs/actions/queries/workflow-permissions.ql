/**
 * ============================================================================
 * MEDORBITS GLOBAL | GITHUB ACTIONS WORKFLOW PERMISSION ANALYSIS
 * ============================================================================
 *
 * @name Potentially excessive GitHub Actions workflow permissions
 * @description Identifies GitHub Actions workflows that declare broad
 *              or potentially excessive GITHUB_TOKEN permissions.
 *              Review whether permissions follow the principle of
 *              least privilege.
 *
 * @kind problem
 * @problem.severity warning
 * @security-severity 6.0
 * @precision medium
 * @id medorbits/actions/workflow-permissions
 *
 * @tags security
 *       external/cwe/cwe-250
 *       external/cwe/cwe-269
 *
 * Organization : MedOrbits Global
 * Component    : GitHub Actions Security Query Pack
 * Version      : 1.1.0
 * Policy       : MO-CODEQL-ACTIONS-001
 *
 * ============================================================================
 */

import codeql.actions.Actions

/**
 * SECURITY OBJECTIVE
 *
 * Identify potentially excessive workflow token permissions.
 *
 * Important:
 * - Read-only permissions are not automatically vulnerabilities.
 * - Write permissions must be justified by workflow requirements.
 * - permissions: write-all requires particular scrutiny.
 * - permissions: {} disables all GITHUB_TOKEN permissions.
 *
 * The query must distinguish workflow-level and job-level permissions.
 */

/**
 * IMPLEMENTATION STATUS
 *
 * NOT_VERIFIED
 *
 * Production implementation requires selecting the correct permission
 * and workflow AST nodes from the installed codeql/actions-all library.
 * Do not replace AST extraction with arbitrary string matching.
 */
