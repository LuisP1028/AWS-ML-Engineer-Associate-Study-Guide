# AWS Certified Machine Learning Engineer – Associate (MLA-C02) Study Guide

Interactive, Terminal Green Ditherpunk study guide covering all 4 exam domains, 12 tasks, 40 sub-topics, AWS comparison matrices, SageMaker limits, MLOps/CI-CD workflows, monitoring metrics, and exam traps for **AWS Certified Machine Learning Engineer – Associate (MLA-C02)**.

**Live Study Guide:** [https://luisp1028.github.io/AWS-ML-Engineer-Associate-Study-Guide/](https://luisp1028.github.io/AWS-ML-Engineer-Associate-Study-Guide/)

## Exam Domains & Weights

| Domain | Weight | Tasks | Sub-Topics | Standalone Module |
| :--- | :---: | :---: | :---: | :--- |
| **Domain 1:** Data Preparation for ML and AI | `28%` | 3 | 13 | [`1Data_Preparation.html`](1Data_Preparation.html) |
| **Domain 2:** ML Model and Foundation Model (FM) Development | `24%` | 3 | 9 | [`2Model_Development.html`](2Model_Development.html) |
| **Domain 3:** Deployment and Orchestration of ML and AI Workflows | `24%` | 3 | 9 | [`3Deployment.html`](3Deployment.html) |
| **Domain 4:** Operating, Monitoring, and Securing ML and AI Solutions | `24%` | 3 | 9 | [`4Production_Monitoring.html`](4Production_Monitoring.html) |
| **Total** | **`100%`** | **12** | **40** | **4 Domain Modules** |

## Features & Architecture

- **Lazy-Loaded Multi-File Architecture:** `index.html` dynamically fetches each Domain module on demand and caches it in memory. Every Domain HTML file also works independently as a standalone page with `[<< BACK TO INDEX]` navigation.
- **Global Controls:** `[EXPAND ALL]`, `[COLLAPSE ALL]`, and live multi-term AND keyword filtering (automatically pre-fetching any unloaded Domains so no topic is missed).
- **Responsive CRT Tables:** Horizontally scrollable `.table-wrap` containers keep multi-column SageMaker, Bedrock, and MLOps comparison matrices legible across desktop and mobile viewports.

## Local Preview

Dynamic module loading requires HTTP (browser CORS blocks `fetch()` over `file://`):

```bash
python3 -m http.server 8000
# Open http://localhost:8000/
```
