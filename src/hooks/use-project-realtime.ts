import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Task } from "@/lib/board";

/** Keeps a project's board and comments live for everyone looking at it. */
export function useProjectRealtime(projectId: string) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const filter = `project_id=eq.${projectId}`;
    const refreshTasks = () => void queryClient.invalidateQueries({ queryKey: ["tasks", projectId] });
    const channel = supabase
      .channel(`project-${projectId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "tasks", filter }, refreshTasks)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "tasks", filter }, refreshTasks)
      // Delete events cannot be filtered, so only react when the removed task is on this board.
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "tasks" }, (payload) => {
        const id = (payload.old as { id?: string })["id"];
        const cached = queryClient.getQueryData<Task[]>(["tasks", projectId]);
        if (id && cached?.some((t) => t.id === id)) refreshTasks();
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "comments", filter }, (payload) => {
        const taskId = (payload.new as { task_id?: string })["task_id"];
        if (taskId) void queryClient.invalidateQueries({ queryKey: ["comments", taskId] });
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "comments" }, () => {
        void queryClient.invalidateQueries({ queryKey: ["comments"], refetchType: "active" });
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient, projectId]);
}
