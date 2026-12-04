import { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { criarPlanoAtivo } from '../utils/planoAtivo';
export function usePlanoAtivo() {
  const {configuracoes, materias, missoesConcluidas} = useApp();
  return useMemo(() => criarPlanoAtivo(configuracoes, materias, undefined, missoesConcluidas), [configuracoes, materias, missoesConcluidas]);
}
