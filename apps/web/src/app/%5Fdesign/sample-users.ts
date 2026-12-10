import type { ShellUser } from '@/components/layout/user-badge';

// Usuários fictícios só para pré-visualizar o shell em /_design (sem login ainda).
export const SAMPLE_ANALYST: ShellUser = {
  name: 'Usuário de Exemplo',
  email: 'analista@exemplo.test',
  role: 'ADMIN',
};

export const SAMPLE_REQUESTER: ShellUser = {
  name: 'Requisitante de Exemplo',
  email: 'requisitante@exemplo.test',
  role: 'REQUESTER',
};
