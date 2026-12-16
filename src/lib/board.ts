import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type Task = Tables<"tasks">;
export type Project = Tables<"projects">;
export type Comment = Tables<"comments">;
export type Notification = Tables<"notifications">;
export type Member = {
  user_id: string;
  role: string;
  name: string;
  email: string;
  avatarUrl: string | null;
};

export const STATUSES = [
  { id: "todo", label: "To do", dot: "bg-status-todo", tint: "bg-status-todo/10" },
  { id: "in_progress", label: "In progress", dot: "bg-status-progress", tint: "bg-status-progress/10" },
  { id: "review", label: "Review", dot: "bg-status-review", tint: "bg-status-review/10" },
  { id: "done", label: "Done", dot: "bg-status-done", tint: "bg-status-done/10" },
] as const;

export const PRIORITIES = [
  { id: "low", label: "Low", badge: "bg-muted text-muted-foreground" },
  { id: "medium", label: "Medium", badge: "bg-accent text-accent-foreground" },
  { id: "high", label: "High", badge: "bg-destructive/15 text-destructive" },
] as const;

export function groupByStatus(tasks: Task[]): Record<string, Task[]> {
  const groups: Record<string, Task[]> = {};
  for (const status of STATUSES) groups[status.id] = [];
  for (const task of [...tasks].sort((a, b) => a.position - b.position)) {
    (groups[task.status] ??= []).push(task);
  }
  return groups;
}

export const projectsQuery = () =>
  queryOptions({
    queryKey: ["projects"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("projects")
        .select("id, name, description, owner_id, created_at, project_members(count), tasks(count)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        owner_id: p.owner_id,
        memberCount: p.project_members[0]?.count ?? 0,
        taskCount: p.tasks[0]?.count ?? 0,
      }));
    },
  });

export const projectQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["project", projectId],
    queryFn: async () => {
      const { data, error } = await supabase.from("projects").select("*").eq("id", projectId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

export const membersQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["members", projectId],
    queryFn: async (): Promise<Member[]> => {
      const { data, error } = await supabase
        .from("project_members")
        .select("user_id, role, created_at, profiles(display_name, email, avatar_url)")
        .eq("project_id", projectId)
        .order("created_at");
      if (error) throw error;
      return data.map((m) => ({
        user_id: m.user_id,
        role: m.role,
        name: m.profiles?.display_name ?? "Member",
        email: m.profiles?.email ?? "",
        avatarUrl: m.profiles?.avatar_url ?? null,
      }));
    },
  });

export const tasksQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["tasks", projectId],
    queryFn: async () => {
      const { data, error } = await supabase.from("tasks").select("*").eq("project_id", projectId).order("position");
      if (error) throw error;
      return data;
    },
  });

export const commentsQuery = (taskId: string) =>
  queryOptions({
    queryKey: ["comments", taskId],
    queryFn: async () => {
      const { data, error } = await supabase.from("comments").select("*").eq("task_id", taskId).order("created_at");
      if (error) throw error;
      return data;
    },
  });

export const notificationsQuery = () =>
  queryOptions({
    queryKey: ["notifications"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return data;
    },
  });
