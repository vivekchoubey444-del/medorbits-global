
# MedOrbits — Pull Request

Thank you for contributing to MedOrbits.

Please complete the relevant sections below before requesting review. Mark non-applicable sections as `N/A`. Do not claim tests or checks have passed unless they were actually executed.

—

## 1. Pull Request Information

**Title:**

**Related Issue:** Closes #

**Target Branch:** `main`

**Change Type:**

- [ ] New feature
- [ ] Bug fix
- [ ] Refactoring
- [ ] Performance improvement
- [ ] Security improvement
- [ ] Documentation update
- [ ] Database or migration change
- [ ] UI/UX improvement
- [ ] Accessibility improvement
- [ ] Education or admissions data update
- [ ] Jobs and career services
- [ ] Dependency update
- [ ] CI/CD or infrastructure
- [ ] Other

—

## 2. Summary

Describe what this pull request changes.

**Summary:**

<!— Provide a concise explanation of the implementation. —>

**Problem addressed:**

<!— Explain the issue, limitation, or requirement being addressed. —>

**Expected outcome:**

<!— Describe the intended result for users or maintainers. —>

—

## 3. Scope of Changes

Select all affected areas.

- [ ] Frontend
- [ ] Backend
- [ ] API
- [ ] Database
- [ ] Authentication and authorization
- [ ] Education and admissions
- [ ] Colleges and universities
- [ ] Jobs and recruitment
- [ ] JSON and structured data
- [ ] PWA and offline functionality
- [ ] Accessibility
- [ ] Internationalization
- [ ] Infrastructure and deployment
- [ ] GitHub Actions and automation
- [ ] Dependencies
- [ ] Documentation
- [ ] Other

**Files or components affected:**

1.
2.
3.

**Implementation details:**

—

## 4. Screenshots and Demonstration

Required for significant visual or user-interface changes, where applicable.

**Before:**

<!— Add previous screenshots or describe the original behavior. —>

**After:**

<!— Add updated screenshots or describe the new behavior. —>

**Demonstration or recording:**

<!— Provide a relevant demonstration link, if available. —>

- [ ] Screenshots attached
- [ ] Responsive behavior demonstrated
- [ ] Not applicable

Do not upload screenshots containing personal information, credentials, or confidential documents.

—

## 5. Testing and Validation

Select only the checks actually performed.

### General testing

- [ ] Tested locally
- [ ] Unit tests executed
- [ ] Integration tests executed
- [ ] End-to-end tests executed
- [ ] Linting completed
- [ ] Build completed
- [ ] JSON validation completed
- [ ] Configuration validation completed
- [ ] CI checks passed

### Frontend testing

- [ ] Desktop layout tested
- [ ] Mobile layout tested
- [ ] Responsive behavior tested
- [ ] Navigation tested
- [ ] Forms and validation tested
- [ ] Accessibility reviewed
- [ ] Cross-browser testing completed

### Backend and API testing

- [ ] API endpoints tested
- [ ] Input validation tested
- [ ] Authentication tested
- [ ] Authorization tested
- [ ] Error handling tested
- [ ] Rate limiting tested, where applicable

### PWA testing

- [ ] Service worker tested
- [ ] Installation tested
- [ ] Offline functionality tested
- [ ] Cache behavior tested
- [ ] Update behavior tested

### Testing details

**Commands executed:**

```bash
# Example:
npm test
npm run lint
npm run build
```

**Results:**

**Known limitations or failing checks:**

—

## 6. Security Review

- [ ] No credentials or secrets committed
- [ ] No production environment files exposed
- [ ] Authentication and authorization reviewed
- [ ] Input validation reviewed
- [ ] API security reviewed
- [ ] Sensitive information protected
- [ ] Error messages and logs reviewed
- [ ] Dependency changes reviewed
- [ ] Third-party integrations reviewed, where applicable
- [ ] No known critical security regression introduced

**Security impact:**

<!— Explain security-sensitive changes, permissions, or risks. —>

**Sensitive configuration changes:**

<!— Identify new environment variables or secret requirements without providing actual values. —>

- [ ] No security-sensitive changes
- [ ] Security review required

Never include real credentials, tokens, private keys, or confidential user data in this PR.

—

## 7. Database and Data Migration Impact

- [ ] No database changes
- [ ] Schema changes included
- [ ] Migration files included
- [ ] Seed data updated
- [ ] Existing data compatibility considered
- [ ] Migration tested
- [ ] Rollback procedure documented
- [ ] Data integrity considered

**Affected tables or collections:**

**Migration details:**

**Rollback instructions:**

<!— Describe how the change can be safely reversed. —>

—

## 8. Education and Admissions Data Verification

Complete this section whenever the PR changes college, university, course, eligibility, fee, counselling, scholarship, or admission-related information.

- [ ] No education or admissions data changes
- [ ] Official source verified
- [ ] Academic session identified
- [ ] Applicable eligibility requirements checked
- [ ] Fee information verified
- [ ] Admission and counselling details verified
- [ ] Historical and current information distinguished
- [ ] Source references included
- [ ] Last-verified date included where appropriate

**Academic session:**

**Official source URLs:**

1.
2.

**Last verified:**

**Unverified information or limitations:**

Do not publish unsupported admission guarantees, fabricated seat availability, unverified donor or management quota claims, or outdated eligibility information.

—

## 9. Dependencies and Configuration

- [ ] No dependency changes
- [ ] New dependencies introduced
- [ ] Existing dependencies updated
- [ ] `package.json` updated
- [ ] Lockfile updated
- [ ] Environment example updated
- [ ] GitHub Actions configuration updated
- [ ] Renovate or Dependabot configuration updated
- [ ] Hosting configuration updated
- [ ] New environment variables required

**Dependency or configuration details:**

**Reason for adding or updating dependencies:**

**Required environment variables:**

<!— List variable names only. Never include actual values. —>

—

## 10. Deployment Impact

- [ ] No deployment changes required
- [ ] Application rebuild required
- [ ] Environment variable updates required
- [ ] Database migration required
- [ ] Cache invalidation required
- [ ] Service-worker update required
- [ ] Hosting configuration update required
- [ ] Additional infrastructure changes required
- [ ] Manual deployment steps required

**Deployment instructions:**

**Pre-deployment requirements:**

**Post-deployment verification:**

**Rollback plan:**

—

## 11. Documentation

- [ ] Main README updated
- [ ] API documentation updated
- [ ] Installation instructions updated
- [ ] Environment documentation updated
- [ ] GitHub documentation updated
- [ ] Technical documentation updated
- [ ] Comments or inline documentation updated
- [ ] No documentation changes required

**Documentation details:**

—

## 12. Breaking Changes and Compatibility

- [ ] No breaking changes
- [ ] Breaking changes introduced
- [ ] Backward compatibility maintained
- [ ] API contract changed
- [ ] Database compatibility affected
- [ ] Existing configuration compatibility affected
- [ ] Migration required for existing users

**Impact and migration requirements:**

<!— Explain affected users, services, integrations, or deployment environments. —>

—

## 13. Reviewer Notes

Highlight anything reviewers should inspect carefully.

**Areas requiring particular attention:**

**Known limitations:**

**Follow-up work:**

—

## 14. Final Contributor Checklist

- [ ] Changes are relevant to the stated issue or requirement.
- [ ] Code follows MedOrbits conventions.
- [ ] Existing architecture and application behavior are preserved where required.
- [ ] No unrelated changes are included.
- [ ] No temporary debugging code remains.
- [ ] No secrets or confidential data are committed.
- [ ] File paths and imports have been checked.
- [ ] Relevant tests and validations have been considered.
- [ ] Documentation has been updated where necessary.
- [ ] Commit messages follow project conventions.
- [ ] Required migration and deployment information is provided.
- [ ] My own changes have been reviewed.
- [ ] I am ready to respond to review feedback.

—

## 15. Contributor Declaration

By submitting this pull request, I confirm that:

- [ ] I have the right to submit this contribution.
- [ ] I have provided accurate information about testing performed.
- [ ] I have disclosed relevant security and compatibility implications.
- [ ] I have not knowingly included unauthorized or confidential material.
- [ ] I agree to follow the MedOrbits Code of Conduct and contribution guidelines.

—

**MedOrbits Engineering**

Education | Admissions | Careers | Technology

Website: https://medorbits.in

Repository: https://github.com/vivekchoubey444-del/MedOrbits
