CREATE OR REPLACE FUNCTION public.is_workspace_creator(_workspace_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.workspaces WHERE id = _workspace_id AND created_by = auth.uid() AND is_demo = false);
$$;
REVOKE EXECUTE ON FUNCTION public.is_workspace_creator(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_workspace_creator(UUID) TO authenticated, service_role;

DROP POLICY "Creators add themselves as owner" ON public.workspace_members;
CREATE POLICY "Creators add themselves as owner" ON public.workspace_members FOR INSERT TO authenticated WITH CHECK (
  user_id = auth.uid() AND role = 'owner' AND public.is_workspace_creator(workspace_id)
);