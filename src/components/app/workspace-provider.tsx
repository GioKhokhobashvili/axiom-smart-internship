import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Workspace = {
  id: string;
  name: string;
  slug: string;
  industry: string;
  is_demo: boolean;
  data_retention_days: number;
};

type WorkspaceContextValue = {
  workspace: Workspace;
  workspaces: Workspace[];
  setWorkspaceId: (id: string) => void;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({
  workspaces,
  children,
}: {
  workspaces: Workspace[];
  children: ReactNode;
}) {
  const [workspaceId, setWorkspaceIdState] = useState(workspaces[0]?.id ?? "");

  useEffect(() => {
    const stored = window.localStorage.getItem("axiom-workspace-id");
    if (stored && workspaces.some((workspace) => workspace.id === stored))
      setWorkspaceIdState(stored);
  }, [workspaces]);

  function setWorkspaceId(id: string) {
    setWorkspaceIdState(id);
    window.localStorage.setItem("axiom-workspace-id", id);
  }

  const workspace = workspaces.find((item) => item.id === workspaceId) ?? workspaces[0];
  const value = useMemo<WorkspaceContextValue | null>(
    () => (workspace ? { workspace, workspaces, setWorkspaceId } : null),
    [workspace, workspaces],
  );
  if (!value) return null;
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return context;
}
