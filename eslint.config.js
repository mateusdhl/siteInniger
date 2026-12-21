import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'functions', 'e2e/relatorio', 'test-results', 'playwright-report']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      // Padrão usado de propósito: limpar "carregando/erro" quando a consulta muda.
      // Mantido como aviso para revisão, sem bloquear o build.
      'react-hooks/set-state-in-effect': 'warn',
      // Arquivos que exportam utilitários junto com componentes só perdem o fast refresh.
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    // A tabela de rotas declara componentes lazy(); não é um módulo de componente.
    files: ['src/routers/**'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
])
