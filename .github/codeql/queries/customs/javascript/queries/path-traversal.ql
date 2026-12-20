/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT PATH TRAVERSAL DETECTION
 * File: /.github/codeql/queries/customs/javascript/queries/path-traversal.ql
 * Version: 2.0.0
 *
 * Query: medorbits/javascript-path-traversal
 * Language: JavaScript / TypeScript
 * Kind: path-problem
 * Severity: error
 * Precision: medium
 *
 * PURPOSE
 *   Identify untrusted data flowing into filesystem path operations.
 *
 * TARGET APIS
 *   - fs.readFile / fs.readFileSync
 *   - fs.writeFile / fs.writeFileSync
 *   - fs.appendFile / fs.appendFileSync
 *   - fs.createReadStream / fs.createWriteStream
 *   - fs.unlink / fs.unlinkSync
 *   - fs.rm / fs.rmSync
 *   - Other filesystem sinks modeled by CodeQL PathInjectionQuery.
 *
 * SECURITY
 *   - Resolve paths against a trusted base directory.
 *   - Verify resolved paths remain inside the permitted directory.
 *   - Account for symbolic links and platform-specific path semantics.
 *   - Do not rely on string-prefix checks as path containment validation.
 * ============================================================================
 */

/**
 * @id medorbits/javascript-path-traversal
 * @kind path-problem
 * @problem.severity error
 * @precision medium
 * @tags security
 */

import javascript
import semmle.javascript.security.dataflow.PathInjectionQuery
import PathInjection::PathGraph

from PathInjection::PathNode source,
     PathInjection::PathNode sink
where
  PathInjection::flowPath(source, sink)
select sink.getNode(), source, sink,
  "This filesystem path may contain untrusted input. Resolve and validate "
  + "the path against an authorized base directory before using it. "
  + "Account for symbolic links and platform-specific path semantics."
