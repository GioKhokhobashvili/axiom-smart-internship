-- Versioned knowledge ingestion: replacements are staged under a new version and
-- switched in atomically, so the last successful version stays searchable.

ALTER TABLE public.knowledge_sources
  ADD COLUMN active_version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN latest_job INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN active_chunk_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN update_status TEXT NOT NULL DEFAULT 'idle',
  ADD COLUMN update_error TEXT,
  ADD COLUMN pending_content TEXT,
  ADD COLUMN pending_name TEXT,
  ADD COLUMN activated_at TIMESTAMPTZ;

ALTER TABLE public.knowledge_sources
  ADD CONSTRAINT knowledge_sources_update_status_check
  CHECK (update_status IN ('idle', 'processing', 'failed'));

ALTER TABLE public.knowledge_chunks
  ADD COLUMN version INTEGER NOT NULL DEFAULT 1;

-- Existing documents keep working: their current chunks become version 1.
UPDATE public.knowledge_sources ks
SET latest_job = 1,
    active_chunk_count = (SELECT count(*) FROM public.knowledge_chunks kc WHERE kc.source_id = ks.id),
    activated_at = CASE WHEN ks.status = 'ready' THEN ks.updated_at ELSE NULL END
WHERE true;

ALTER TABLE public.knowledge_chunks
  DROP CONSTRAINT knowledge_chunks_source_id_chunk_index_key;
ALTER TABLE public.knowledge_chunks
  ADD CONSTRAINT knowledge_chunks_source_version_chunk_key UNIQUE (source_id, version, chunk_index);

-- Retrieval only sees the active version of a source that has succeeded at least once.
CREATE OR REPLACE FUNCTION public.match_knowledge_chunks(p_assistant_id uuid, p_query_embedding extensions.vector, p_match_count integer DEFAULT 5)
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
    AND kc.version = ks.active_version
    AND kc.embedding IS NOT NULL
  ORDER BY kc.embedding OPERATOR(extensions.<=>) p_query_embedding
  LIMIT GREATEST(1, LEAST(p_match_count, 8));
$function$;

-- Starts a processing job and returns its number. Numbers only grow, so a later
-- request always outranks an earlier one.
CREATE OR REPLACE FUNCTION public.begin_knowledge_job(p_source_id uuid, p_content text DEFAULT NULL, p_name text DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  v_source public.knowledge_sources%ROWTYPE;
  v_job integer;
BEGIN
  SELECT * INTO v_source FROM public.knowledge_sources WHERE id = p_source_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'knowledge source not found' USING ERRCODE = 'P0002';
  END IF;
  v_job := GREATEST(v_source.latest_job, v_source.active_version) + 1;
  UPDATE public.knowledge_sources
  SET latest_job = v_job,
      pending_content = COALESCE(p_content, pending_content),
      pending_name = COALESCE(p_name, pending_name),
      status = CASE WHEN status = 'ready' THEN 'ready' ELSE 'processing' END,
      error_message = CASE WHEN status = 'ready' THEN error_message ELSE NULL END,
      update_status = CASE WHEN status = 'ready' THEN 'processing' ELSE 'idle' END,
      update_error = NULL,
      updated_at = now()
  WHERE id = p_source_id;
  RETURN v_job;
END;
$function$;

-- Stores prepared chunks for a job without touching the active version.
-- Returns false when a newer version is already active (the job is obsolete).
CREATE OR REPLACE FUNCTION public.stage_knowledge_chunks(p_source_id uuid, p_job integer, p_chunks jsonb)
RETURNS boolean
LANGUAGE plpgsql
SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_source public.knowledge_sources%ROWTYPE;
BEGIN
  SELECT * INTO v_source FROM public.knowledge_sources WHERE id = p_source_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'knowledge source not found' USING ERRCODE = 'P0002';
  END IF;
  IF p_job > v_source.latest_job THEN
    RAISE EXCEPTION 'unknown knowledge job %', p_job;
  END IF;
  IF p_job <= v_source.active_version THEN
    RETURN false;
  END IF;
  INSERT INTO public.knowledge_chunks (source_id, workspace_id, assistant_id, version, chunk_index, content, embedding)
  SELECT v_source.id, v_source.workspace_id, v_source.assistant_id, p_job,
    (item->>'chunk_index')::integer, item->>'content', (item->>'embedding')::extensions.vector
  FROM jsonb_array_elements(p_chunks) AS item
  ON CONFLICT (source_id, version, chunk_index)
  DO UPDATE SET content = EXCLUDED.content, embedding = EXCLUDED.embedding;
  RETURN true;
END;
$function$;

-- Verifies a staged version is complete, then switches content, chunks and
-- citation name to it in one step. Returns false when a newer version is already active.
CREATE OR REPLACE FUNCTION public.activate_knowledge_version(p_source_id uuid, p_job integer, p_content text, p_expected_chunks integer, p_name text DEFAULT NULL)
RETURNS boolean
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  v_source public.knowledge_sources%ROWTYPE;
  v_count integer;
  v_embedded integer;
  v_min integer;
  v_max integer;
BEGIN
  SELECT * INTO v_source FROM public.knowledge_sources WHERE id = p_source_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'knowledge source not found' USING ERRCODE = 'P0002';
  END IF;
  IF p_job > v_source.latest_job THEN
    RAISE EXCEPTION 'unknown knowledge job %', p_job;
  END IF;
  -- Repeating the activation of the version that is already live changes nothing.
  IF p_job > 1 AND p_job = v_source.active_version AND v_source.status = 'ready' THEN
    RETURN true;
  END IF;
  IF p_job <= v_source.active_version THEN
    RETURN false;
  END IF;

  SELECT count(*), count(embedding), min(chunk_index), max(chunk_index)
  INTO v_count, v_embedded, v_min, v_max
  FROM public.knowledge_chunks
  WHERE source_id = p_source_id AND version = p_job;

  IF p_expected_chunks IS NULL OR p_expected_chunks < 1
     OR v_count <> p_expected_chunks OR v_embedded <> p_expected_chunks
     OR v_min <> 0 OR v_max <> p_expected_chunks - 1 THEN
    RAISE EXCEPTION 'incomplete knowledge version: expected % chunks, found % (% embedded)', p_expected_chunks, v_count, v_embedded;
  END IF;

  UPDATE public.knowledge_sources
  SET content = p_content,
      name = COALESCE(p_name, name),
      active_version = p_job,
      active_chunk_count = p_expected_chunks,
      status = 'ready',
      error_message = NULL,
      activated_at = now(),
      update_status = CASE WHEN latest_job = p_job THEN 'idle' ELSE update_status END,
      update_error = CASE WHEN latest_job = p_job THEN NULL ELSE update_error END,
      pending_content = CASE WHEN latest_job = p_job THEN NULL ELSE pending_content END,
      pending_name = CASE WHEN latest_job = p_job THEN NULL ELSE pending_name END,
      updated_at = now()
  WHERE id = p_source_id;

  DELETE FROM public.knowledge_chunks WHERE source_id = p_source_id AND version < p_job;
  RETURN true;
END;
$function$;

-- Records a failed job. The active version and its chunks are never touched.
CREATE OR REPLACE FUNCTION public.fail_knowledge_job(p_source_id uuid, p_job integer, p_error text)
RETURNS void
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  v_source public.knowledge_sources%ROWTYPE;
BEGIN
  SELECT * INTO v_source FROM public.knowledge_sources WHERE id = p_source_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'knowledge source not found' USING ERRCODE = 'P0002';
  END IF;
  IF p_job <= v_source.active_version THEN
    RETURN;
  END IF;
  DELETE FROM public.knowledge_chunks WHERE source_id = p_source_id AND version = p_job;
  IF p_job <> v_source.latest_job THEN
    RETURN;
  END IF;
  IF v_source.status = 'ready' THEN
    UPDATE public.knowledge_sources
    SET update_status = 'failed', update_error = left(p_error, 300), updated_at = now()
    WHERE id = p_source_id;
  ELSE
    UPDATE public.knowledge_sources
    SET status = 'failed', error_message = left(p_error, 300), update_status = 'idle', update_error = NULL, updated_at = now()
    WHERE id = p_source_id;
  END IF;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.begin_knowledge_job(uuid, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.stage_knowledge_chunks(uuid, integer, jsonb) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.activate_knowledge_version(uuid, integer, text, integer, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.fail_knowledge_job(uuid, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.begin_knowledge_job(uuid, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.stage_knowledge_chunks(uuid, integer, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.activate_knowledge_version(uuid, integer, text, integer, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.fail_knowledge_job(uuid, integer, text) TO authenticated, service_role;