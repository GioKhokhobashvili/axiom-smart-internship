ALTER TABLE public.knowledge_sources ADD COLUMN guest_visible boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.knowledge_sources.guest_visible IS 'True when the owner allows the public customer chat to search and quote this source.';

-- Customer chat retrieval: the active version of ready sources the owner marked as shareable with guests.
CREATE FUNCTION public.match_guest_knowledge_chunks(p_assistant_id uuid, p_query_embedding extensions.vector, p_match_count integer DEFAULT 5)
RETURNS TABLE(id uuid, source_id uuid, content text, source_name text, similarity double precision)
LANGUAGE sql
STABLE
SET search_path TO 'public', 'extensions'
AS $function$
  SELECT kc.id, kc.source_id, kc.content, ks.name,
    1 - (kc.embedding OPERATOR(extensions.<=>) p_query_embedding) AS similarity
  FROM public.knowledge_chunks kc
  JOIN public.knowledge_sources ks ON ks.id = kc.source_id
  WHERE kc.assistant_id = p_assistant_id
    AND ks.assistant_id = kc.assistant_id
    AND ks.workspace_id = kc.workspace_id
    AND ks.status = 'ready'
    AND ks.guest_visible
    AND kc.version = ks.active_version
    AND kc.embedding IS NOT NULL
  ORDER BY kc.embedding OPERATOR(extensions.<=>) p_query_embedding
  LIMIT GREATEST(1, LEAST(p_match_count, 8));
$function$;
REVOKE EXECUTE ON FUNCTION public.match_guest_knowledge_chunks(uuid, extensions.vector, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.match_guest_knowledge_chunks(uuid, extensions.vector, integer) TO service_role;