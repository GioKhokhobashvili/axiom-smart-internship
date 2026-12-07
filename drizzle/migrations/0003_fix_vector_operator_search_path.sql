CREATE OR REPLACE FUNCTION public.match_knowledge_chunks(
  p_assistant_id UUID,
  p_query_embedding extensions.vector(3072),
  p_match_count INTEGER DEFAULT 5
) RETURNS TABLE (
  id UUID,
  source_id UUID,
  content TEXT,
  source_name TEXT,
  similarity DOUBLE PRECISION
) LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public, extensions AS $$
  SELECT kc.id, kc.source_id, kc.content, ks.name,
    1 - (kc.embedding OPERATOR(extensions.<=>) p_query_embedding) AS similarity
  FROM public.knowledge_chunks kc
  JOIN public.knowledge_sources ks ON ks.id = kc.source_id
  WHERE kc.assistant_id = p_assistant_id
    AND ks.status = 'ready'
    AND kc.embedding IS NOT NULL
  ORDER BY kc.embedding OPERATOR(extensions.<=>) p_query_embedding
  LIMIT GREATEST(1, LEAST(p_match_count, 8));
$$;
REVOKE EXECUTE ON FUNCTION public.match_knowledge_chunks(UUID, extensions.vector, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.match_knowledge_chunks(UUID, extensions.vector, INTEGER) TO authenticated, service_role;
SELECT pg_notify('pgrst', 'reload schema');