# Security Summary

**Reviewed Files**: 14 (`server.ts`, `firestore.rules`, `src/firebase.ts`, `src/App.tsx`, `src/components/*`, `src/utils/*`)
**Issues Resolved**: 9

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Cross-Window Preview Messaging | `src/App.tsx`, `src/components/AutoDeveloper.tsx`, `src/components/AICodeEditor.tsx` | 219, 134, 123 | Preview `message` listeners validated storage keys but accepted messages regardless of `event.origin`. | Medium | Fixed | Added `isAllowedPreviewOrigin(event.origin)` in `src/utils/previewBridge.ts` restricting messages to sandboxed `null` or same-origin frames, plus 500-char bounds on error payloads. |
| API Rate Limiting & Request Validation | `server.ts` | 252 | `/api/chat` accepted repeated calls without per-user rate throttling or strict non-array object checks on `req.body`. | Medium | Fixed | Added per-UID sliding-window rate limiting (25 req/min), strict body/string payload validation, and sanitized auth error responses. |
| Key Rotation Resilience & HTTP Headers | `server.ts` | 86, 281 | Certificate verification relied only on cached keys until expiry, and baseline HTTP security headers were absent. | Low | Fixed | Added automatic one-time cert cache refresh when encountering an unknown `kid`, disabled `x-powered-by`, and added `X-Content-Type-Options`, `Referrer-Policy`, and `Permissions-Policy`. |
| Auth Error Leak & Oversized Token Check | `server.ts` | 62, 310 | Token verification accepted unbounded token strings and echoed raw verifier error strings to clients. | Low | Fixed | Enforced a 16 KB token ceiling prior to JSON decoding and normalized client-facing 401 responses while keeping internal logs server-side. |
| Free-Only Daily Limits Blocking Paid Plans | `server.ts` | 583-2500 | Legacy in-memory `reserve*Slot` maps hardcoded Free limits on Poster, Image, Social, Business, and WhatsApp routes even for Pro/Business users. | High | Fixed | Removed legacy free-only slot gates and made `saasStore.reserveCreditsForModule()` + `getModuleUsageSnapshot()` the single authoritative plan-aware limit and credit gate across all 5 modules. |
| Cross-User Payment Order Claiming | `server/saasStore.ts`, `server.ts` | 1195, 2859 | `POST /api/payments/verify` applied verified orders without confirming the order belonged to the authenticated user. | High | Fixed | Added `expectedUid` ownership verification in `applyVerifiedPayment(orderId, paymentId, user.uid)` returning HTTP `403` on missing or mismatched orders. |
| Post-Completion Credit Refund | `server/saasStore.ts` | 805 | `refundCreditReservation` checked `tx.status === 'refunded'` instead of `tx.status !== 'reserved'`, allowing a completed debit to be refunded. | Medium | Fixed | Tightened guard to `if (!tx || !user || tx.status !== 'reserved') return;` so only pending reservations can ever be refunded. |
| Stale Admin Email Verification & Bootstrap Demotion | `server/saasStore.ts` | 412, 1118 | Promoted admins checked cached `stored.emailVerified` instead of the live token claim, and bootstrap admins could be demoted in-store only to be silently restored later. | Low | Fixed | Required live `identity.emailVerified === true` for promoted admins and blocked demoting bootstrap admins listed in `ADMIN_EMAILS`/`ADMIN_UIDS` alongside existing self-demotion protection. |
| Non-Integer Admin Credit Adjustments | `server/saasStore.ts`, `server.ts` | 1012, 2971 | Admin credit adjustments truncated floating-point numbers silently instead of rejecting invalid non-integers. | Low | Fixed | Explicitly rejected `NaN`, `Infinity`, `0`, and non-integer values with HTTP `400` on both the API route and store method. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Gemini API Key Isolation | `server.ts` | `GEMINI_API_KEY` is read strictly on the server via `process.env` and never bundled into client code or returned in API responses. |
| Firebase Auth & Per-User Data Rules | `firestore.rules`, `src/utils/firestoreProjects.ts` | Default-deny root rule with `request.auth.uid == userId`, schema validation, immutable `ownerUid`/`id`, `serverTimestamp()` enforcement, and explicit `allow write: if false;` on all 6 SaaS collections. |
| Payment Gateway Lockout | `server.ts`, `server/saasStore.ts` | `ENABLE_PAYMENTS=false` blocks `/api/payments/create-order`, `/api/payments/verify`, and `/api/payments/webhook` (`503 PAYMENTS_DISABLED`). Missing keys keep checkout disabled even if toggled on. |
| AI Image Generation Guard | `server.ts` | `ENABLE_AI_IMAGE_GEN=false` blocks `/api/design/generate-image` (`403 IMAGE_GEN_DISABLED`) before reserving any credits or calling any image model. |
| Sandboxed Preview Execution | `src/components/LivePreviewFrame.tsx` | User-generated HTML runs inside `<iframe sandbox="allow-scripts allow-forms allow-modals allow-popups">` without `allow-same-origin`, isolating generated JS from parent Firebase Auth & localStorage. |
| Dependency Security | `package.json`, `bun.lock` | `bun audit` verified 362 packages with 0 known vulnerabilities. |
| Local JSON Store Limitation | `server/saasStore.ts` | Single-process synchronous atomic write (`tmp` + `renameSync`) protects concurrency inside one container, but `data/saas-store.json` is ephemeral across redeployments/container replacements and does not share state across multiple instances; durable Cloud SQL (PostgreSQL) or Firestore + Admin SDK migration is documented in the audit report. |

## PoC Verification

### Unauthenticated & Malformed Requests to `/api/chat`
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Request Shape / Rate & Origin Validation |
| Impact | Medium |
| Affected File | `server.ts:288-355` |
| Test Scenario | Sending a request without a valid Firebase Bearer token or with an array payload (`[]`) to `POST /api/chat`. |

#### How It Was Fixed
Added strict `Bearer` token parsing, 16 KB size bounds, RS256 Google X.509 signature verification with key-rotation refresh, per-UID rate limiting, and explicit `typeof req.body === 'object' && !Array.isArray(req.body)` checks before reaching Gemini.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request arrives at `POST /api/chat` | Authorization header inspected (`server.ts:294`) |
| 2 | Missing/invalid Bearer token or oversize payload checked | Rejected immediately with HTTP `401` (`server.ts:295-316`) |
| 3 | Authenticated user payload shape checked | Non-object/array payloads rejected with HTTP `400` (`server.ts:329-333`) |

#### Conclusion
**Fix Verified** - Only verified Firebase users with valid bounded payloads within rate limits can invoke the server-side Gemini endpoint.

### Untrusted Origin `postMessage` Injection to Preview Listeners
#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Window Message Origin Bypass |
| Impact | Medium |
| Affected File | `src/utils/previewBridge.ts:752` |
| Test Scenario | A third-party origin (`https://untrusted.example`) posting `{ source: 'rudra-preview-error', storageKey, message: '...' }`. |

#### How It Was Fixed
Added `isAllowedPreviewOrigin(event.origin)` and invoked it as the very first guard inside every `handlePreviewMessage` listener across `App.tsx`, `AutoDeveloper.tsx`, and `AICodeEditor.tsx`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Message event fires on `window` | `handlePreviewMessage` executes (`src/App.tsx:219`) |
| 2 | `isAllowedPreviewOrigin(event.origin)` evaluates `https://untrusted.example` | Returns `false` (`src/utils/previewBridge.ts:752-758`) |
| 3 | Listener exits immediately before updating state or storage | **Handled Safely** |

#### Conclusion
**Fix Verified** - Only opaque sandboxed `srcDoc` (`'null'`) or same-origin frames can update preview errors or storage.

### Concurrent Credit Reservations & Post-Completion Refund Guard
#### Summary
| Field | Value |
|---|---|
| Issue Type | Double Refund / Post-Completion Credit Reversal |
| Impact | Medium |
| Affected File | `server/saasStore.ts:805` |
| Test Scenario | Firing 15 simultaneous credit reservations against a 10-credit wallet (cost 2 each), duplicating a refund on a failed reservation, and attempting a refund after completion. |

#### How It Was Fixed
Tightened `refundCreditReservation` to require `tx.status === 'reserved'`, complementing synchronous single-process reservation accounting.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | 15 concurrent `reserveCreditsForModule` calls arrive | Exactly 5 succeed (`balance: 0`); 10 fail with `INSUFFICIENT_CREDITS` |
| 2 | Failed reservation refunded twice | First call restores `+2` and marks `refunded`; second exits early |
| 3 | Completed reservation encounters late refund attempt | `tx.status !== 'reserved'` blocks refund; balance stays `2` |

#### Conclusion
**Fix Verified** - Wallet balances cannot go negative, double-refunds are blocked, and completed transactions cannot be reversed.

### Cross-User Payment Order Ownership Check
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Order Ownership Check on Payment Verification |
| Impact | High |
| Affected File | `server/saasStore.ts:1195`, `server.ts:2859` |
| Test Scenario | User B calling `applyVerifiedPayment` with User A's `orderId`. |

#### How It Was Fixed
Added `expectedUid?: string` to `applyVerifiedPayment` and passed the verified caller's `user.uid` from `POST /api/payments/verify`, returning HTTP `403` when the order is absent or belongs to another account.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | User B attempts to claim `order_test_1` owned by User A | `expectedUid && order.uid !== expectedUid` evaluates `true` |
| 2 | Store returns `null` without mutating either wallet | Request rejected with `403` |
| 3 | Owner verifies same order twice | First activates plan (`+1000` credits); replay returns existing record idempotently |

#### Conclusion
**Fix Verified** - Only the account owning an order can verify and claim it, while `ENABLE_PAYMENTS=false` blocks all payment endpoints by default.

