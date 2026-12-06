# Security Policy

## Supported versions

Only the latest release receives security fixes.

## Reporting a vulnerability

Please report vulnerabilities privately to **info@marounsystems.com** with the subject line `[security] easyflowy`.

Include:

- A description of the issue and its impact
- Steps or a proof of concept to reproduce it
- The browser and OS versions involved

You will receive an acknowledgment within 7 days. Please do not open public GitHub issues for security concerns.

## Scope notes

EasyFlowy is a fully client-side application with no server API, no accounts and no data collection. Imported diagram files are treated as untrusted: they are normalized before the editor reads them, and every text is written to the page as text, never as HTML. Reports concerning the application code in this repository are in scope; reports concerning the static host should go to its provider.
