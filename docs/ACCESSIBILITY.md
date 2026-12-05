# ACCESSIBILITY.md

## 1. Reference
WCAG 2.2 level AA. Profiles: Tortimer (few clear steps), Blathers (screen reader and contrast), K.K. (keyboard only) and Resetti (short, scannable information).

## 2. Conventions applied
| Convention | Where | How checked | Status |
|------------|-------|-------------|--------|
| Semantic headings and landmarks | Site and back-office | DOM review | Implemented |
| Keyboard focus and visible focus | Forms, tabs, product buttons | Keyboard walkthrough | Implemented |
| Labels and useful names | Inputs, buttons, tables | Accessibility tree/manual review | Implemented |
| Contrast and text resizing | All pages | Browser zoom and contrast review | Implemented in demo |
| Live updates are announced | Back-office status region | WebSocket simulation | Implemented |

## 3. Screen reader tests
| Screen reader | Device / browser | Journey | Result |
|---------------|------------------|---------|--------|
| VoiceOver | macOS / Safari | Sign in, search, add to cart | Must be checked before defense |
| VoiceOver | macOS / Safari | Back-office view changes | Must be checked before defense |

## 4. Automated checks
The CI runs the Node test suite. A real project should add axe-core or an equivalent automated check to the browser end-to-end job.

## 5. Back-office
Charts are paired with HTML tables. Live updates are announced in `role="status"` / `aria-live` regions and do not steal focus.

## 6. Known limits
Automated accessibility tooling and a real screen-reader session still need to be run on the defense machine.
