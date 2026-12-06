// Zod never compiles schemas with eval (Phase 09): the portal's Content Security Policy has no
// 'unsafe-eval', and Zod's capability probe (`new Function("")`) would otherwise be reported as a
// violation on every page. Parsing results are identical; only Zod's internal fast path is off.
// Imported first by index.ts, so it runs before any schema is created.
import { z } from 'zod';

z.config({ jitless: true });
