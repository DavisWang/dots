import { exportSolutions } from './export-solutions-lib';

exportSolutions().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
