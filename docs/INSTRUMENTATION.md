# INSTRUMENTATION.md

## 1. Purposes
Events support recommendation feedback and product analytics. They are never required to browse, search, add a product or complete an order.

## 2. Event catalog
| Event | Trigger | Payload | Purpose | Consent | Destination |
|-------|---------|---------|---------|---------|-------------|
| `browsing` | Catalog view | path/category | Product analytics | analytics | local collector |
| `search` | Search | query/resultCount | Product analytics | analytics | local collector |
| `add_to_cart` | Add product | productId/quantity | Product analytics | analytics | local collector |
| `recommendation_shown` | Suggestions rendered | feature | Model usage | personalization | local collector |
| `recommendation_clicked` | Suggestion opened | feature/productId | Model usage | personalization | local collector |
| `recommendation_added_to_cart` | Suggestion added | feature/productId | Model usage | personalization | local collector |
| `recommendation_dismissed` | Suggestion ignored | feature/productId | Model usage | personalization | local collector |

## 3. Collection
Events are queued in memory and flushed at ten items or two seconds. The collector stores an explicit status and the back-office exposes accepted, rejected and failed counts.

## 4. Failure behavior
Missing consent creates a rejected event with a reason. A failed flush creates a failed event. Collection errors never block the page.

## 5. Indicators
The four back-office views expose orders, units, revenue, low stock, event flow, recommendation display and interaction counts. Simulated events carry `simulated: true` and can be filtered by the UI contract.

## 6. Decisions taken from the data
The first decision is to keep recommendation lists short and show a reason. Future choices must cite a real-session indicator rather than simulator-only data.
