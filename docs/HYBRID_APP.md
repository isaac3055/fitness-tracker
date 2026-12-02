# Shared web UI with native HealthKit

The default iOS root now loads the configured HTTPS WebAppURL inside WKWebView. The web page is the same Next.js deployment as the browser version. The native toolbar exposes refresh and Health sync. Previous native CRUD views remain source-compatible but are no longer the default application root.

## Account boundary
- The web page owns login, email verification, password reset and logout. WKWebView uses a persistent store separate from Safari.
- A client bridge reports session changes through WebKit only. No tokens are put in URLs or injected back into page scripts.
- Native handlers accept messages only from the configured exact HTTPS origin and the main frame. External links open outside the embedded app and cannot invoke its bridge.
- Native validates each candidate access token with the configured Supabase Auth /user endpoint and checks its user ID before retaining the session in Keychain.
- Stale token validation results are discarded. Logout, navigation/reload and account changes stop previous observers and clear the old native session. Health sync is disabled until identity is verified.
- Existing API calls now reject account changes across token refresh.
- Sync consent persists on this device per account. Reopening a verified account resumes observation and foreground catch-up only if that account previously opted in. Turning consent off stops observers; it does not delete already-synced cloud records.
- iOS controls background delivery. Force-quit behavior and exact daily scheduling are not guaranteed.

## Web functionality
The wrapper supports camera permission text, system photo selection, JS alert/confirm/prompt (including delete-account confirmation), external HTTPS/mail/tel links and user-initiated JSON export via the system share sheet. Export is a protected temporary file, removed when the share sheet finishes. No health payload or credentials are logged.

## One-time upgrade on the Mac
1. Keep the existing local ios/Config.xcconfig and signing team settings. Never upload that configuration or credentials to GitHub.
2. Update source code from main, then copy the preserved Config.xcconfig into ios if using a fresh ZIP.
3. Run xcodegen generate in ios and open FitnessTracker.xcodeproj. The template no longer overrides Supabase/Web URLs or key with placeholder project settings.
4. Choose the same bundle ID and Personal Team, then run on the existing iPhone installation. Do not delete the app; update it in place.
5. Login inside the embedded webpage. The native Health sync button enables after server identity validation. Open it, review the account, opt in and authorize/sync.
6. Verify camera/photo analysis, export/share, cancel/confirm dialogs, logout/account switch, reload/offline recovery and a real HealthKit synchronization.
7. Web layout updates then arrive with web deployments and page reload. Native capabilities/bridge changes still require a new app build; Personal Team signing expiration still applies.

Automated simulator tests are not a substitute for these device checks. WKWebView camera, system authorization, background wakeups and photo-provider calls need owner-device acceptance. This change uses existing hosting/auth and does not add paid dependencies.
