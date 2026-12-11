import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// Com cobertura e a API rodando em paralelo, 1 s (padrão) de espera dos findBy* é pouco.
configure({ asyncUtilTimeout: 3000 });

afterEach(() => cleanup());
