CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'ka' CHECK (preferred_language IN ('ka', 'en')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own profile" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE TABLE public.workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  industry TEXT NOT NULL DEFAULT 'other' CHECK (industry IN ('hotel','restaurant','retail','healthcare','education','office','other')),
  is_demo BOOLEAN NOT NULL DEFAULT false,
  data_retention_days INTEGER NOT NULL DEFAULT 90 CHECK (data_retention_days BETWEEN 7 AND 365),
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspaces TO authenticated;
GRANT ALL ON public.workspaces TO service_role;
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.workspace_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','editor','member')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(workspace_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_members TO authenticated;
GRANT ALL ON public.workspace_members TO service_role;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_workspace_member(_workspace_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.workspace_members WHERE workspace_id = _workspace_id AND user_id = auth.uid());
$$;
CREATE OR REPLACE FUNCTION public.is_workspace_owner(_workspace_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.workspace_members WHERE workspace_id = _workspace_id AND user_id = auth.uid() AND role = 'owner');
$$;
REVOKE EXECUTE ON FUNCTION public.is_workspace_member(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_workspace_owner(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_workspace_member(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_workspace_owner(UUID) TO authenticated, service_role;

CREATE POLICY "Members read workspaces" ON public.workspaces FOR SELECT TO authenticated USING (public.is_workspace_member(id));
CREATE POLICY "Users create own workspaces" ON public.workspaces FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid() AND is_demo = false);
CREATE POLICY "Owners update workspaces" ON public.workspaces FOR UPDATE TO authenticated USING (public.is_workspace_owner(id)) WITH CHECK (public.is_workspace_owner(id) AND is_demo = false);
CREATE POLICY "Owners delete workspaces" ON public.workspaces FOR DELETE TO authenticated USING (public.is_workspace_owner(id) AND is_demo = false);
CREATE POLICY "Members read membership" ON public.workspace_members FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));
CREATE POLICY "Owners manage members" ON public.workspace_members FOR ALL TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY "Creators add themselves as owner" ON public.workspace_members FOR INSERT TO authenticated WITH CHECK (
  user_id = auth.uid() AND role = 'owner' AND EXISTS (
    SELECT 1 FROM public.workspaces w WHERE w.id = workspace_id AND w.created_by = auth.uid() AND w.is_demo = false
  )
);

CREATE TABLE public.assistants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  industry TEXT NOT NULL DEFAULT 'other',
  purpose TEXT NOT NULL DEFAULT '',
  tone TEXT NOT NULL DEFAULT 'professional' CHECK (tone IN ('friendly','professional','formal','casual')),
  default_language TEXT NOT NULL DEFAULT 'ka' CHECK (default_language IN ('ka','en')),
  supported_languages TEXT[] NOT NULL DEFAULT ARRAY['ka','en'],
  response_length TEXT NOT NULL DEFAULT 'balanced' CHECK (response_length IN ('concise','balanced','detailed')),
  welcome_message TEXT NOT NULL DEFAULT '',
  system_instructions TEXT NOT NULL DEFAULT '',
  boundaries TEXT NOT NULL DEFAULT '',
  avoid_topics TEXT NOT NULL DEFAULT '',
  escalation_rules TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT 'openai/gpt-6-astra',
  temperature DOUBLE PRECISION NOT NULL DEFAULT 0.3,
  max_tokens INTEGER NOT NULL DEFAULT 700 CHECK (max_tokens BETWEEN 128 AND 4000),
  memory_turns INTEGER NOT NULL DEFAULT 6 CHECK (memory_turns BETWEEN 0 AND 20),
  retrieval_enabled BOOLEAN NOT NULL DEFAULT true,
  fallback_behavior TEXT NOT NULL DEFAULT 'Tell the user the information is unavailable and offer human assistance.',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','inactive')),
  avatar_url TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assistants TO authenticated;
GRANT ALL ON public.assistants TO service_role;
ALTER TABLE public.assistants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read assistants" ON public.assistants FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));
CREATE POLICY "Owners insert assistants" ON public.assistants FOR INSERT TO authenticated WITH CHECK (public.is_workspace_owner(workspace_id) AND created_by = auth.uid());
CREATE POLICY "Owners update assistants" ON public.assistants FOR UPDATE TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY "Owners delete assistants" ON public.assistants FOR DELETE TO authenticated USING (public.is_workspace_owner(workspace_id));
CREATE INDEX assistants_workspace_idx ON public.assistants(workspace_id);

CREATE TABLE public.knowledge_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  assistant_id UUID NOT NULL REFERENCES public.assistants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('pdf','txt','csv','url','text','faq','catalog','service')),
  content TEXT NOT NULL DEFAULT '',
  original_url TEXT,
  storage_path TEXT,
  status TEXT NOT NULL DEFAULT 'uploading' CHECK (status IN ('uploading','processing','ready','failed')),
  error_message TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_sources TO authenticated;
GRANT ALL ON public.knowledge_sources TO service_role;
ALTER TABLE public.knowledge_sources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read knowledge sources" ON public.knowledge_sources FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));
CREATE POLICY "Owners insert knowledge sources" ON public.knowledge_sources FOR INSERT TO authenticated WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY "Owners update knowledge sources" ON public.knowledge_sources FOR UPDATE TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY "Owners delete knowledge sources" ON public.knowledge_sources FOR DELETE TO authenticated USING (public.is_workspace_owner(workspace_id));
CREATE INDEX knowledge_sources_assistant_idx ON public.knowledge_sources(assistant_id);

CREATE TABLE public.knowledge_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID NOT NULL REFERENCES public.knowledge_sources(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  assistant_id UUID NOT NULL REFERENCES public.assistants(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  embedding vector(3072),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(source_id, chunk_index)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_chunks TO authenticated;
GRANT ALL ON public.knowledge_chunks TO service_role;
ALTER TABLE public.knowledge_chunks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read knowledge chunks" ON public.knowledge_chunks FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));
CREATE POLICY "Owners insert knowledge chunks" ON public.knowledge_chunks FOR INSERT TO authenticated WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY "Owners update knowledge chunks" ON public.knowledge_chunks FOR UPDATE TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY "Owners delete knowledge chunks" ON public.knowledge_chunks FOR DELETE TO authenticated USING (public.is_workspace_owner(workspace_id));
CREATE INDEX knowledge_chunks_assistant_idx ON public.knowledge_chunks(assistant_id);

CREATE OR REPLACE FUNCTION public.match_knowledge_chunks(
  p_assistant_id UUID,
  p_query_embedding vector(3072),
  p_match_count INTEGER DEFAULT 5
) RETURNS TABLE (
  id UUID,
  source_id UUID,
  content TEXT,
  source_name TEXT,
  similarity DOUBLE PRECISION
) LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT kc.id, kc.source_id, kc.content, ks.name,
    1 - (kc.embedding <=> p_query_embedding) AS similarity
  FROM public.knowledge_chunks kc
  JOIN public.knowledge_sources ks ON ks.id = kc.source_id
  WHERE kc.assistant_id = p_assistant_id
    AND ks.status = 'ready'
    AND kc.embedding IS NOT NULL
  ORDER BY kc.embedding <=> p_query_embedding
  LIMIT GREATEST(1, LEAST(p_match_count, 8));
$$;
REVOKE EXECUTE ON FUNCTION public.match_knowledge_chunks(UUID, vector, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.match_knowledge_chunks(UUID, vector, INTEGER) TO authenticated, service_role;

CREATE TABLE public.devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  assistant_id UUID REFERENCES public.assistants(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  device_uid TEXT NOT NULL UNIQUE,
  device_type TEXT NOT NULL CHECK (device_type IN ('reception_robot','retail_robot','education_robot','smart_speaker','iot','website_widget','mobile_app')),
  connection_status TEXT NOT NULL DEFAULT 'simulated' CHECK (connection_status IN ('simulated','offline','revoked')),
  credential_hash TEXT,
  configuration JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_activity_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.devices TO authenticated;
GRANT ALL ON public.devices TO service_role;
ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read devices" ON public.devices FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));
CREATE POLICY "Owners manage devices" ON public.devices FOR ALL TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE INDEX devices_workspace_idx ON public.devices(workspace_id);

CREATE TABLE public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  assistant_id UUID NOT NULL REFERENCES public.assistants(id) ON DELETE CASCADE,
  device_id UUID REFERENCES public.devices(id) ON DELETE SET NULL,
  title TEXT NOT NULL DEFAULT 'New conversation',
  channel TEXT NOT NULL DEFAULT 'playground' CHECK (channel IN ('playground','robot','demo','widget','api')),
  session_key TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversations TO authenticated;
GRANT ALL ON public.conversations TO service_role;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read conversations" ON public.conversations FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id) AND is_demo = false);
CREATE POLICY "Members create conversations" ON public.conversations FOR INSERT TO authenticated WITH CHECK (public.is_workspace_member(workspace_id) AND created_by = auth.uid() AND is_demo = false);
CREATE POLICY "Owners update conversations" ON public.conversations FOR UPDATE TO authenticated USING (public.is_workspace_owner(workspace_id) AND is_demo = false) WITH CHECK (public.is_workspace_owner(workspace_id) AND is_demo = false);
CREATE POLICY "Owners delete conversations" ON public.conversations FOR DELETE TO authenticated USING (public.is_workspace_owner(workspace_id) AND is_demo = false);
CREATE INDEX conversations_workspace_started_idx ON public.conversations(workspace_id, started_at DESC);
CREATE UNIQUE INDEX conversations_session_idx ON public.conversations(session_key, assistant_id) WHERE session_key IS NOT NULL;

CREATE TABLE public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  assistant_id UUID NOT NULL REFERENCES public.assistants(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user','assistant','system')),
  content TEXT NOT NULL,
  sources JSONB NOT NULL DEFAULT '[]'::jsonb,
  token_usage INTEGER NOT NULL DEFAULT 0,
  response_time_ms INTEGER,
  is_unanswered BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read messages" ON public.messages FOR SELECT TO authenticated USING (
  public.is_workspace_member(workspace_id) AND EXISTS (SELECT 1 FROM public.conversations c WHERE c.id = conversation_id AND c.is_demo = false)
);
CREATE POLICY "Members create messages" ON public.messages FOR INSERT TO authenticated WITH CHECK (
  public.is_workspace_member(workspace_id) AND EXISTS (SELECT 1 FROM public.conversations c WHERE c.id = conversation_id AND c.created_by = auth.uid() AND c.is_demo = false)
);
CREATE POLICY "Owners delete messages" ON public.messages FOR DELETE TO authenticated USING (public.is_workspace_owner(workspace_id));
CREATE INDEX messages_conversation_idx ON public.messages(conversation_id, created_at);
CREATE INDEX messages_unanswered_idx ON public.messages(workspace_id, is_unanswered) WHERE is_unanswered = true;

CREATE TABLE public.feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating IN (-1, 1)),
  comment TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(message_id, created_by)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.feedback TO authenticated;
GRANT ALL ON public.feedback TO service_role;
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read feedback" ON public.feedback FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));
CREATE POLICY "Members create feedback" ON public.feedback FOR INSERT TO authenticated WITH CHECK (public.is_workspace_member(workspace_id) AND created_by = auth.uid());
CREATE POLICY "Users update own feedback" ON public.feedback FOR UPDATE TO authenticated USING (created_by = auth.uid()) WITH CHECK (created_by = auth.uid());
CREATE POLICY "Users delete own feedback" ON public.feedback FOR DELETE TO authenticated USING (created_by = auth.uid());

CREATE TABLE public.usage_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  assistant_id UUID REFERENCES public.assistants(id) ON DELETE CASCADE,
  conversation_id UUID REFERENCES public.conversations(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL DEFAULT 'completion',
  tokens INTEGER NOT NULL DEFAULT 0,
  estimated_cost NUMERIC(12,6) NOT NULL DEFAULT 0,
  response_time_ms INTEGER,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.usage_events TO authenticated;
GRANT ALL ON public.usage_events TO service_role;
ALTER TABLE public.usage_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read usage" ON public.usage_events FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));
CREATE POLICY "Members create usage" ON public.usage_events FOR INSERT TO authenticated WITH CHECK (public.is_workspace_member(workspace_id));
CREATE POLICY "Owners delete usage" ON public.usage_events FOR DELETE TO authenticated USING (public.is_workspace_owner(workspace_id));
CREATE INDEX usage_workspace_created_idx ON public.usage_events(workspace_id, created_at DESC);

CREATE TABLE public.api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  scopes TEXT[] NOT NULL DEFAULT ARRAY['chat'],
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.api_keys TO authenticated;
GRANT ALL ON public.api_keys TO service_role;
ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read api keys" ON public.api_keys FOR SELECT TO authenticated USING (public.is_workspace_owner(workspace_id));
CREATE POLICY "Owners manage api keys" ON public.api_keys FOR ALL TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));

CREATE TABLE public.demo_rate_limits (
  key_hash TEXT PRIMARY KEY,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  request_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT ALL ON public.demo_rate_limits TO service_role;
ALTER TABLE public.demo_rate_limits ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.consume_demo_rate_limit(
  p_key_hash TEXT,
  p_limit INTEGER DEFAULT 12,
  p_window_seconds INTEGER DEFAULT 3600
) RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  allowed BOOLEAN;
BEGIN
  INSERT INTO public.demo_rate_limits (key_hash, window_started_at, request_count)
  VALUES (p_key_hash, now(), 1)
  ON CONFLICT (key_hash) DO UPDATE SET
    window_started_at = CASE WHEN public.demo_rate_limits.window_started_at <= now() - make_interval(secs => p_window_seconds)
      THEN now() ELSE public.demo_rate_limits.window_started_at END,
    request_count = CASE WHEN public.demo_rate_limits.window_started_at <= now() - make_interval(secs => p_window_seconds)
      THEN 1 ELSE public.demo_rate_limits.request_count + 1 END,
    updated_at = now()
  RETURNING (request_count <= p_limit) INTO allowed;
  RETURN allowed;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.consume_demo_rate_limit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_demo_rate_limit(TEXT, INTEGER, INTEGER) TO service_role;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

INSERT INTO public.workspaces (id, name, slug, industry, is_demo, created_by)
VALUES ('11111111-1111-4111-8111-111111111111', 'Grand Hotel Demo', 'grand-hotel-demo', 'hotel', true, NULL);

INSERT INTO public.assistants (
  id, workspace_id, name, description, industry, purpose, tone, default_language,
  supported_languages, response_length, welcome_message, system_instructions,
  boundaries, escalation_rules, status
) VALUES (
  '22222222-2222-4222-8222-222222222222',
  '11111111-1111-4111-8111-111111111111',
  'Nino — AI Concierge',
  'Fictional bilingual concierge for the Grand Hotel product demonstration.',
  'hotel',
  'Answer guest questions using only the fictional hotel knowledge base.',
  'friendly', 'ka', ARRAY['ka','en'], 'balanced',
  'გამარჯობა! მე ნინო ვარ, Grand Hotel Demo-ის ვირტუალური კონსიერჟი. რით შემიძლია დაგეხმაროთ?',
  'Answer in the language of the guest, Georgian or English. All hotel information is fictional demo content. Use only supplied knowledge context. Never invent prices, times, services, or policies.',
  'Do not provide medical, legal, payment, or real booking services.',
  'Offer to connect the guest with the fictional front desk when the knowledge base lacks an answer.',
  'active'
);

INSERT INTO public.knowledge_sources (id, workspace_id, assistant_id, name, source_type, content, status, metadata)
VALUES (
  '33333333-3333-4333-8333-333333333333',
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
  'Grand Hotel — Guest Guide / სტუმრის გზამკვლევი',
  'text',
  'Fictional bilingual hotel information for product demonstration. ფიქციური ორენოვანი ინფორმაცია პროდუქტის დემონსტრაციისთვის.',
  'processing',
  '{"demo":true,"language":"ka-en"}'::jsonb
);

INSERT INTO public.knowledge_chunks (source_id, workspace_id, assistant_id, chunk_index, content) VALUES
('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222',0,
'ROOMS / ოთახები: Standard King costs 320 GEL per night, Deluxe City View 460 GEL, and Panorama Suite 780 GEL. Prices include breakfast and Wi-Fi. სტანდარტული King ოთახი ღირს 320 ლარი ღამეში, Deluxe City View 460 ლარი, ხოლო Panorama Suite 780 ლარი. ფასში შედის საუზმე და Wi-Fi.'),
('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222',1,
'BREAKFAST AND WIFI / საუზმე და Wi-Fi: Breakfast is served daily from 07:30 to 11:00 on the second floor. The guest Wi-Fi network is GrandHotel_Guest and the fictional password is Welcome2026. საუზმე ყოველდღე 07:30-დან 11:00-მდე მიირთმევა მეორე სართულზე. სტუმრის Wi-Fi ქსელია GrandHotel_Guest, ფიქციური პაროლია Welcome2026.'),
('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222',2,
'CHECK-IN / რეგისტრაცია: Check-in starts at 15:00 and check-out is until 12:00. Early check-in is subject to availability. რეგისტრაცია იწყება 15:00-დან, ხოლო გამოსვლის დროა 12:00-მდე. ადრეული რეგისტრაცია შესაძლებელია თავისუფალი ოთახების არსებობის შემთხვევაში.'),
('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222',3,
'RESTAURANT / რესტორანი: Table 12 is open 12:00-23:00. The menu includes Georgian salad 24 GEL, khinkali five pieces 28 GEL, grilled salmon 52 GEL, and vegetarian mushroom risotto 38 GEL. რესტორანი Table 12 მუშაობს 12:00-23:00. მენიუშია ქართული სალათი 24 ლარი, ხინკალი ხუთი ცალი 28 ლარი, შემწვარი ორაგული 52 ლარი და ვეგეტარიანული სოკოს რიზოტო 38 ლარი.'),
('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222',4,
'SPA AND TRANSFER / სპა და ტრანსფერი: The spa is open 09:00-21:00. A 50-minute massage costs 180 GEL and day pool access costs 60 GEL. Airport transfer costs 85 GEL one way and should be requested at least three hours in advance. სპა მუშაობს 09:00-21:00. 50-წუთიანი მასაჟი ღირს 180 ლარი, აუზის დღიური ვიზიტი 60 ლარი. აეროპორტის ტრანსფერი ერთ მიმართულებაში 85 ლარია და მინიმუმ სამი საათით ადრეა საჭირო მოთხოვნა.'),
('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222',5,
'HOTEL POLICIES / სასტუმროს წესები: Smoking is prohibited indoors. Pets up to 8 kg are welcome with a 50 GEL nightly fee. Standard reservations may be cancelled without charge up to 24 hours before arrival. შენობაში მოწევა აკრძალულია. 8 კგ-მდე შინაური ცხოველები დაშვებულია ღამეში 50 ლარის საფასურით. სტანდარტული ჯავშნის გაუქმება უფასოა ჩამოსვლამდე 24 საათით ადრე.');