# Performance measurements

Updated 2026-12-27. These are local query measurements on synthetic rows, with one workload bootstrapped from the current public referral catalog. They are not production SLOs or capacity claims.

## Reproduction and environment

Run from the repository root while the local PostgreSQL service is available:

```powershell
python prototype/scout_performance_check.py
python prototype/scout_performance_check.py --skills
python prototype/scout_performance_check.py --skills-realistic
```

Each run uses temporary tables and rolls back. It measures one warmup and five executions per query in alternating order, uses `EXPLAIN ANALYZE` with buffers and node timing disabled, and checks output equality both ways with `EXCEPT ALL`. The city fixture contains 50,000 synthetic jobs over 200 cities, with every seventh job expired. The skills fixture varies common, rare, overlapping and disabled skills and includes experience bounds. These workloads do not model production traffic or provider latency.

Environment: Windows 11 Home; Intel Core i5-11300H at 3.10 GHz; 8 GB installed RAM; PostgreSQL 18.3, 64-bit. Both benchmark scripts were run sequentially against the local loopback database. Tables were temporary; the benchmark transaction rolled back.

## Median query time

| Workload | Previous equivalent query | Indexed/current query | Result |
| --- | ---: | ---: | --- |
| City selection, one city | 69.015 ms | 0.829 ms | 83.2× faster |
| City selection, three cities | 93.333 ms | 3.190 ms | 29.3× faster |
| City selection, five cities | 94.522 ms | 4.059 ms | 23.3× faster |
| City selection, no matches | 69.747 ms | 0.392 ms | 177.9× faster |
| City selection, all cities | 63.350 ms | 87.584 ms | 38% slower |
| Skill selection, rare skill | 152.370 ms | 6.006 ms | 25.4× faster |
| Skill selection, overlapping skills | 184.390 ms | 40.406 ms | 4.6× faster |
| Skill selection, disabled capability | 95.484 ms | 0.225 ms | 424× faster |
| Skill selection, common skill | 167.577 ms | 181.227 ms | 8% slower |

Grouped inventory aggregation also reduced the all-city summary query from 140.824 ms to 54.788 ms in this fixture. The relevant raw five-sample results are in [`research/scout-city-performance.json`](../research/scout-city-performance.json) and [`research/scout-skill-performance.json`](../research/scout-skill-performance.json).

## Feed-shaped skill workload

The common-skill case above assigned SQL to 90% of synthetic listings. That is a useful high-overlap stress case, but it does not match the current feed. A read-only sample of the local public catalog had 163 valid roles; Python appeared in 71, SQL in 59, and AWS in 50. The `--skills-realistic` mode repeats those live catalog skill arrays over 50,000 synthetic rows, preserving their observed overlap while varying expiration and experience bounds. It verifies identical result keys with `EXCEPT ALL` before timing.

| Observed skill workload | Previous full-scan path | GIN-filtered path | Result |
| --- | ---: | ---: | --- |
| Python (71/163 roles) | 35.165 ms | 20.260 ms | 1.7× faster |
| SQL (59/163 roles) | 37.351 ms | 10.989 ms | 3.4× faster |
| AWS (50/163 roles) | 33.891 ms | 10.671 ms | 3.2× faster |
| Top three combined | 43.735 ms | 30.522 ms | 1.4× faster |
| Top skill disabled | 26.591 ms | 0.099 ms | 268× faster |

Raw five-sample values are in [`research/scout-skill-realistic-performance.json`](../research/scout-skill-realistic-performance.json). The feed sample is time-sensitive; rerunning the command resamples the current public catalog.

## Interpretation and follow-up

The city expression index helps selective city scopes. The earlier all-city result is not an isolated city comparison: the current `scout_job_pool` also applies a GIN skill filter, while that fixture made SQL match every listing. Its 38% slowdown measures the cost of applying a tautological skill filter, not evidence that the city index hurts broad city selection. The earlier 90%-common skill fixture is a stress case and runs 8% slower with GIN. In the feed-shaped workload, the current GIN path is faster at the observed frequencies and for overlapping skills, so the evidence does not justify an adaptive planner branch today. Recheck when the live catalog or role distribution changes; do not infer user capacity from these results.

The design audit reports first paint and DOM-ready timing for one local Chromium run, but those values are not LCP/INP/CLS and are not field Core Web Vitals. Field telemetry and privacy-reviewed aggregation are not configured.
## Agent floor frame pacing

Run `python prototype/agent_floor_check.py --benchmark` with Chromium and Playwright. A synthetic owner-to-scout task runs on the live animation clock. The fixture samples 18 render submissions and checks for zero further renders for 400 ms after pausing. The table compares medians over the last six intervals in one local headless SwiftShader run per version. These timings include browser scheduling and do not measure physical display presentation or hardware GPU performance.

| Viewport | Baseline canvas width | Adaptive width | Before | After |
| --- | ---: | ---: | ---: | ---: |
| 390 × 340 | 561 | 374 | 412.2 ms | 93.2 ms |
| 920 × 680 | 1336 | 720 | 642.4 ms | 167.3 ms |

The room reduces shared geometry detail and pixel ratio once after five slow busy intervals above 85 ms. It keeps that setting until remount to avoid repeated GPU reallocations. Both observed post-change samples were already at the reduced resolution by the first recorded task frame. These results remain slower than the 33 ms active target. Check visual quality and pacing on physical devices before tuning further.
