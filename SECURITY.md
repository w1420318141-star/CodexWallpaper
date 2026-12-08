# Security Policy

## Reporting a vulnerability

Please do not publish exploit details in a public issue. Use GitHub's private security advisory feature or contact the maintainers privately.

## CDP warning

Codex Wallpaper starts Codex with a local Chromium DevTools Protocol endpoint. That endpoint can control the renderer and must be treated as privileged local access.

- Keep the debugging port bound to `127.0.0.1`.
- Do not expose it through a proxy, tunnel, port forward or firewall rule.
- Do not run the project on shared or untrusted machines with the debugging port open.
- Stop the injector when the wallpaper feature is not needed.
- Review the launcher before installing on managed devices.

## Update integrity

Release archives should be checked against the checksums published with the release. Install only from the official repository release page.