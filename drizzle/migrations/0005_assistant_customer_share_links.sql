CREATE TABLE public.assistant_public_links (
 token uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 assistant_id uuid NOT NULL UNIQUE REFERENCES public.assistants(id) ON DELETE CASCADE,
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 enabled boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assistant_public_links TO authenticated;
GRANT ALL ON public.assistant_public_links TO service_role;
ALTER TABLE public.assistant_public_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read customer links" ON public.assistant_public_links FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));
CREATE POLICY "Owners create customer links" ON public.assistant_public_links FOR INSERT TO authenticated WITH CHECK (public.is_workspace_owner(workspace_id) AND EXISTS (SELECT 1 FROM public.assistants a WHERE a.id = assistant_id AND a.workspace_id = assistant_public_links.workspace_id));
CREATE POLICY "Owners update customer links" ON public.assistant_public_links FOR UPDATE TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id) AND EXISTS (SELECT 1 FROM public.assistants a WHERE a.id = assistant_id AND a.workspace_id = assistant_public_links.workspace_id));
CREATE POLICY "Owners delete customer links" ON public.assistant_public_links FOR DELETE TO authenticated USING (public.is_workspace_owner(workspace_id));
CREATE FUNCTION public.get_customer_assistant(p_token uuid)
RETURNS TABLE(id uuid, name text, welcome_message text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT a.id, a.name, a.welcome_message FROM public.assistant_public_links l JOIN public.assistants a ON a.id = l.assistant_id AND a.workspace_id = l.workspace_id WHERE l.token = p_token AND l.enabled AND a.status = 'active' $$;
REVOKE ALL ON FUNCTION public.get_customer_assistant(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_customer_assistant(uuid) TO anon, authenticated, service_role;