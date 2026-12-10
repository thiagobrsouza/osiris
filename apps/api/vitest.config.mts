import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

const swcPlugin = swc.vite({ module: { type: 'es6' } });

export default defineConfig({
  test: {
    environment: 'node',
    projects: [
      {
        plugins: [swcPlugin],
        test: {
          name: 'unit',
          include: ['src/**/*.spec.ts'],
          setupFiles: ['./test/helpers/setup-env.ts'],
        },
      },
      {
        plugins: [swcPlugin],
        test: {
          name: 'integration',
          include: ['test/integration/**/*.int.spec.ts'],
          setupFiles: ['./test/helpers/setup-env.ts'],
          globalSetup: ['./test/helpers/global-setup.ts'],
          fileParallelism: false,
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'text', 'html'],
      // Partes críticas (spec 10): regras de negócio, segurança e infraestrutura comum.
      include: [
        'src/modules/**/*.service.ts',
        'src/modules/**/*.controller.ts',
        'src/common/**/*.ts',
        'src/config/**/*.ts',
      ],
      exclude: ['**/*.spec.ts', '**/*.module.ts', 'src/config/load-env-file.ts'],
      thresholds: { lines: 80, branches: 80, functions: 80, statements: 80 },
    },
  },
});
