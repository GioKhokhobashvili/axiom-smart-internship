CREATE SCHEMA IF NOT EXISTS extensions;
ALTER EXTENSION vector SET SCHEMA extensions;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

CREATE INDEX IF NOT EXISTS api_keys_workspace_idx ON public.api_keys(workspace_id);
CREATE INDEX IF NOT EXISTS conversations_assistant_idx ON public.conversations(assistant_id);
CREATE INDEX IF NOT EXISTS conversations_device_idx ON public.conversations(device_id);
CREATE INDEX IF NOT EXISTS devices_assistant_idx ON public.devices(assistant_id);
CREATE INDEX IF NOT EXISTS feedback_conversation_idx ON public.feedback(conversation_id);
CREATE INDEX IF NOT EXISTS feedback_workspace_idx ON public.feedback(workspace_id);
CREATE INDEX IF NOT EXISTS knowledge_chunks_workspace_idx ON public.knowledge_chunks(workspace_id);
CREATE INDEX IF NOT EXISTS knowledge_sources_workspace_idx ON public.knowledge_sources(workspace_id);
CREATE INDEX IF NOT EXISTS messages_assistant_idx ON public.messages(assistant_id);
CREATE INDEX IF NOT EXISTS usage_events_assistant_idx ON public.usage_events(assistant_id);
CREATE INDEX IF NOT EXISTS usage_events_conversation_idx ON public.usage_events(conversation_id);

DROP POLICY "Owners manage api keys" ON public.api_keys;
CREATE POLICY "Owners insert api keys" ON public.api_keys FOR INSERT TO authenticated WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY "Owners update api keys" ON public.api_keys FOR UPDATE TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY "Owners delete api keys" ON public.api_keys FOR DELETE TO authenticated USING (public.is_workspace_owner(workspace_id));

DROP POLICY "Owners manage devices" ON public.devices;
CREATE POLICY "Owners insert devices" ON public.devices FOR INSERT TO authenticated WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY "Owners update devices" ON public.devices FOR UPDATE TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY "Owners delete devices" ON public.devices FOR DELETE TO authenticated USING (public.is_workspace_owner(workspace_id));

DROP POLICY "Owners manage members" ON public.workspace_members;
DROP POLICY "Creators add themselves as owner" ON public.workspace_members;
CREATE POLICY "Owners and creators insert members" ON public.workspace_members FOR INSERT TO authenticated WITH CHECK (
  public.is_workspace_owner(workspace_id) OR (user_id = auth.uid() AND role = 'owner' AND public.is_workspace_creator(workspace_id))
);
CREATE POLICY "Owners update members" ON public.workspace_members FOR UPDATE TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY "Owners delete members" ON public.workspace_members FOR DELETE TO authenticated USING (public.is_workspace_owner(workspace_id));