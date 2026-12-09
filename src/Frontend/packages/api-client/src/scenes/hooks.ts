import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { storeKeys } from '../store/hooks';
import type { SceneLibraryApi } from './api';
import type { SearchScenesParams } from './schemas';

export const sceneKeys = {
  all: ['scenes'] as const,
  list: (p: SearchScenesParams) => ['scenes', 'list', p] as const,
  one: (id: string) => ['scenes', 'one', id] as const,
  vocabulary: ['scenes', 'vocabulary'] as const,
};

export const useScenes = (api: SceneLibraryApi, params: SearchScenesParams = {}) =>
  useQuery({ queryKey: sceneKeys.list(params), queryFn: () => api.search(params), placeholderData: (prev) => prev });
export const useScene = (api: SceneLibraryApi, id: string | undefined) =>
  useQuery({ queryKey: sceneKeys.one(id ?? ''), queryFn: () => api.get(id ?? ''), enabled: !!id });
export const useSceneVocabulary = (api: SceneLibraryApi) =>
  useQuery({ queryKey: sceneKeys.vocabulary, queryFn: api.vocabulary, staleTime: 60_000 });

/** A scene change refreshes the library and the storefront's rooms. Screens show their own errors. */
export function useSceneMutation<TInput, TResult>(fn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    meta: { notifyOnError: false },
    onSuccess: async () => {
      await Promise.all([sceneKeys.all, storeKeys.scenes].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });
}
