# Android UI Rundown

## Scope

Reviewed the ten active app screens and their dialogs on Android. The existing navy, amber, Montserrat and map-accent design remains the reference; this is a layout and interaction correction, not a redesign. Legacy/reference screens, the TypeScript backend and the PSPACE Flask application were not changed.

## Test Setup

- Android 16 / API 36.1 emulator, standard 411 x 914 dp viewport at default text size.
- Compact 320 x 568 dp viewport, including 130% system text size.
- Gesture navigation and Android's three-button navigation.
- Expo Go plus a signed standalone release build, with synthetic student and instructor profiles on an isolated local fixture service. No real account, production registration, email or flight record was created.
- Empty lists and populated records, long names and aircraft models, day/night flights, keyboard open/closed, native date selection and a simulated backend outage.

## Screen Coverage

| Screen / Surface | Checked | Corrections |
| --- | --- | --- |
| Login | Fields, password visibility, keyboard, account links and sign-in | Keyboard Back handling and scroll-to-dismiss behavior. |
| Signup | Required fields, birthdate picker, verification code and signup actions | Shared keyboard behavior; native date flow retained. |
| Dashboard | Welcome/profile row, all three cards, scrolling, navbar | Shared system-bar and navigation-label fixes; existing compact dashboard layout preserved. |
| PPL(A), Night Rating and ATPL progress | Full-screen progress views, back/close and actions | Removed Android dialog-window offset/system-bar mismatch; long descriptions wrap. |
| Sliding sidebar | Animation, profile summary, working routes, disabled future features | Safe close-button placement and readable status-bar icons over the white drawer. |
| Aircrafts | Empty state, populated cards, add and open details | Shared navigation sizing and consistent font family. |
| Aircraft registration | Required/optional fields, category options, validation, confirm/save/discard | Fixed overlapping rows, 48 dp minimum inputs, scrollable confirmation content with pinned actions and keyboard-safe Back. |
| Registration details | Compact label/value rows, PDF export and native sharing | Restored disappearing values in stacked rows; full-width bounded export buttons. |
| Flight List | Empty/populated lists, search/no results, cards and open record | Short single-line search hint, compact route/landing/footer layout and singular landing label. |
| Add Flight Entry | Saved-aircraft selection, native date/role pickers, day/night, extra fields, confirm/save/discard | Shared form spacing and keyboard fixes; adding an aircraft now returns to the existing draft and selects the new aircraft. |
| Flight details | Route, times, instructor/role, weather, remarks and close | Native edge-to-edge sheet, flexible headings and readable scrollable content with reachable Close. |
| Logbook | Calculated totals, month/aircraft filters, records and details | Filters stack on compact/large-text screens; labels and journal heading wrap without overlap. |
| Profile | Long account name, student/instructor role, stats, edit/save, keyboard and sign-out | Full-width compact identity card, keyboard-safe editor and consistent native dialog/system-bar behavior. |
| Offline/reconnect | Cold start with cached identity and saved records, then reconnect | Offline notice stays inside each screen's safe scrolling content. Stored records remained available; reconnect cleared the notice. |

The signup checks use a fixture verification code, not real PSPACE email delivery. Instructor checks verify rendering of the instructor identity, not server authorization.

## Main Findings

1. Shared form wrappers used vertical `flex: 1` inside content-sized rows. On Android this collapsed their measured height while inputs painted beyond it, overlapping the next row. Input groups now retain intrinsic height; only horizontal row children flex.
2. Compact registration detail values had the same zero-height flex issue. Stacked values now keep their natural height.
3. Android modal windows did not consistently agree on edge-to-edge layout or system-bar contrast. A shared modal wrapper and explicit light/dark treatment now keep progress pages, drawers, pickers and confirmations consistent.
4. Narrow viewports and enlarged text squeezed filters, card captions and navigation labels. Compact layouts now account for both width and font scale; buttons and confirmation actions remain reachable.
5. Back could leave an editor while the keyboard was still open. Focused Android screens now dismiss the keyboard first, while existing unsaved-change protection remains in place.
6. Aircraft creation from a flight interrupted that workflow. The flight stays mounted underneath registration; success pops back to it, consumes the newly created aircraft ID and preserves the other form values. Creating an aircraft from Aircrafts still opens Registration Details.

## Local Evidence

Screenshots and native UI hierarchies are saved under the ignored `artifacts/android-audit/` directory. Useful comparisons:

- `before/18-aircraft-form.png` and `after/02-aircraft-form.png`: overlapping versus correctly measured input rows.
- `before/27-small-details-fields.png` and `after/19-small-details-fields.png`: hidden versus visible stacked detail values.
- `after/24-small-aircraft-confirmation.png`: compact screen and large text, with both actions reachable.
- `after/21-native-pdf-sharing.png`: locally generated aircraft PDF handed to Android's sharing screen; nothing was sent.
- `native/13-sidebar-system-bars-fixed.png`: readable drawer status bar and safe close button.
- `native/17-instructor-profile.png`: instructor identity with the same saved local flight.
- `native/18-offline-logbook.png` and `native/19-reconnected-logbook.png`: saved record available during a simulated service outage and after recovery.
- `native/20-return-to-flight-success.png` and `native/21-restored-flight-draft.png`: aircraft creation returns to the same draft with airports preserved and the aircraft selected; the flight was then saved successfully.
- `native/23b-compact-flight-card.png`, `native/24-compact-flight-details.png` and `native/27-compact-profile-full-width.png`: standalone release checks at 320 x 568 dp, 130% text and three-button navigation.

## Verification and Release

- Automated layout, draft-return, authentication, storage and build-configuration checks: `npm test` (36 passing tests).
- TypeScript: `npx tsc --noEmit`.
- Targeted ESLint checks on changed files and `git diff --check`.
- Production APK: version 1.0.1, Android version code 2, package `com.pspace.logbook`. Built with the existing private signing key, preserving update compatibility with version 1.0.0.
- The production build command resets the JavaScript cache and checks the actual packaged bundle for `https://pspace.app` before copying the distributable. This prevents a preceding local test build from leaking a cached test-server configuration into the production APK.
- The final production APK passed signature verification, installed as an update and opened the login screen. Its packaged bundle contains the HTTPS production origin, not the fixture address or synthetic test account. The local-only test APK and temporary services were removed afterward.

Install the production APK as an update rather than uninstalling the existing app if local records need to be retained.

## Limits / Follow-Up

- This pass is emulator-based. A physical Android device, vendor-specific keyboards, older Android versions and tablet/landscape layouts still need a separate pass; iOS was not rerun.
- Record lists were exercised with representative samples, not a large-record performance load test.
- Real PSPACE email delivery, production sign-in, photo upload and document-provider permission variants were not retested against production.
- Analytics, aircraft archiving, flight deletion and full-logbook export remain intentionally deferred. Existing local aircraft PDF export remains available.
