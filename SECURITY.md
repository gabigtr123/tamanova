# Security Policy

## Supported Versions

Only the latest release on the `main` branch and the live GitHub Pages deployment are actively supported with security updates.

| Version | Supported |
| ------- | --------- |
| 1.x     | Yes       |

## Reporting a Vulnerability

If you discover a security vulnerability in TamaNova (such as XSS, unsafe backup import parsing, Service Worker cache poisoning, or Android WebView configuration issues):

1. **Do not** open a public GitHub issue for unpatched security vulnerabilities.
2. Use GitHub's **Private Vulnerability Reporting** ("Report a vulnerability" under the **Security** tab of this repository) to disclose details privately.
3. Include steps to reproduce, affected files or versions, and any suggested remediation.

We aim to acknowledge reports within 48 hours and publish a fix promptly once verified.

## Automated Security Controls

- **CodeQL** static security analysis runs on pushes, pull requests, and a weekly schedule.
- **Dependabot** monitors npm, GitHub Actions, and Gradle dependencies weekly.
- **CI** runs `npm audit --audit-level=high` on every push and pull request.
- The Android wrapper isolates local web assets via `androidx.webkit.WebViewAssetLoader` with `allowFileAccess = false` and `allowContentAccess = false`.
