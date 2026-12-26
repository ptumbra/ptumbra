<picture>
  <source media="(prefers-color-scheme: dark)" srcset="header/dist/header-night.svg">
  <source media="(prefers-color-scheme: light)" srcset="header/dist/header-day.svg">
  <img alt="hi, i'm tim. I build things for your internet" src="header/dist/header-night.svg" width="100%">
</picture>

<br/>

👋 I'm a tech lead and senior engineer with 20 years of experience. A few anecdotes:

### Some things I've improved

- `tsc` taking forever locally and in CI → **35%** faster with no tooling changes
- `jest` eating all the memory → baseline memory reduced **55%**
- Prisma transactions timing out in async jobs → column indexing + transaction refactors cut wall-clock **83%** and flakes to **<1%**
- Flaky Cypress tests that had to run sequentially → new Playwright architecture with dynamic dependency seeding, flakes **<0.01%**

### Some things I've built from scratch

- A U.S. embargo control microservice cluster that manages embargo requirements across the enterprise
- An MQTT client renderer in React that refreshes every **300ms** across up to **20k** topics
- A modernized ecommerce site that grew YoY sales **15%** in its first year and delighted customers

### Some things I've broken 😭

- The build
- All the tests
- CI workflow jobs
- Autoscaler rules
- Concurrent DB indexes
- Production (briefly)
- `package.json`

### No secrets

Just experience, discipline, and communication. I believe in:

- Software engineering as a people discipline
- Data-driven decisions
- Cutting waste before expanding capacity
- Architectural integrity and maintainability come first
- Deleting code is a feature
