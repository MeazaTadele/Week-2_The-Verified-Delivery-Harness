# Results

Made by `scripts/export-records.ts` on 2026-12-19T15:22:30.066Z from `ledger/`, `deliveries.log.jsonl`, `orders.json`, `records/` and `routing.jsonl` in the harness's data folder. Nothing here is typed by hand.

Cost: the free-tier models record no price, so their cost shows as "not priced". The paid builder (DeepSeek through OpenRouter, P125) is not priced in the ledger either: its lines say to see the key's usage on OpenRouter (gap G118). Tokens are what each provider reported, cached input included in the input column only where the provider reported it separately.

## Per stage

| Stage | Runs | Passed | Total seconds | Seconds per run | Input tokens | Output tokens | Cost |
|---|---|---|---|---|---|---|---|
| discovery | 27 | 24 | 7519.3 | 278.5 | 2306603 | 410658 | not priced (free tier) |
| examiner | 30 | 30 | 857.6 | 28.6 | 661871 | 216956 | not priced (free tier) |
| agreement | 30 | 30 | 325.1 | 10.8 | 305024 | 20114 | not priced (free tier) |
| implement | 54 | 13 | 19374.2 | 358.8 | 3754851 | 1433424 | not priced (free tier) |
| commit | 13 | 13 | 37.1 | 2.9 | 0 | 0 | no model used |
| deploy | 12 | 12 | 3.7 | 0.3 | 0 | 0 | no model used |
| change-mold | 7 | 7 | 377.9 | 54 | 21066 | 39114 | not priced (free tier) |

## Per accepted change

An accepted change is an order that ended in a release. Minutes to live: from the order arriving to its release. Ledger minutes: the sum of its stage times (the wait for a person's approval is in the first, not the second).

| Order | Kind | Version | Run | Minutes to live | Build attempts | Ledger minutes | Input tokens | Output tokens | Cost |
|---|---|---|---|---|---|---|---|---|---|
| halden-change-1 | change | 1.1.0 | 01a28021-7c91-7750-b283-6a60bcb8d189 | 12.3 | 1 | 11.5 | 138438 | 54597 | not priced (free tier) |
| larkspur-order-1 | new_product | 1.0.0 | 01a28e85-846e-76b6-9a88-5e3e0b5b545c | 53.5 | 11 | 194.7 | 3071879 | 514285 | not priced (free tier) |

Orders that did not end in a release:

- check-order_id (new_product): ended "queued"
- check-order_id-change (change): ended "queued"
- check-order-1 (new_product): ended "failed"
- check-change-1 (change): ended "failed"
- halden-order-1 (new_product): ended "failed"
- larkspur-change-1 (change): ended "failed"

## Per delivery

Seconds from receiving a delivery to answering it. Model calls the app made through the judge are not in the ledger; their count is below.

| Run | Deliveries | Handled | Deferred | Rejected | Served by | Median s | 95th pct s | Max s |
|---|---|---|---|---|---|---|---|---|
| 01a28d0b-3ff4-706d-a61e-851e36dd167b | 3 | 3 | 0 | 0 | 1.0.0 | 1.8 | 3 | 3 |
| 01a28021-7c91-7750-b283-6a60bcb8d189 | 47 | 43 | 4 | 0 | 1.0.0, 1.1.0 | 15.2 | 43.37 | 47.53 |
| 01a28e85-846e-76b6-9a88-5e3e0b5b545c | 308 | 305 | 3 | 0 | 1.0.0 | 3.8 | 15.85 | 37.7 |
| 01a288b3-0e51-778d-8798-a3cd273158c9 | 3 | 3 | 0 | 0 | 1.0.0 | 2.99 | 5 | 5 |

Judge calls recorded: 1017.

## Routing changes

Each time a model failed and the harness moved to the next model in its list, with the provider's reason and how the stage then ended.

| At (UTC) | List | From | To | Reason | Effect |
|---|---|---|---|---|---|
| 2026-12-16T09:10:06.547Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 7.1 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T10:15:57.624Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 12.9 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T12:53:38.587Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 23.9 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T12:53:45.047Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 23.9 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T12:53:50.566Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 23.9 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T13:07:47.795Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 46.7 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T13:07:59.501Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 46.7 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T13:08:17.598Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | agreement passed in 6 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T13:34:27.892Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 23.4 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T13:34:44.569Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 23.4 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T13:34:54.964Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | agreement passed in 7.8 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T13:56:05.350Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 23.7 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T13:56:13.345Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 23.7 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T13:56:19.965Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 23.7 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T13:56:26.216Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | agreement passed in 25.3 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T14:15:25.029Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 24.9 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T14:15:43.744Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 24.9 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T14:37:50.137Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 77.3 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T14:38:30.202Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 77.3 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T14:39:17.451Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | agreement passed in 45.8 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T14:39:38.383Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | agreement passed in 45.8 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T14:46:02.687Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 21.8 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T14:46:10.720Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 21.8 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T14:46:17.670Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 21.8 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T14:46:22.583Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | agreement passed in 9.1 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T15:02:35.729Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 28 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T15:02:48.437Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 28 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T15:02:53.449Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 28 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T15:03:11.803Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | agreement passed in 24.4 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T15:03:15.012Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | agreement passed in 24.4 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T15:11:36.440Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 46.1 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T15:11:43.893Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 46.1 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T15:11:57.666Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 46.1 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T15:12:05.358Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | agreement passed in 8.3 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T15:12:09.588Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | agreement passed in 8.3 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T15:26:01.609Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 29.9 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T15:26:12.029Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 29.9 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T15:26:21.260Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 29.9 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T15:26:27.811Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | agreement passed in 84.1 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T15:27:25.466Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | agreement passed in 84.1 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T15:38:35.620Z | builder | google/gemini-3.5-flash | google/gemini-3.5-flash-lite | {"error":{"message":"{\n \"error\": {\n \"code\": 503,\n \"message\": \"This model is currently experiencing high demand. Spikes in demand a | no matching ledger line |
| 2026-12-16T15:44:04.745Z | builder | google/gemini-3.5-flash-lite | nvidia-free/moonshotai/kimi-k3.1-pro | {"error":{"message":"{\n \"error\": {\n \"code\": 429,\n \"message\": \"You exceeded your current quota, please check your plan and billing  | no matching ledger line |
| 2026-12-16T15:49:29.163Z | builder | nvidia-free/moonshotai/kimi-k3.1-pro | nvidia-free/qwen/qwen4-35b-a3b | 503: {"message":"router policy class \"default\" queue max_wait_ms limit reached (current=15001, limit=15000)","type":"Overloaded","code":50 | no matching ledger line |
| 2026-12-16T16:01:18.765Z | builder | google/gemini-3.5-flash | google/gemini-3.5-flash-lite | {"error":{"message":"{\n \"error\": {\n \"code\": 429,\n \"message\": \"You exceeded your current quota, please check your plan and billing  | no matching ledger line |
| 2026-12-16T16:02:36.380Z | builder | nvidia-free/moonshotai/kimi-k3.1-pro | nvidia-free/qwen/qwen4-35b-a3b | 503: {"message":"router policy class \"default\" queue max_wait_ms limit reached (current=15000, limit=15000)","type":"Overloaded","code":50 | no matching ledger line |
| 2026-12-16T16:10:28.292Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 31.9 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T16:10:38.491Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 31.9 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T16:10:45.496Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | agreement passed in 11.5 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T16:10:54.742Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | agreement passed in 11.5 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T16:12:03.975Z | builder | google/gemini-3.5-flash | nvidia-free/qwen/qwen4-35b-a3b | {"error":{"message":"{\n \"error\": {\n \"code\": 429,\n \"message\": \"You exceeded your current quota, please check your plan and billing  | no matching ledger line |
| 2026-12-16T17:41:14.250Z | discovery | qwen4-35b | gemini-3.5-flash-lite | fetch failed | discovery passed in 298.2 s (ran on qwen4 + gemini chain (P35, P45)) |
| 2026-12-16T17:41:24.383Z | discovery | gemini-3.5-flash-lite | gemini-3.1-flash-lite | fetch failed | discovery passed in 298.2 s (ran on qwen4 + gemini chain (P35, P45)) |
| 2026-12-16T17:41:25.406Z | discovery | gemini-3.1-flash-lite | gemini-3.5-flash | fetch failed | discovery passed in 298.2 s (ran on qwen4 + gemini chain (P35, P45)) |
| 2026-12-16T17:41:33.283Z | discovery | gemini-3.5-flash | nemotron-3.5-lightning | gemini-3.5-flash: HTTP 429 You exceeded your current quota, please check your plan and billing details. For more information on this error,  | discovery passed in 298.2 s (ran on qwen4 + gemini chain (P35, P45)) |
| 2026-12-16T17:44:47.573Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 32.6 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T17:44:55.654Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 32.6 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T17:45:05.127Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 32.6 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T18:41:21.541Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 40.3 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T18:41:45.810Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 40.3 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T19:01:56.562Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 27.8 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T19:02:10.434Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 27.8 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T19:02:17.133Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 27.8 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T19:02:21.884Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | agreement passed in 5.9 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T19:28:49.036Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 61.3 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-16T19:29:17.001Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 61.3 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-18T10:55:56.114Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 30.7 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-18T10:56:07.432Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 30.7 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-18T10:56:14.075Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 30.7 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-19T06:54:33.425Z | discovery | qwen4-35b | gemini-3.5-flash-lite | fetch failed | no matching ledger line |
| 2026-12-19T06:54:44.032Z | discovery | gemini-3.5-flash-lite | gemini-3.1-flash-lite | fetch failed | no matching ledger line |
| 2026-12-19T06:54:44.038Z | discovery | gemini-3.1-flash-lite | gemini-3.5-flash | fetch failed | no matching ledger line |
| 2026-12-19T06:54:44.043Z | discovery | gemini-3.5-flash | nemotron-3.5-lightning | fetch failed | no matching ledger line |
| 2026-12-19T06:54:44.048Z | discovery | nemotron-3.5-lightning | none left | fetch failed | no matching ledger line |
| 2026-12-19T06:54:44.050Z | discovery | all | all | network down, trying the chain again in 5 s: fetch failed | no matching ledger line |
| 2026-12-19T06:58:23.689Z | discovery | qwen4-35b | gemini-3.5-flash-lite | fetch failed | no matching ledger line |
| 2026-12-19T06:58:23.719Z | discovery | gemini-3.5-flash-lite | gemini-3.1-flash-lite | fetch failed | no matching ledger line |
| 2026-12-19T06:58:23.736Z | discovery | gemini-3.1-flash-lite | gemini-3.5-flash | fetch failed | no matching ledger line |
| 2026-12-19T06:58:23.761Z | discovery | gemini-3.5-flash | nemotron-3.5-lightning | fetch failed | no matching ledger line |
| 2026-12-19T06:58:23.789Z | discovery | nemotron-3.5-lightning | none left | fetch failed | no matching ledger line |
| 2026-12-19T06:58:23.822Z | discovery | all | all | network down, trying the chain again in 15 s: fetch failed | no matching ledger line |
| 2026-12-19T08:36:44.408Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 30.7 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-19T08:52:12.459Z | builder | openrouter/deepseek/deepseek-v4-pro | nvidia-free/qwen/qwen4-35b-a3b | out of credit: 402: {"message":"This request requires more credits, or fewer max_tokens. You requested up to 393216 tokens, but can only aff | no matching ledger line |
| 2026-12-19T10:01:56.531Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 18.7 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-19T10:02:04.041Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 18.7 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-19T10:02:08.856Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 18.7 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-19T10:02:17.719Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | agreement passed in 6.1 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-19T10:49:06.254Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 26.8 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-19T10:49:12.658Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 26.8 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-19T10:49:25.132Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | agreement passed in 6.6 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-19T12:02:34.076Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 35 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-19T12:02:41.292Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 35 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-19T12:03:02.805Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | examiner passed in 35 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-19T12:03:07.405Z | examiner | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | agreement passed in 4.4 s (ran on gemini + nemotron chain (D24, P54)) |
| 2026-12-19T13:13:21.076Z | builder | nvidia-free/qwen/qwen4-35b-a3b | nvidia-free/moonshotai/kimi-k3.1-pro | 429 {"status":429,"title":"Too Many Requests"} | implement failed in 1180.4 s |
| 2026-12-19T13:28:21.109Z | builder | nvidia-free/moonshotai/kimi-k3.1-pro | none left | Request timed out.: This operation was aborted (20) | implement failed in 605.4 s (ran on nvidia-free/qwen/qwen4-35b-a3b) |
| 2026-12-19T13:39:05.395Z | discovery | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | discovery passed in 394.6 s (ran on qwen4 + gemini chain (P35, P45)) |
| 2026-12-19T13:39:07.538Z | discovery | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | discovery passed in 394.6 s (ran on qwen4 + gemini chain (P35, P45)) |
| 2026-12-19T13:45:29.831Z | discovery | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | discovery passed in 394.6 s (ran on qwen4 + gemini chain (P35, P45)) |
| 2026-12-19T13:45:31.943Z | discovery | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | discovery passed in 394.6 s (ran on qwen4 + gemini chain (P35, P45)) |
| 2026-12-19T13:53:24.026Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T13:53:26.082Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T13:53:27.507Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T13:53:31.415Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T13:58:35.224Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T13:58:39.320Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:32:44.867Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:32:53.136Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:32:53.344Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:32:54.886Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:33:05.497Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:33:06.221Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:33:07.857Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:33:08.565Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:33:09.534Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:33:10.628Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:33:11.446Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:33:25.132Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:33:27.174Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:33:43.363Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:33:44.746Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:33:45.413Z | judge | gemini-3.5-flash-lite | gemini-3.1-flash-lite | gemini-3.5-flash-lite: HTTP 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again l | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:34:00.053Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:34:01.690Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:34:16.642Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:34:33.434Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:34:52.383Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:35:08.253Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:35:09.715Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:35:26.387Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:35:29.152Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:35:41.751Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:35:43.698Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:36:01.060Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:36:02.751Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:36:40.848Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:36:42.709Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:36:42.952Z | judge | qwen4-35b | gemini-3.5-flash-lite | The operation was aborted due to timeout | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:36:44.926Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:37:40.843Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:37:43.047Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:38:13.389Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:38:48.622Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:38:50.059Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:40:26.420Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:40:27.951Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:41:00.845Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:41:08.110Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:41:08.918Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:42:41.795Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:42:43.644Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:44:54.872Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:44:56.345Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:47:12.436Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:47:15.373Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:47:16.000Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:49:22.170Z | discovery | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | change-mold passed in 5.1 s (ran on qwen4 + gemini chain (P35, P45)) |
| 2026-12-19T14:49:55.173Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:49:56.964Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:51:02.668Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:51:04.477Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:51:05.504Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:51:40.583Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:51:42.442Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:52:08.385Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:52:26.398Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:54:56.996Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:54:58.307Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:57:10.562Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:57:12.203Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:58:17.429Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:58:19.372Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:58:20.335Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:59:22.977Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T14:59:24.500Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T15:01:42.961Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T15:01:46.234Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T15:03:53.617Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T15:03:55.644Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T15:05:02.407Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T15:05:04.812Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T15:05:05.704Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T15:07:16.719Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T15:07:21.797Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T15:08:23.228Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T15:08:25.326Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
| 2026-12-19T15:08:26.309Z | judge | qwen4-35b | gemini-3.5-flash-lite | qwen/qwen4-35b-a3b: HTTP 429  | a delivery's judgement (see deliveries/) |
